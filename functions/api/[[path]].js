import { FIELDS, pick, log, nowISO } from '../../lib/db.js';
import { parseUsers } from '../../lib/auth.js';

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});
const TABLES = Object.keys(FIELDS);
const CONFIG_KEYS = ['dolar', 'comisiones', 'cuentas', 'objetivo_mensual'];

function resumen(table, r) {
  const $ = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-AR');
  if (table === 'ventas') return `${r.producto || r.nivel || 'Venta'} x${r.cantidad ?? 1} a ${$(r.precio_unit)}${r.cliente ? ' — ' + r.cliente : ''}`;
  if (table === 'movimientos') return `${r.tipo}: ${$(r.monto)}${r.descripcion ? ' — ' + r.descripcion : ''}`;
  if (table === 'productos') return `${r.nombre}${r.talle ? ' (' + r.talle + ')' : ''} stock ${r.stock ?? 0}`;
  if (table === 'redes') return `${r.cuenta}: ${r.seguidores ?? '-'} seguidores`;
  return '';
}

async function adjustStock(db, productoId, delta) {
  if (!productoId || !delta) return;
  await db.prepare('UPDATE productos SET stock = stock + ? WHERE id = ?').bind(delta, productoId).run();
}

export async function onRequest({ request, env, data, params }) {
  const db = env.DB;
  const user = data.user;
  const [resource, idRaw] = params.path || [];
  const method = request.method;
  const id = idRaw ? Number(idRaw) : null;
  if (idRaw && !Number.isInteger(id)) return json({ error: 'ID inválido' }, 400);

  try {
    if (method === 'GET' && resource === 'me') {
      return json({ user, socios: Object.keys(parseUsers(env)) });
    }

    if (method === 'GET' && resource === 'version') {
      const r = await db.prepare('SELECT MAX(id) AS v FROM actividad').first();
      return json({ v: r?.v || 0 });
    }

    if (method === 'GET' && (resource === 'data' || resource === 'export')) {
      const [ventas, movimientos, productos, redes, actividad, config, ver] = await db.batch([
        db.prepare('SELECT * FROM ventas ORDER BY fecha DESC, id DESC'),
        db.prepare('SELECT * FROM movimientos ORDER BY fecha DESC, id DESC'),
        db.prepare('SELECT * FROM productos ORDER BY nombre COLLATE NOCASE'),
        db.prepare('SELECT * FROM redes ORDER BY fecha DESC, id DESC'),
        db.prepare(`SELECT * FROM actividad ORDER BY id DESC LIMIT ${resource === 'export' ? 100000 : 300}`),
        db.prepare('SELECT * FROM config'),
        db.prepare('SELECT MAX(id) AS v FROM actividad'),
      ]);
      const cfg = {};
      for (const row of config.results) { try { cfg[row.clave] = JSON.parse(row.valor); } catch { cfg[row.clave] = row.valor; } }
      if (resource === 'export') await log(db, user, 'exportar', 'datos', null, 'Descargó backup completo');
      return json({
        user, socios: Object.keys(parseUsers(env)), version: ver.results[0]?.v || 0, config: cfg,
        ventas: ventas.results, movimientos: movimientos.results, productos: productos.results,
        redes: redes.results, actividad: actividad.results,
      });
    }

    if (resource === 'config' && method === 'PUT') {
      const body = await request.json();
      const stmts = [];
      for (const k of CONFIG_KEYS) {
        if (body[k] === undefined) continue;
        const v = JSON.stringify(body[k]);
        if (v.length > 5000) return json({ error: 'Config demasiado grande' }, 400);
        stmts.push(db.prepare('INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor').bind(k, v));
      }
      if (stmts.length) await db.batch(stmts);
      await log(db, user, 'editar', 'ajustes', null, Object.keys(body).filter((k) => CONFIG_KEYS.includes(k)).join(', '));
      return json({ ok: true });
    }

    if (!TABLES.includes(resource)) return json({ error: 'No encontrado' }, 404);
    const table = resource; // validado contra la lista blanca: seguro para usar en el SQL

    if (method === 'POST' && !id) {
      const row = pick(table, await request.json());
      row.creado_por = user; row.creado_en = nowISO();
      const cols = Object.keys(row);
      const res = await db.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
        .bind(...cols.map((c) => row[c])).run();
      const newId = res.meta.last_row_id;
      if (table === 'ventas') await adjustStock(db, row.producto_id, -(row.cantidad ?? 1));
      await log(db, user, 'crear', table, newId, resumen(table, row));
      return json({ ok: true, id: newId });
    }

    if (method === 'PUT' && id) {
      const old = await db.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first();
      if (!old) return json({ error: 'No existe' }, 404);
      const row = pick(table, await request.json(), true);
      row.editado_por = user; row.editado_en = nowISO();
      const cols = Object.keys(row);
      await db.prepare(`UPDATE ${table} SET ${cols.map((c) => c + ' = ?').join(', ')} WHERE id = ?`)
        .bind(...cols.map((c) => row[c]), id).run();
      if (table === 'ventas') {
        const merged = { ...old, ...row };
        await adjustStock(db, old.producto_id, old.cantidad ?? 1);
        await adjustStock(db, merged.producto_id, -(merged.cantidad ?? 1));
      }
      await log(db, user, 'editar', table, id, resumen(table, { ...old, ...row }));
      return json({ ok: true });
    }

    if (method === 'DELETE' && id) {
      const old = await db.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first();
      if (!old) return json({ error: 'No existe' }, 404);
      await db.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run();
      if (table === 'ventas') await adjustStock(db, old.producto_id, old.cantidad ?? 1);
      // el registro borrado queda guardado en la actividad, para que nada desaparezca sin rastro
      await log(db, user, 'borrar', table, id, resumen(table, old) + ' | ' + JSON.stringify(old).slice(0, 150));
      return json({ ok: true });
    }

    return json({ error: 'Método no permitido' }, 405);
  } catch (e) {
    if (e instanceof SyntaxError) return json({ error: 'JSON inválido' }, 400);
    if (/inválid|Falta/.test(e.message)) return json({ error: e.message }, 400);
    console.error(e);
    return json({ error: 'Error interno' }, 500);
  }
}
