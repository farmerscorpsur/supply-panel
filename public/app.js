'use strict';
/* Panel Supply BA × ArgenReps — app de una sola página, sin dependencias externas (solo Chart.js local). */

// ───────────────────────── Utilidades ─────────────────────────
const qs = (s, el = document) => el.querySelector(s);
const qsa = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"'`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));
const nf0 = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
const money = (n) => (n < 0 ? '-$' : '$') + nf0.format(Math.abs(Math.round(n || 0)));
const short = (n) => {
  const a = Math.abs(n || 0), s = n < 0 ? '-' : '';
  if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace('.', ',') + 'M';
  if (a >= 1e3) return s + '$' + Math.round(a / 1e3) + 'k';
  return money(n);
};
const pct = (x) => (Number.isFinite(x) ? Math.round(x * 100) + '%' : '—');
const num = (n) => nf0.format(n || 0);
const sum = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);

// Acepta "60000", "60.000", "60.000,50", "19,5", "19.5"
function parseNum(v) {
  if (v == null) return null;
  let s = String(v).trim().replace(/\s|\$/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const pad = (n) => String(n).padStart(2, '0');
const isoLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => isoLocal(new Date());
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoLocal(d); };
const fmtDate = (iso) => { if (!iso) return ''; const [y, m, d] = iso.slice(0, 10).split('-'); return `${d}/${m}${y !== String(new Date().getFullYear()) ? '/' + y.slice(2) : ''}`; };
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const ago = (iso) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'recién'; if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`; return `hace ${Math.floor(s / 86400)} d`;
};

// ───────────────────────── Catálogos ─────────────────────────
const CATEGORIAS = ['Remeras', 'Buzos / Hoodies', 'Camperas', 'Pantalones', 'Jorts / Shorts', 'Boxers', 'Medias', 'Gorras', 'Accesorios', 'Zapatillas', 'Conjuntos', 'Otros'];
const MEDIOS = ['Efectivo', 'Transferencia', 'Mercado Pago', 'Tarjeta (link MP)', 'USDT / Cripto', 'Otro'];
const CANALES = ['Instagram', 'TikTok', 'WhatsApp', 'Web supplyba.com.ar', 'Marketplace', 'Discord', 'Presencial', 'Otro'];
const ORIGENES = ['Anuncio Meta', 'TikTok orgánico', 'Instagram orgánico', 'Cliente que vuelve', 'Recomendación', 'Marketplace', 'Otro'];
const ENTREGAS = ['Punto medio', 'Moto en el día', 'Correo Argentino', 'Retiro', 'Digital'];
const NIVELES = ['Método', 'Negocio'];
const TIPOS = {
  capital_inicial: { l: 'Capital inicial', signo: 1, g: 'ingreso' },
  aporte: { l: 'Aporte de socio', signo: 1, g: 'ingreso' },
  retiro: { l: 'Retiro de socio', signo: -1, g: 'retiro' },
  compra_stock: { l: 'Compra de mercadería', signo: -1, g: 'inversion' },
  flete: { l: 'Flete internacional', signo: -1, g: 'inversion' },
  impuestos: { l: 'Impuestos / aduana', signo: -1, g: 'inversion' },
  publicidad: { l: 'Publicidad (Ads)', signo: -1, g: 'gasto' },
  packaging: { l: 'Packaging', signo: -1, g: 'gasto' },
  envios: { l: 'Envíos locales', signo: -1, g: 'gasto' },
  herramientas: { l: 'Herramientas / suscripciones', signo: -1, g: 'gasto' },
  comisiones: { l: 'Comisiones / bancos', signo: -1, g: 'gasto' },
  otros: { l: 'Otros gastos', signo: -1, g: 'gasto' },
};
const DEFAULT_CONFIG = {
  dolar: 1660,
  comisiones: { 'Efectivo': 0, 'Transferencia': 0, 'Mercado Pago': 0, 'Tarjeta (link MP)': 0, 'USDT / Cripto': 0, 'Otro': 0 },
  cuentas: ['Supply · Instagram', 'Supply · TikTok', 'ArgenReps · TikTok', 'ArgenReps · Instagram', 'ArgenReps · Discord'],
  objetivo_mensual: { supply: 0, argenreps: 0 },
};
const PERIODOS = [['hoy', 'Hoy'], ['7d', '7 días'], ['30d', '30 días'], ['mes', 'Este mes'], ['mesant', 'Mes pasado'], ['todo', 'Todo']];
const NEGOCIOS = [['todo', 'Todo'], ['supply', 'Supply'], ['argenreps', 'ArgenReps']];

// ───────────────────────── Estado ─────────────────────────
const S = {
  data: null, version: 0, tab: 'panel', sub: null,
  periodo: '30d', negocio: 'supply', breakdown: 'categoria', q: '', qStock: '',
  charts: [], pendingRefresh: false, online: true,
};
const cfg = () => ({ ...DEFAULT_CONFIG, ...(S.data?.config || {}),
  comisiones: { ...DEFAULT_CONFIG.comisiones, ...(S.data?.config?.comisiones || {}) },
  objetivo_mensual: { ...DEFAULT_CONFIG.objetivo_mensual, ...(S.data?.config?.objetivo_mensual || {}) } });

// ───────────────────────── API ─────────────────────────
async function api(method, path, body) {
  const res = await fetch('/api/' + path, {
    method, credentials: 'same-origin', cache: 'no-store',
    headers: { 'X-SP': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let out = {};
  try { out = await res.json(); } catch {}
  if (res.status === 401 && path !== 'login') { showLogin(); throw new Error('Sesión vencida'); }
  if (!res.ok) throw new Error(out.error || 'Error ' + res.status);
  return out;
}

function toast(msg, err) {
  const t = qs('#toast');
  t.textContent = msg; t.classList.toggle('err', !!err); t.classList.remove('hidden');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), err ? 4000 : 2200);
}

// ───────────────────────── Cálculos ─────────────────────────
function vm(v) {
  const cant = Number(v.cantidad ?? 1) || 0;
  const neta = (Number(v.precio_unit) || 0) * cant - (Number(v.descuento) || 0);
  const total = neta + (Number(v.envio_cobrado) || 0);
  const cogs = (Number(v.costo_unit) || 0) * cant;
  const gan = neta - cogs - (Number(v.comision) || 0) + (Number(v.envio_cobrado) || 0) - (Number(v.costo_envio) || 0);
  const sena = v.estado === 'Seña' ? Number(v.sena) || 0 : null;
  return { cant, neta, total, cogs, gan, margen: neta > 0 ? gan / neta : 0,
    cobrado: sena != null ? sena : total, pendiente: sena != null ? Math.max(0, total - sena) : 0 };
}

function rango(p = S.periodo) {
  const t = today();
  if (p === 'hoy') return [t, t];
  if (p === '7d') return [addDays(t, -6), t];
  if (p === '30d') return [addDays(t, -29), t];
  if (p === 'mes') return [t.slice(0, 8) + '01', t];
  if (p === 'mesant') {
    const d = new Date(t.slice(0, 8) + '01T12:00:00'); d.setDate(0);
    const fin = isoLocal(d); return [fin.slice(0, 8) + '01', fin];
  }
  return null;
}
function rangoPrevio(p = S.periodo) {
  const r = rango(p); if (!r) return null;
  if (p === 'mes') { // mismo tramo del mes anterior
    const d = new Date(r[0] + 'T12:00:00'); d.setMonth(d.getMonth() - 1);
    const ini = isoLocal(d); const dias = (new Date(r[1]) - new Date(r[0])) / 864e5;
    return [ini, addDays(ini, dias)];
  }
  const dias = Math.round((new Date(r[1]) - new Date(r[0])) / 864e5) + 1;
  return [addDays(r[0], -dias), addDays(r[0], -1)];
}
const enRango = (f, r) => !r || (f >= r[0] && f <= r[1]);
const porNegocio = (arr, n = S.negocio) => (n === 'todo' ? arr : arr.filter((x) => (x.negocio || 'supply') === n));

function resumenVentas(ventas) {
  const m = ventas.map(vm);
  const neta = sum(m, (x) => x.neta), gan = sum(m, (x) => x.gan);
  return {
    n: ventas.length, unidades: sum(m, (x) => x.cant), neta, gan, cogs: sum(m, (x) => x.cogs),
    comision: sum(ventas, (v) => v.comision), margen: neta > 0 ? gan / neta : 0,
    ticket: ventas.length ? sum(m, (x) => x.total) / ventas.length : 0,
    pendiente: sum(m, (x) => x.pendiente),
  };
}

function agrupar(ventas, keyFn) {
  const map = new Map();
  for (const v of ventas) {
    const k = keyFn(v) || 'Sin dato';
    const m = vm(v);
    const g = map.get(k) || { k, n: 0, u: 0, neta: 0, gan: 0 };
    g.n++; g.u += m.cant; g.neta += m.neta; g.gan += m.gan;
    map.set(k, g);
  }
  return [...map.values()].map((g) => ({ ...g, margen: g.neta > 0 ? g.gan / g.neta : 0 })).sort((a, b) => b.gan - a.gan);
}

function caja(negocio = 'todo') {
  const D = S.data;
  const movs = porNegocio(D.movimientos, negocio);
  const ventas = porNegocio(D.ventas, negocio);
  const movNeto = sum(movs, (m) => (TIPOS[m.tipo]?.signo || -1) * (Number(m.monto) || 0));
  const cobrado = sum(ventas, (v) => { const x = vm(v); return x.cobrado - (Number(v.comision) || 0) - (Number(v.costo_envio) || 0); });
  const productos = negocio === 'argenreps' ? [] : D.productos;
  const stockCosto = sum(productos, (p) => Math.max(0, p.stock) * (p.costo || 0));
  const stockVenta = sum(productos, (p) => Math.max(0, p.stock) * (p.precio || 0));
  const pendiente = sum(ventas, (v) => vm(v).pendiente);
  return { saldo: movNeto + cobrado, stockCosto, stockVenta, pendiente, patrimonio: movNeto + cobrado + stockCosto + pendiente };
}

const gastosOperativos = (movs) => sum(movs.filter((m) => TIPOS[m.tipo]?.g === 'gasto'), (m) => m.monto);

// ───────────────────────── Charts ─────────────────────────
function killCharts() { S.charts.forEach((c) => c.destroy()); S.charts = []; }
function chart(id, config) {
  const el = qs('#' + id); if (!el || !window.Chart) return;
  const C = window.Chart;
  C.defaults.color = '#8d8d96'; C.defaults.borderColor = '#26262b';
  C.defaults.font.family = '-apple-system, BlinkMacSystemFont, sans-serif'; C.defaults.font.size = 11;
  config.options = { responsive: true, maintainAspectRatio: false, animation: { duration: 250 },
    interaction: { mode: 'index', intersect: false },
    plugins: { legend: { labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true } },
      tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${c.dataset.money === false ? num(c.parsed.y) : money(c.parsed.y)}` } } },
    ...config.options };
  S.charts.push(new C(el, config));
}
function serieDiaria(ventas, r) {
  if (!ventas.length) return { labels: [], neta: [], gan: [] };
  let ini = r ? r[0] : ventas.reduce((a, v) => (v.fecha < a ? v.fecha : a), today());
  const fin = r ? r[1] : today();
  const dias = Math.round((new Date(fin) - new Date(ini)) / 864e5) + 1;
  const porSemana = dias > 62;
  const buckets = new Map();
  const keyOf = (f) => { if (!porSemana) return f; const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoLocal(d); };
  for (let f = ini; f <= fin; f = addDays(f, porSemana ? 7 : 1)) buckets.set(keyOf(f), { neta: 0, gan: 0 });
  for (const v of ventas) { const k = keyOf(v.fecha); const b = buckets.get(k); if (b) { const m = vm(v); b.neta += m.neta; b.gan += m.gan; } }
  const keys = [...buckets.keys()].sort();
  return { labels: keys.map(fmtDate), neta: keys.map((k) => buckets.get(k).neta), gan: keys.map((k) => buckets.get(k).gan), porSemana };
}
function chartVentas(id, ventas, r) {
  const s = serieDiaria(ventas, r);
  chart(id, { type: 'bar', data: { labels: s.labels, datasets: [
    { type: 'bar', label: 'Facturación', data: s.neta, backgroundColor: 'rgba(217,219,224,.55)', borderRadius: 4, order: 2 },
    { type: 'line', label: 'Ganancia', data: s.gan, borderColor: '#3ddc97', backgroundColor: '#3ddc97', tension: .3, pointRadius: 2, order: 1 },
  ] }, options: { scales: { y: { ticks: { callback: (v) => short(v) } }, x: { ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 7 } } } } });
}

// ───────────────────────── Componentes ─────────────────────────
const chips = (items, cur, action) => `<div class="chips">${items.map(([k, l]) => `<button class="chip ${k === cur ? 'on' : ''}" data-action="${action}" data-v="${esc(k)}">${esc(l)}</button>`).join('')}</div>`;
const kpi = (l, v, s = '', cls = '', vcls = '') => `<div class="kpi ${cls}"><div class="l">${esc(l)}</div><div class="v ${vcls}">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
const delta = (a, b) => { if (!b) return ''; const d = (a - b) / Math.abs(b); return `<span class="${d >= 0 ? 'pos' : 'neg'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(d * 100))}%</span> vs. anterior`; };
const bar = (frac) => `<div class="bar"><i data-w="${Math.max(0, Math.min(100, frac * 100)).toFixed(1)}"></i></div>`;
function applyBars() { qsa('.bar > i[data-w]').forEach((i) => { i.style.width = i.dataset.w + '%'; }); }

function ventaItem(v) {
  const m = vm(v);
  const titulo = v.negocio === 'argenreps' ? `Guía ${v.nivel || ''}`.trim() : (v.producto || 'Venta');
  const tags = [
    v.negocio === 'argenreps' ? '<span class="tag violet">ArgenReps</span>' : '',
    v.estado === 'Seña' ? `<span class="tag amber">Seña · falta ${short(m.pendiente)}</span>` : '',
    v.modalidad === 'Encargo' ? '<span class="tag blue">Encargo</span>' : '',
  ].join('');
  const det = [fmtDate(v.fecha), v.cliente, v.medio_pago, v.canal].filter(Boolean).map(esc).join(' · ');
  return `<div class="item" data-action="edit-venta" data-id="${v.id}">
    <div class="main"><div class="t">${esc(titulo)}${m.cant > 1 ? ` <span class="muted">×${m.cant}</span>` : ''}</div>
    <div class="d">${tags}${det}</div></div>
    <div class="r"><div class="a">${money(m.total)}</div><div class="m ${m.gan >= 0 ? 'pos' : 'neg'}">${money(m.gan)} · ${pct(m.margen)}</div></div></div>`;
}

function breakdownTable(rows, totalGan) {
  if (!rows.length) return '<div class="empty">Sin ventas en este período</div>';
  return `<div class="tscroll"><table class="table"><thead><tr><th></th><th>Ventas</th><th>Facturado</th><th>Ganancia</th><th>Margen</th></tr></thead><tbody>${
    rows.map((r) => `<tr><td>${esc(r.k)}${bar(totalGan > 0 ? r.gan / totalGan : 0)}</td><td>${r.n}</td><td>${short(r.neta)}</td><td class="${r.gan >= 0 ? 'pos' : 'neg'}">${short(r.gan)}</td><td>${pct(r.margen)}</td></tr>`).join('')
  }</tbody></table></div>`;
}

// ───────────────────────── Insights ─────────────────────────
function insights(ventas, ventasPrev, movs, r) {
  const out = [];
  const add = (ico, html) => out.push(`<li><span class="ico">${ico}</span><span>${html}</span></li>`);
  const R = resumenVentas(ventas), P = resumenVentas(ventasPrev);
  if (!ventas.length) { add('ℹ︎', 'Todavía no hay ventas en este período. Cargá la primera con el botón <b>+</b>.'); return out.join(''); }

  if (ventasPrev.length && P.gan) {
    const d = (R.gan - P.gan) / Math.abs(P.gan);
    add(d >= 0 ? '▲' : '▼', `La ganancia ${d >= 0 ? 'subió' : 'bajó'} <b class="${d >= 0 ? 'pos' : 'neg'}">${Math.abs(Math.round(d * 100))}%</b> contra el período anterior (${short(P.gan)} → ${short(R.gan)}).`);
  }
  const cats = agrupar(ventas.filter((v) => v.negocio !== 'argenreps'), (v) => v.categoria).filter((c) => c.n >= 2 && c.k !== 'Sin dato');
  if (cats.length >= 2) {
    const byM = [...cats].sort((a, b) => b.margen - a.margen);
    add('★', `Mejor margen: <b>${esc(byM[0].k)}</b> (${pct(byM[0].margen)}). Peor: <b>${esc(byM.at(-1).k)}</b> (${pct(byM.at(-1).margen)}). Empujá lo primero en contenido y anuncios.`);
  }
  const canales = agrupar(ventas, (v) => v.canal).filter((c) => c.k !== 'Sin dato');
  if (canales.length) add('⇢', `El canal que más ganancia deja es <b>${esc(canales[0].k)}</b>: ${short(canales[0].gan)} en ${canales[0].n} ventas.`);

  const ads = sum(movs.filter((m) => m.tipo === 'publicidad'), (m) => m.monto);
  if (ads > 0) {
    const vAds = ventas.filter((v) => v.origen === 'Anuncio Meta');
    const g = sum(vAds, (v) => vm(v).gan), f = sum(vAds, (v) => vm(v).neta);
    const roas = f / ads;
    add('◎', `Ads: gastaron ${short(ads)} y las ventas marcadas como "Anuncio Meta" facturaron ${short(f)} (ROAS <b class="${roas >= 2 ? 'pos' : roas >= 1 ? 'warn' : 'neg'}">${roas.toFixed(1).replace('.', ',')}x</b>). Ganancia después de ads: <b class="${g - ads >= 0 ? 'pos' : 'neg'}">${short(g - ads)}</b>.`);
  }
  if (R.comision > 0) add('%', `Comisiones de cobro: ${short(R.comision)}, o sea el <b>${pct(R.comision / (R.gan + R.comision))}</b> de lo que hubieran ganado. Si podés, empujá transferencia o efectivo.`);

  const descuentos = sum(ventas, (v) => v.descuento);
  if (descuentos > 0 && R.gan > 0) add('−', `Regalaron ${short(descuentos)} en descuentos (${pct(descuentos / (R.gan + descuentos))} de la ganancia posible).`);

  const clientes = agrupar(S.data.ventas.filter((v) => v.cliente), (v) => v.cliente.trim().toLowerCase());
  const recurrentes = clientes.filter((c) => c.n >= 2).length;
  if (clientes.length >= 3) add('↺', `<b>${recurrentes}</b> de ${clientes.length} clientes compraron más de una vez (${pct(recurrentes / clientes.length)}). Escribiles cuando entre mercadería nueva.`);

  const dias = agrupar(ventas, (v) => DIAS[new Date(v.fecha + 'T12:00:00').getDay()]);
  if (ventas.length >= 6 && dias.length >= 3) add('◷', `El día que más ganancia deja es el <b>${dias[0].k.toLowerCase()}</b>. Publicá y activá anuncios el día anterior.`);

  const hace30 = addDays(today(), -30);
  const vendidos30 = new Map();
  for (const v of S.data.ventas) if (v.producto_id && v.fecha >= hace30) vendidos30.set(v.producto_id, (vendidos30.get(v.producto_id) || 0) + (v.cantidad || 1));
  const quietos = S.data.productos.filter((p) => p.stock > 0 && !vendidos30.has(p.id) && (!p.ingreso || p.ingreso <= hace30));
  if (quietos.length) add('⚠︎', `${quietos.length} producto${quietos.length > 1 ? 's' : ''} sin venderse hace +30 días: ${short(sum(quietos, (p) => p.stock * p.costo))} de plata parada. Probá bajar precio o armar combo.`);
  const reponer = S.data.productos.filter((p) => p.stock <= 1 && (vendidos30.get(p.id) || 0) >= 2);
  if (reponer.length) add('⟳', `Reponer: <b>${reponer.slice(0, 3).map((p) => esc(p.nombre)).join(', ')}</b>${reponer.length > 3 ? '…' : ''} (rotan rápido y queda poco).`);
  return out.join('');
}

// ───────────────────────── Vistas ─────────────────────────
function render() {
  if (!S.data) return;
  killCharts();
  qsa('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.tab === S.tab));
  const v = qs('#view');
  const views = { panel: viewPanel, ventas: viewVentas, argenreps: viewArgenreps, redes: viewRedes, mas: viewMas };
  v.innerHTML = views[S.tab]();
  applyBars();
  if (S.afterRender) { const f = S.afterRender; S.afterRender = null; f(); }
}

function viewPanel() {
  const r = rango(), rp = rangoPrevio();
  const ventasAll = porNegocio(S.data.ventas);
  const ventas = ventasAll.filter((v) => enRango(v.fecha, r));
  const prev = rp ? ventasAll.filter((v) => enRango(v.fecha, rp)) : [];
  const movs = porNegocio(S.data.movimientos).filter((m) => enRango(m.fecha, r));
  const R = resumenVentas(ventas), P = resumenVentas(prev);
  const gastos = gastosOperativos(movs);
  const neta = R.gan - gastos;
  const C = caja(S.negocio);
  S.afterRender = () => chartVentas('cVentas', ventas, r);

  // objetivo del mes
  const obj = cfg().objetivo_mensual;
  const objMonto = S.negocio === 'todo' ? (obj.supply || 0) + (obj.argenreps || 0) : obj[S.negocio] || 0;
  let objHtml = '';
  if (objMonto > 0) {
    const rm = rango('mes');
    const vMes = ventasAll.filter((v) => enRango(v.fecha, rm));
    const gMes = resumenVentas(vMes).gan - gastosOperativos(porNegocio(S.data.movimientos).filter((m) => enRango(m.fecha, rm)));
    const hoy = new Date(); const diasMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
    const ritmo = gMes / hoy.getDate() * diasMes;
    objHtml = `<div class="card"><div class="muted">Objetivo de ganancia del mes</div>
      <div class="kpis"><div><b class="${gMes >= objMonto ? 'pos' : ''}">${money(gMes)}</b> <span class="muted">de ${money(objMonto)}</span></div>
      <div class="muted">A este ritmo cerrás en <b class="${ritmo >= objMonto ? 'pos' : 'warn'}">${short(ritmo)}</b></div></div>${bar(gMes / objMonto)}</div>`;
  }

  return `<h2>Panel</h2>
  ${chips(NEGOCIOS, S.negocio, 'negocio')}
  ${chips(PERIODOS, S.periodo, 'periodo')}
  <div class="kpis">
    ${kpi('Ganancia neta', money(neta), `bruta ${short(R.gan)} − gastos ${short(gastos)}`, 'big', neta >= 0 ? 'pos' : 'neg')}
    ${kpi('Facturación', short(R.neta), delta(R.neta, P.neta))}
    ${kpi('Margen', pct(R.margen), `${R.n} ventas · ${num(R.unidades)} u.`)}
    ${kpi('Ticket promedio', short(R.ticket), delta(R.ticket, P.ticket))}
    ${kpi('Ganancia bruta', short(R.gan), delta(R.gan, P.gan))}
    ${kpi('Caja hoy', short(C.saldo), 'plata disponible', '', C.saldo >= 0 ? '' : 'neg')}
    ${kpi('Stock (costo)', short(C.stockCosto), `a precio venta ${short(C.stockVenta)}`)}
    ${kpi('Por cobrar', short(C.pendiente), 'saldos de señas')}
    ${kpi('Patrimonio', short(C.patrimonio), 'caja + stock + por cobrar')}
  </div>
  ${objHtml ? '<h3>Objetivo</h3>' + objHtml : ''}
  <h3>Qué está pasando</h3>
  <div class="card"><ul class="insights">${insights(ventas, prev, movs, r)}</ul></div>
  <h3>Ventas y ganancia</h3>
  <div class="card"><div class="chart-box"><canvas id="cVentas"></canvas></div></div>
  <h3>Dónde se gana la plata</h3>
  ${chips([['categoria', 'Categoría'], ['producto', 'Producto'], ['canal', 'Canal'], ['origen', 'Origen'], ['medio_pago', 'Medio de pago'], ['dia', 'Día'], ['marca', 'Marca']], S.breakdown, 'breakdown')}
  <div class="card">${breakdownTable(agrupar(ventas, S.breakdown === 'dia' ? (v) => DIAS[new Date(v.fecha + 'T12:00:00').getDay()] : S.breakdown === 'categoria' ? (v) => v.negocio === 'argenreps' ? 'Guía ' + (v.nivel || '') : v.categoria : (v) => v[S.breakdown]), R.gan)}</div>
  ${R.pendiente > 0 ? `<h3>Señas a cobrar</h3><div class="list">${ventasAll.filter((v) => vm(v).pendiente > 0).slice(0, 20).map(ventaItem).join('')}</div>` : ''}`;
}

function viewVentas() {
  const r = rango();
  const q = S.q.trim().toLowerCase();
  let ventas = porNegocio(S.data.ventas).filter((v) => enRango(v.fecha, r));
  if (q) ventas = ventas.filter((v) => [v.producto, v.cliente, v.contacto, v.marca, v.categoria, v.medio_pago, v.canal, v.notas, v.nivel, v.talle].join(' ').toLowerCase().includes(q));
  const R = resumenVentas(ventas);
  S.afterRender = () => { const s = qs('#qVentas'); if (s && S.q) { s.value = S.q; } };
  return `<h2>Ventas</h2>
  ${chips(NEGOCIOS, S.negocio, 'negocio')}
  ${chips(PERIODOS, S.periodo, 'periodo')}
  <input id="qVentas" class="search" type="search" placeholder="Buscar producto, cliente, medio…" autocomplete="off" enterkeyhint="search">
  <div class="kpis">${kpi('Facturación', short(R.neta), `${R.n} ventas`)}${kpi('Ganancia', short(R.gan), pct(R.margen) + ' margen', '', R.gan >= 0 ? 'pos' : 'neg')}</div>
  <h3>${ventas.length} venta${ventas.length === 1 ? '' : 's'}</h3>
  <div class="list">${ventas.map(ventaItem).join('') || '<div class="empty">No hay ventas acá todavía.</div>'}</div>`;
}

function cuentasDe(prefijo) { return cfg().cuentas.filter((c) => !prefijo || c.toLowerCase().startsWith(prefijo)); }
function statsCuenta(cuenta) {
  const rows = S.data.redes.filter((x) => x.cuenta === cuenta).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);
  const last = rows.at(-1);
  const antes = (d) => [...rows].reverse().find((x) => x.fecha <= addDays(today(), -d) && x.seguidores != null);
  const a7 = antes(7), a30 = antes(30);
  const seg = last?.seguidores;
  return { rows, last, seg, d7: seg != null && a7 ? seg - a7.seguidores : null, d30: seg != null && a30 ? seg - a30.seguidores : null,
    views30: sum(rows.filter((x) => x.fecha >= addDays(today(), -29)), (x) => x.views),
    consultas30: sum(rows.filter((x) => x.fecha >= addDays(today(), -29)), (x) => x.consultas) };
}
function canalDeCuenta(c) { const l = c.toLowerCase(); return l.includes('instagram') ? 'Instagram' : l.includes('tiktok') ? 'TikTok' : l.includes('discord') ? 'Discord' : null; }
function negocioDeCuenta(c) { return c.toLowerCase().startsWith('argenreps') ? 'argenreps' : 'supply'; }

function cuentaCard(c) {
  const s = statsCuenta(c);
  const canal = canalDeCuenta(c);
  const v30 = S.data.ventas.filter((v) => v.fecha >= addDays(today(), -29) && v.canal === canal && (v.negocio || 'supply') === negocioDeCuenta(c));
  const sg = (d) => (d == null ? '—' : `<span class="${d >= 0 ? 'pos' : 'neg'}">${d >= 0 ? '+' : ''}${num(d)}</span>`);
  return `<div class="card"><div class="item" data-action="nueva-red" data-cuenta="${esc(c)}">
    <div class="main"><div class="t">${esc(c)}</div><div class="d">${s.last ? 'Último dato ' + fmtDate(s.last.fecha) : 'Sin datos — tocá para cargar'}</div></div>
    <div class="r"><div class="a">${s.seg != null ? num(s.seg) : '—'}</div><div class="m muted">seguidores</div></div></div>
    <div class="row3"><div class="kpi"><div class="l">7 días</div><div class="v">${sg(s.d7)}</div></div>
    <div class="kpi"><div class="l">30 días</div><div class="v">${sg(s.d30)}</div></div>
    <div class="kpi"><div class="l">Ventas 30d</div><div class="v">${v30.length}</div><div class="s">${short(sum(v30, (v) => vm(v).gan))} gan.</div></div></div>
    ${s.views30 || s.consultas30 ? `<div class="hint">Views 30d: ${num(s.views30)} · Consultas: ${num(s.consultas30)}${s.consultas30 && v30.length ? ` · Cierre ${pct(v30.length / s.consultas30)}` : ''}</div>` : ''}
  </div>`;
}
function chartSeguidores(id, cuentas) {
  const colors = ['#d9dbe0', '#3ddc97', '#b18cff', '#6ea8fe', '#f5b84b', '#ff6b6b'];
  const fechas = [...new Set(S.data.redes.filter((x) => cuentas.includes(x.cuenta)).map((x) => x.fecha))].sort();
  if (!fechas.length) return false;
  chart(id, { type: 'line', data: { labels: fechas.map(fmtDate), datasets: cuentas.map((c, i) => {
    const map = new Map(S.data.redes.filter((x) => x.cuenta === c && x.seguidores != null).map((x) => [x.fecha, x.seguidores]));
    return { label: c, money: false, data: fechas.map((f) => map.get(f) ?? null), spanGaps: true, borderColor: colors[i % 6], backgroundColor: colors[i % 6], tension: .3, pointRadius: 2 };
  }).filter((d) => d.data.some((x) => x != null)) },
  options: { scales: { y: { ticks: { callback: (v) => num(v) } }, x: { ticks: { maxRotation: 0, maxTicksLimit: 6 } } } } });
  return true;
}

function viewArgenreps() {
  const r = rango(), rp = rangoPrevio();
  const all = S.data.ventas.filter((v) => v.negocio === 'argenreps');
  const ventas = all.filter((v) => enRango(v.fecha, r));
  const prev = rp ? all.filter((v) => enRango(v.fecha, rp)) : [];
  const R = resumenVentas(ventas), P = resumenVentas(prev);
  const gastos = gastosOperativos(S.data.movimientos.filter((m) => m.negocio === 'argenreps' && enRango(m.fecha, r)));
  const niveles = NIVELES.map((n) => { const vs = ventas.filter((v) => v.nivel === n); return { n, cant: vs.length, fact: sum(vs, (v) => vm(v).neta) }; });
  const cuentas = cuentasDe('argenreps');
  const nuevosSeg = sum(cuentas, (c) => { const rows = S.data.redes.filter((x) => x.cuenta === c && enRango(x.fecha, r) && x.seguidores != null).sort((a, b) => a.fecha.localeCompare(b.fecha)); return rows.length >= 2 ? rows.at(-1).seguidores - rows[0].seguidores : 0; });
  S.afterRender = () => { chartVentas('cAR', ventas, r); if (!chartSeguidores('cARSeg', cuentas)) qs('#cARSeg')?.closest('.card')?.classList.add('hidden'); };
  return `<h2>ArgenReps</h2>
  ${chips(PERIODOS, S.periodo, 'periodo')}
  <button class="btn primary" data-action="nueva-venta" data-negocio="argenreps">+ Venta de guía</button>
  <div class="kpis">
    ${kpi('Ganancia neta', money(R.gan - gastos), `gastos ${short(gastos)}`, 'big', R.gan - gastos >= 0 ? 'pos' : 'neg')}
    ${kpi('Guías vendidas', num(R.n), delta(R.n, P.n))}
    ${kpi('Facturación', short(R.neta), delta(R.neta, P.neta))}
    ${niveles.map((x) => kpi(x.n, `${x.cant}`, short(x.fact) + (R.n ? ` · ${pct(x.cant / R.n)} de las ventas` : ''))).join('')}
    ${kpi('Seguidores nuevos', nuevosSeg ? '+' + num(nuevosSeg) : '—', 'en el período')}
    ${kpi('Ventas c/ 1000 seg.', nuevosSeg > 0 ? (R.n / nuevosSeg * 1000).toFixed(1).replace('.', ',') : '—', 'conversión aprox.')}
  </div>
  <h3>Ventas de la guía</h3>
  <div class="card"><div class="chart-box"><canvas id="cAR"></canvas></div></div>
  <h3>Por dónde llegan</h3>
  <div class="card">${breakdownTable(agrupar(ventas, (v) => v.origen || v.canal), R.gan)}</div>
  <h3>Redes de ArgenReps</h3>
  <div class="card"><div class="chart-box"><canvas id="cARSeg"></canvas></div></div>
  ${cuentas.map(cuentaCard).join('')}
  <h3>Últimas ventas</h3>
  <div class="list">${ventas.slice(0, 30).map(ventaItem).join('') || '<div class="empty">Sin ventas de guía en este período.</div>'}</div>`;
}

function viewRedes() {
  const cuentas = cfg().cuentas;
  S.afterRender = () => { if (!chartSeguidores('cSeg', cuentas)) qs('#cSeg')?.closest('.card')?.classList.add('hidden'); };
  return `<h2>Redes</h2>
  <button class="btn primary" data-action="nueva-red">+ Cargar métricas</button>
  <p class="hint">Cargá los números una vez por semana (o por día si querés más detalle). Tocá una cuenta para cargarle datos.</p>
  <div class="card"><div class="chart-box tall"><canvas id="cSeg"></canvas></div></div>
  ${cuentas.map(cuentaCard).join('')}
  <h3>Historial</h3>
  <div class="list">${S.data.redes.slice(0, 60).map((x) => `<div class="item" data-action="edit-red" data-id="${x.id}">
    <div class="main"><div class="t">${esc(x.cuenta)}</div><div class="d">${fmtDate(x.fecha)} · ${esc(x.creado_por || '')}${x.views != null ? ' · ' + num(x.views) + ' views' : ''}${x.consultas != null ? ' · ' + num(x.consultas) + ' consultas' : ''}</div></div>
    <div class="r"><div class="a">${x.seguidores != null ? num(x.seguidores) : '—'}</div></div></div>`).join('') || '<div class="empty">Sin datos todavía.</div>'}</div>`;
}

function viewMas() {
  const sub = S.sub;
  if (sub === 'stock') return viewStock();
  if (sub === 'caja') return viewCaja();
  if (sub === 'clientes') return viewClientes();
  if (sub === 'actividad') return viewActividad();
  if (sub === 'ajustes') return viewAjustes();
  const C = caja('todo');
  return `<h2>Más</h2>
  <div class="menu">
    <button data-action="sub" data-v="caja"><span>Caja y movimientos</span><b>${short(C.saldo)}</b></button>
    <button data-action="sub" data-v="stock"><span>Stock</span><b>${num(sum(S.data.productos, (p) => Math.max(0, p.stock)))} u. · ${short(C.stockCosto)}</b></button>
    <button data-action="sub" data-v="clientes"><span>Clientes</span><b>${new Set(S.data.ventas.filter((v) => v.cliente).map((v) => v.cliente.trim().toLowerCase())).size}</b></button>
    <button data-action="sub" data-v="actividad"><span>Actividad</span><b>Quién cargó qué</b></button>
    <button data-action="sub" data-v="ajustes"><span>Ajustes</span><b>Dólar ${money(cfg().dolar)}</b></button>
    <button data-action="export"><span>Backup</span><b>Descargar todo</b></button>
  </div>
  <h3>Sesión</h3>
  <div class="card"><div class="muted">Conectado como <b>${esc(S.data.user)}</b>. Socios con acceso: ${S.data.socios.map(esc).join(', ')}.</div><br>
  <button class="btn danger" data-action="logout">Cerrar sesión</button></div>`;
}
const back = (t) => `<button class="btn sm" data-action="sub" data-v="">‹ Más</button><h2>${t}</h2>`;

function viewStock() {
  const q = S.qStock.trim().toLowerCase();
  let ps = S.data.productos;
  if (q) ps = ps.filter((p) => [p.nombre, p.marca, p.categoria, p.talle, p.proveedor].join(' ').toLowerCase().includes(q));
  const conStock = ps.filter((p) => p.stock > 0), sin = ps.filter((p) => p.stock <= 0);
  const C = caja('supply');
  S.afterRender = () => { const s = qs('#qStock'); if (s && S.qStock) s.value = S.qStock; };
  const it = (p) => { const m = p.precio > 0 ? (p.precio - p.costo) / p.precio : 0;
    return `<div class="item" data-action="edit-producto" data-id="${p.id}"><div class="main"><div class="t">${esc(p.nombre)}${p.talle ? ` <span class="muted">${esc(p.talle)}</span>` : ''}</div>
    <div class="d">${[p.marca, p.categoria].filter(Boolean).map(esc).join(' · ')} · costo ${money(p.costo)} · ${pct(m)}</div></div>
    <div class="r"><div class="a ${p.stock <= 0 ? 'neg' : p.stock === 1 ? 'warn' : ''}">${p.stock} u.</div><div class="m muted">${money(p.precio)}</div></div></div>`; };
  return `${back('Stock')}
  <button class="btn primary" data-action="nuevo-producto">+ Producto</button><br><br>
  <div class="kpis">${kpi('Valor al costo', short(C.stockCosto), `${num(sum(S.data.productos, (p) => Math.max(0, p.stock)))} unidades`)}
  ${kpi('Valor a la venta', short(C.stockVenta), `ganancia potencial ${short(C.stockVenta - C.stockCosto)}`)}</div><br>
  <input id="qStock" class="search" type="search" placeholder="Buscar en stock…" autocomplete="off" enterkeyhint="search">
  <div class="list">${conStock.map(it).join('') || '<div class="empty">Cargá tus productos para que el stock se descuente solo al vender.</div>'}</div>
  ${sin.length ? `<h3>Sin stock (${sin.length})</h3><div class="list">${sin.map(it).join('')}</div>` : ''}`;
}

function viewCaja() {
  const C = caja(S.negocio);
  const movs = porNegocio(S.data.movimientos);
  const socios = {};
  for (const m of S.data.movimientos) if (['aporte', 'retiro', 'capital_inicial'].includes(m.tipo)) {
    const k = m.socio || 'Sin asignar'; socios[k] = socios[k] || { ap: 0, re: 0 };
    if (m.tipo === 'retiro') socios[k].re += m.monto; else socios[k].ap += m.monto;
  }
  const inversion = sum(movs.filter((m) => TIPOS[m.tipo]?.g === 'inversion'), (m) => m.monto);
  return `${back('Caja')}
  ${chips(NEGOCIOS, S.negocio, 'negocio')}
  <button class="btn primary" data-action="nuevo-mov">+ Movimiento (gasto, aporte, retiro)</button><br><br>
  <div class="kpis">${kpi('Caja', money(C.saldo), 'plata disponible', 'big', C.saldo >= 0 ? '' : 'neg')}
  ${kpi('Stock al costo', short(C.stockCosto))}${kpi('Por cobrar', short(C.pendiente))}
  ${kpi('Patrimonio', short(C.patrimonio), 'caja + stock + por cobrar')}${kpi('Invertido en mercadería', short(inversion), 'compras + flete + impuestos')}</div>
  <p class="hint">Caja = capital y aportes − gastos − retiros + lo cobrado de ventas (ya sin comisiones ni envíos pagados).</p>
  ${Object.keys(socios).length ? `<h3>Socios</h3><div class="card"><table class="table"><thead><tr><th></th><th>Puso</th><th>Retiró</th><th>Neto</th></tr></thead><tbody>${
    Object.entries(socios).map(([k, s]) => `<tr><td>${esc(k)}</td><td>${short(s.ap)}</td><td>${short(s.re)}</td><td>${short(s.ap - s.re)}</td></tr>`).join('')}</tbody></table></div>` : ''}
  <h3>Movimientos</h3>
  <div class="list">${movs.map((m) => { const t = TIPOS[m.tipo] || { l: m.tipo, signo: -1 };
    return `<div class="item" data-action="edit-mov" data-id="${m.id}"><div class="main"><div class="t">${esc(t.l)}</div>
    <div class="d">${[fmtDate(m.fecha), m.descripcion, m.socio, m.negocio === 'argenreps' ? 'ArgenReps' : ''].filter(Boolean).map(esc).join(' · ')}</div></div>
    <div class="r"><div class="a ${t.signo > 0 ? 'pos' : ''}">${t.signo > 0 ? '+' : '−'}${money(m.monto)}</div>${m.monto_usd ? `<div class="m muted">US$${esc(m.monto_usd)}</div>` : ''}</div></div>`; }).join('') || '<div class="empty">Empezá cargando el capital inicial.</div>'}</div>`;
}

function viewClientes() {
  const map = new Map();
  for (const v of S.data.ventas) {
    if (!v.cliente) continue;
    const k = v.cliente.trim().toLowerCase(); const m = vm(v);
    const c = map.get(k) || { nombre: v.cliente.trim(), contacto: '', n: 0, total: 0, gan: 0, ultima: '', zona: '' };
    c.n++; c.total += m.total; c.gan += m.gan; if (v.fecha > c.ultima) c.ultima = v.fecha;
    c.contacto = c.contacto || v.contacto || ''; c.zona = c.zona || v.zona || ''; map.set(k, c);
  }
  const cs = [...map.values()].sort((a, b) => b.total - a.total);
  return `${back('Clientes')}
  <div class="kpis">${kpi('Clientes', num(cs.length))}${kpi('Compraron 2+ veces', num(cs.filter((c) => c.n > 1).length), cs.length ? pct(cs.filter((c) => c.n > 1).length / cs.length) : '')}</div><br>
  <div class="list">${cs.map((c) => `<div class="item" data-action="q-cliente" data-v="${esc(c.nombre)}"><div class="main"><div class="t">${esc(c.nombre)}</div>
  <div class="d">${[c.contacto, c.zona, 'última ' + fmtDate(c.ultima)].filter(Boolean).map(esc).join(' · ')}</div></div>
  <div class="r"><div class="a">${short(c.total)}</div><div class="m muted">${c.n} compra${c.n > 1 ? 's' : ''}</div></div></div>`).join('') || '<div class="empty">Cargá el cliente en cada venta para ver quién compra más.</div>'}</div>`;
}

function viewActividad() {
  const label = { crear: 'cargó', editar: 'editó', borrar: 'borró', login: 'entró', exportar: 'descargó backup' };
  const ent = { ventas: 'venta', movimientos: 'movimiento', productos: 'producto', redes: 'métricas', ajustes: 'ajustes', sesion: '', datos: '' };
  return `${back('Actividad')}
  <p class="hint">Todo lo que cargan, editan o borran queda registrado acá, con quién y cuándo.</p>
  <div class="list">${S.data.actividad.map((a) => `<div class="item"><div class="main"><div class="t">${esc(a.usuario)} ${esc(label[a.accion] || a.accion)} ${esc(ent[a.entidad] ?? a.entidad)}</div>
  <div class="d">${esc(a.resumen)}</div></div><div class="r"><div class="m muted">${esc(ago(a.cuando))}</div></div></div>`).join('')}</div>`;
}

function viewAjustes() {
  const c = cfg();
  return `${back('Ajustes')}
  <form id="formAjustes" class="card">
    <label>Dólar (ARS por USD)<input name="dolar" inputmode="decimal" value="${esc(c.dolar)}"></label>
    <h3>Comisión por medio de pago (%)</h3>
    <p class="hint">Se calcula sola al cargar la venta. Ej: si Mercado Pago te cobra 6,29%, poné 6,29.</p>
    <div class="row2">${MEDIOS.map((m) => `<label>${esc(m)}<input name="com_${esc(m)}" inputmode="decimal" value="${esc(String(c.comisiones[m] ?? 0).replace('.', ','))}"></label>`).join('')}</div>
    <h3>Objetivo de ganancia mensual</h3>
    <div class="row2"><label>Supply<input name="obj_supply" inputmode="decimal" value="${esc(c.objetivo_mensual.supply || '')}"></label>
    <label>ArgenReps<input name="obj_argenreps" inputmode="decimal" value="${esc(c.objetivo_mensual.argenreps || '')}"></label></div>
    <h3>Cuentas de redes</h3>
    <p class="hint">Una por línea. Empezá con "Supply ·" o "ArgenReps ·" para que se asignen solas.</p>
    <label><textarea name="cuentas" rows="6">${esc(c.cuentas.join('\n'))}</textarea></label>
    <button class="btn primary" type="submit">Guardar ajustes</button>
  </form>`;
}

// ───────────────────────── Formularios (bottom sheet) ─────────────────────────
function openSheet(html, onMount) {
  qs('#sheet').innerHTML = `<div class="grab"></div>${html}`;
  qs('#sheetWrap').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  qs('#sheet').scrollTop = 0;
  if (onMount) onMount(qs('#sheet'));
}
function closeSheet() {
  qs('#sheetWrap').classList.add('hidden');
  qs('#sheet').innerHTML = '';
  document.body.style.overflow = '';
  if (S.pendingRefresh) { S.pendingRefresh = false; render(); }
}
const head = (t, delAction, id) => `<div class="sheet-head"><h2>${esc(t)}</h2>${id ? `<button type="button" class="btn sm danger" data-action="${delAction}" data-id="${id}">Borrar</button>` : ''}<button type="button" class="btn sm" data-action="close-sheet">Cerrar</button></div>`;
const opt = (arr, cur, empty = '—') => `<option value="">${esc(empty)}</option>` + arr.map((x) => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('');
const inp = (label, name, val, extra = '') => `<label>${esc(label)}<input name="${name}" value="${esc(val ?? '')}" ${extra}></label>`;
const money_in = (label, name, val) => inp(label, name, val ?? '', 'inputmode="decimal" placeholder="0" autocomplete="off"');
const int_in = (label, name, val) => inp(label, name, val ?? '', 'inputmode="numeric" pattern="[0-9]*" placeholder="0" autocomplete="off"');
function datalist(id, values) { return `<datalist id="${id}">${[...new Set(values.filter(Boolean))].slice(0, 300).map((v) => `<option value="${esc(v)}">`).join('')}</datalist>`; }

function formVenta(v = {}) {
  const neg = v.negocio || S.ventaNegocio || 'supply';
  const isEdit = !!v.id;
  const prods = S.data.productos.filter((p) => p.stock > 0 || p.id === v.producto_id);
  openSheet(`${head(isEdit ? 'Editar venta' : 'Nueva venta', 'del-venta', v.id)}
  <form id="formVenta" data-id="${v.id || ''}" autocomplete="off">
    <div class="seg" id="segNeg"><button type="button" data-n="supply" class="${neg === 'supply' ? 'on' : ''}">Supply</button><button type="button" data-n="argenreps" class="${neg === 'argenreps' ? 'on' : ''}">ArgenReps</button></div>
    <input type="hidden" name="negocio" value="${neg}">
    <div class="row2">${inp('Fecha', 'fecha', v.fecha || today(), 'type="date" required')}${int_in('Cantidad', 'cantidad', v.cantidad ?? 1)}</div>

    <fieldset id="fsSupply" class="${neg === 'argenreps' ? 'hidden' : ''}">
      <label>Del stock<select name="producto_id"><option value="">— Producto manual (no descuenta stock) —</option>${prods.map((p) => `<option value="${p.id}" ${p.id === v.producto_id ? 'selected' : ''}>${esc(p.nombre)}${p.talle ? ' · ' + esc(p.talle) : ''} (${p.stock} u.)</option>`).join('')}</select></label>
      ${inp('Producto', 'producto', v.producto, 'list="dlProd" placeholder="Ej: Bape shark hoodie"')}
      <div class="row2">${inp('Marca', 'marca', v.marca, 'list="dlMarca"')}<label>Categoría<select name="categoria">${opt(CATEGORIAS, v.categoria)}</select></label></div>
      <div class="row2">${inp('Talle', 'talle', v.talle, 'autocapitalize="characters"')}<label>Modalidad<select name="modalidad">${opt(['Stock', 'Encargo'], v.modalidad || 'Stock', 'Stock')}</select></label></div>
    </fieldset>
    <fieldset id="fsAR" class="${neg === 'argenreps' ? '' : 'hidden'}">
      <label>Nivel de la guía<select name="nivel">${opt(NIVELES, v.nivel)}</select></label>
    </fieldset>

    <div class="row2">${money_in('Precio de venta (c/u)', 'precio_unit', v.precio_unit)}${money_in('Costo (c/u)', 'costo_unit', v.costo_unit ?? (neg === 'argenreps' ? 0 : ''))}</div>
    <p class="hint" id="costoHint">Costo puesto en Argentina: producto + flete + impuestos.</p>
    <div class="row2"><label>Medio de pago<select name="medio_pago">${opt(MEDIOS, v.medio_pago)}</select></label>${money_in('Comisión cobrada', 'comision', v.comision)}</div>
    <div class="row2"><label>Estado<select name="estado">${opt(['Pagado', 'Seña'], v.estado || 'Pagado', 'Pagado')}</select></label><span id="senaWrap" class="${v.estado === 'Seña' ? '' : 'hidden'}">${money_in('Seña cobrada', 'sena', v.sena)}</span></div>
    <div class="row2"><label>Canal de venta<select name="canal">${opt(CANALES, v.canal)}</select></label><label>Cómo nos conoció<select name="origen">${opt(ORIGENES, v.origen)}</select></label></div>
    <div class="row2">${inp('Cliente', 'cliente', v.cliente, 'list="dlCli" autocapitalize="words" placeholder="Nombre"')}${inp('Contacto', 'contacto', v.contacto, 'placeholder="@ig o WhatsApp" autocapitalize="none"')}</div>

    <details class="more" ${v.descuento || v.envio_cobrado || v.costo_envio || v.zona || v.notas ? 'open' : ''}><summary>Envío, descuento y notas</summary>
      <div class="row2"><label>Entrega<select name="entrega">${opt(ENTREGAS, v.entrega)}</select></label>${inp('Zona', 'zona', v.zona, 'list="dlZona" placeholder="Ej: Lomas"')}</div>
      <div class="row3">${money_in('Envío cobrado', 'envio_cobrado', v.envio_cobrado)}${money_in('Envío pagado', 'costo_envio', v.costo_envio)}${money_in('Descuento', 'descuento', v.descuento)}</div>
      <label>Notas<textarea name="notas" rows="2">${esc(v.notas || '')}</textarea></label>
    </details>
    ${isEdit ? `<p class="hint">Cargada por ${esc(v.creado_por)} ${esc(ago(v.creado_en))}${v.editado_por ? ` · editada por ${esc(v.editado_por)} ${esc(ago(v.editado_en))}` : ''}</p>` : ''}

    <div class="preview"><div class="nums"><div>Cobra<b id="pvTotal">$0</b></div><div>Ganancia<b id="pvGan">$0</b></div><div>Margen<b id="pvMar">—</b></div></div>
    <button class="btn primary" type="submit">${isEdit ? 'Guardar cambios' : 'Guardar venta'}</button></div>
    ${datalist('dlProd', S.data.ventas.map((x) => x.producto).concat(S.data.productos.map((p) => p.nombre)))}
    ${datalist('dlMarca', S.data.ventas.map((x) => x.marca).concat(S.data.productos.map((p) => p.marca)))}
    ${datalist('dlCli', S.data.ventas.map((x) => x.cliente))}${datalist('dlZona', S.data.ventas.map((x) => x.zona))}
  </form>`, (sh) => {
    const f = qs('#formVenta', sh);
    let comisionManual = isEdit && v.comision != null;
    const val = (n) => parseNum(f.elements[n]?.value);
    const upd = () => {
      const x = vm({ cantidad: val('cantidad') ?? 1, precio_unit: val('precio_unit'), descuento: val('descuento'), envio_cobrado: val('envio_cobrado') });
      if (!comisionManual) {
        const p = Number(cfg().comisiones[f.elements.medio_pago.value] || 0);
        const com = Math.round((x.total) * p / 100);
        f.elements.comision.value = com ? com : '';
      }
      const y = vm({ cantidad: val('cantidad') ?? 1, precio_unit: val('precio_unit'), costo_unit: val('costo_unit'), descuento: val('descuento'),
        envio_cobrado: val('envio_cobrado'), costo_envio: val('costo_envio'), comision: val('comision') });
      qs('#pvTotal', sh).textContent = money(y.total);
      qs('#pvGan', sh).textContent = money(y.gan); qs('#pvGan', sh).className = y.gan >= 0 ? 'pos' : 'neg';
      qs('#pvMar', sh).textContent = pct(y.margen);
    };
    f.addEventListener('input', (e) => { if (e.target.name === 'comision') comisionManual = e.target.value !== ''; upd(); });
    f.elements.medio_pago.addEventListener('change', () => { comisionManual = false; upd(); });
    f.elements.estado.addEventListener('change', () => qs('#senaWrap', sh).classList.toggle('hidden', f.elements.estado.value !== 'Seña'));
    f.elements.producto_id.addEventListener('change', () => {
      const p = S.data.productos.find((x) => String(x.id) === f.elements.producto_id.value); if (!p) return;
      f.elements.producto.value = p.nombre; f.elements.marca.value = p.marca || ''; f.elements.categoria.value = p.categoria || '';
      f.elements.talle.value = p.talle || ''; f.elements.costo_unit.value = p.costo || ''; f.elements.precio_unit.value = p.precio || ''; upd();
    });
    qsa('#segNeg button', sh).forEach((b) => b.addEventListener('click', () => {
      qsa('#segNeg button', sh).forEach((x) => x.classList.toggle('on', x === b));
      const n = b.dataset.n; f.elements.negocio.value = n;
      qs('#fsSupply', sh).classList.toggle('hidden', n !== 'supply'); qs('#fsAR', sh).classList.toggle('hidden', n !== 'argenreps');
      if (n === 'argenreps' && !f.elements.costo_unit.value) f.elements.costo_unit.value = '0';
      upd();
    }));
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const n = f.elements.negocio.value;
      const body = { negocio: n, fecha: f.elements.fecha.value };
      for (const k of ['cantidad', 'precio_unit', 'costo_unit', 'comision', 'sena', 'envio_cobrado', 'costo_envio', 'descuento']) body[k] = val(k);
      for (const k of ['medio_pago', 'estado', 'canal', 'origen', 'cliente', 'contacto', 'entrega', 'zona', 'notas']) body[k] = f.elements[k].value;
      if (n === 'supply') { for (const k of ['producto', 'marca', 'categoria', 'talle', 'modalidad']) body[k] = f.elements[k].value; body.producto_id = f.elements.producto_id.value ? Number(f.elements.producto_id.value) : null; body.nivel = null; }
      else { body.nivel = f.elements.nivel.value; body.producto_id = null; body.producto = 'Guía ' + (body.nivel || ''); body.categoria = 'Guía'; }
      if (!body.precio_unit) return toast('Falta el precio de venta', true);
      if (n === 'argenreps' && !body.nivel) return toast('Elegí el nivel de la guía', true);
      if (n === 'supply' && !body.producto) return toast('Falta el producto', true);
      if (body.estado !== 'Seña') body.sena = null;
      if (body.cantidad == null) body.cantidad = 1;
      await save(isEdit ? 'PUT' : 'POST', 'ventas' + (isEdit ? '/' + v.id : ''), body, isEdit ? 'Venta actualizada' : 'Venta guardada ✓');
    });
    upd();
  });
}

function formMov(m = {}) {
  const isEdit = !!m.id; const c = cfg();
  openSheet(`${head(isEdit ? 'Editar movimiento' : 'Nuevo movimiento', 'del-mov', m.id)}
  <form id="formMov" autocomplete="off">
    <label>Tipo<select name="tipo" required>${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}" ${k === (m.tipo || 'publicidad') ? 'selected' : ''}>${t.signo > 0 ? '＋ ' : '－ '}${esc(t.l)}</option>`).join('')}</select></label>
    <div class="row2">${inp('Fecha', 'fecha', m.fecha || today(), 'type="date" required')}<label>Negocio<select name="negocio"><option value="supply">Supply</option><option value="argenreps" ${m.negocio === 'argenreps' ? 'selected' : ''}>ArgenReps</option></select></label></div>
    <div class="row2">${money_in('Monto en pesos', 'monto', m.monto)}${money_in('o en USD', 'monto_usd', m.monto_usd)}</div>
    <p class="hint">Si cargás USD, se pasa a pesos con el dólar a ${money(c.dolar)}.</p>
    <div class="row2"><label>Medio<select name="medio">${opt(MEDIOS, m.medio)}</select></label><label>Socio<select name="socio">${opt(S.data.socios, m.socio)}</select></label></div>
    ${inp('Descripción', 'descripcion', m.descripcion, 'placeholder="Ej: Ads semana 2, lote Kakobuy…"')}
    <p class="hint" id="tipoHint"></p>
    <button class="btn primary" type="submit">Guardar</button>
  </form>`, (sh) => {
    const f = qs('#formMov', sh);
    const hints = { inversion: 'Inversión en mercadería: baja la caja pero NO la ganancia (el costo ya va en cada producto).', gasto: 'Gasto operativo: se resta de la ganancia neta.', ingreso: 'Entra plata a la caja.', retiro: 'Plata que se lleva un socio. Baja la caja, no la ganancia.' };
    const th = () => { qs('#tipoHint', sh).textContent = hints[TIPOS[f.elements.tipo.value].g]; };
    f.elements.tipo.addEventListener('change', th); th();
    f.elements.monto_usd.addEventListener('input', () => { const u = parseNum(f.elements.monto_usd.value); if (u) f.elements.monto.value = Math.round(u * c.dolar); });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = { tipo: f.elements.tipo.value, fecha: f.elements.fecha.value, negocio: f.elements.negocio.value, monto: parseNum(f.elements.monto.value),
        monto_usd: parseNum(f.elements.monto_usd.value), medio: f.elements.medio.value, socio: f.elements.socio.value, descripcion: f.elements.descripcion.value };
      if (!body.monto || body.monto <= 0) return toast('Poné un monto', true);
      await save(isEdit ? 'PUT' : 'POST', 'movimientos' + (isEdit ? '/' + m.id : ''), body, 'Movimiento guardado ✓');
    });
  });
}

function formProducto(p = {}) {
  const isEdit = !!p.id; const c = cfg();
  openSheet(`${head(isEdit ? 'Editar producto' : 'Nuevo producto', 'del-producto', p.id)}
  <form id="formProd" autocomplete="off">
    ${inp('Nombre', 'nombre', p.nombre, 'required list="dlProd2" placeholder="Ej: Remera Supreme box logo"')}
    <div class="row2">${inp('Marca', 'marca', p.marca, 'list="dlMarca2"')}<label>Categoría<select name="categoria">${opt(CATEGORIAS, p.categoria)}</select></label></div>
    <div class="row2">${inp('Talle', 'talle', p.talle, 'autocapitalize="characters"')}${int_in('Stock (unidades)', 'stock', p.stock ?? 1)}</div>
    <div class="row2">${money_in('Costo puesto (ARS)', 'costo', p.costo)}${money_in('o costo en USD', 'costo_usd', '')}</div>
    <p class="hint">Costo puesto = producto + flete + impuestos, por unidad. USD × ${money(c.dolar)}.</p>
    <div class="row2">${money_in('Precio de venta', 'precio', p.precio)}${int_in('Peso (g)', 'peso_g', p.peso_g)}</div>
    <div class="row2">${inp('Proveedor', 'proveedor', p.proveedor, 'placeholder="Ej: Kakobuy, retail USA"')}${inp('Ingresó', 'ingreso', p.ingreso || today(), 'type="date"')}</div>
    <label>Notas<textarea name="notas" rows="2">${esc(p.notas || '')}</textarea></label>
    <div class="preview"><div class="nums"><div>Ganancia c/u<b id="pvG">$0</b></div><div>Margen<b id="pvM">—</b></div><div>Markup<b id="pvX">—</b></div></div>
    <button class="btn primary" type="submit">Guardar</button></div>
    ${datalist('dlProd2', S.data.productos.map((x) => x.nombre))}${datalist('dlMarca2', S.data.productos.map((x) => x.marca))}
  </form>`, (sh) => {
    const f = qs('#formProd', sh);
    const upd = () => { const co = parseNum(f.elements.costo.value) || 0, pr = parseNum(f.elements.precio.value) || 0;
      qs('#pvG', sh).textContent = money(pr - co); qs('#pvM', sh).textContent = pr ? pct((pr - co) / pr) : '—'; qs('#pvX', sh).textContent = co ? (pr / co).toFixed(1).replace('.', ',') + 'x' : '—'; };
    f.elements.costo_usd.addEventListener('input', () => { const u = parseNum(f.elements.costo_usd.value); if (u) f.elements.costo.value = Math.round(u * c.dolar); upd(); });
    f.addEventListener('input', upd); upd();
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = { nombre: f.elements.nombre.value, marca: f.elements.marca.value, categoria: f.elements.categoria.value, talle: f.elements.talle.value,
        stock: parseNum(f.elements.stock.value) ?? 0, costo: parseNum(f.elements.costo.value) ?? 0, precio: parseNum(f.elements.precio.value) ?? 0,
        peso_g: parseNum(f.elements.peso_g.value), proveedor: f.elements.proveedor.value, ingreso: f.elements.ingreso.value, notas: f.elements.notas.value };
      if (!body.nombre.trim()) return toast('Falta el nombre', true);
      await save(isEdit ? 'PUT' : 'POST', 'productos' + (isEdit ? '/' + p.id : ''), body, 'Producto guardado ✓');
    });
  });
}

function formRed(r = {}) {
  const isEdit = !!r.id;
  const prev = !isEdit && r.cuenta ? statsCuenta(r.cuenta).last : null;
  openSheet(`${head(isEdit ? 'Editar métricas' : 'Cargar métricas', 'del-red', r.id)}
  <form id="formRed" autocomplete="off">
    <label>Cuenta<select name="cuenta" required>${opt(cfg().cuentas, r.cuenta, 'Elegí la cuenta')}</select></label>
    ${inp('Fecha', 'fecha', r.fecha || today(), 'type="date" required')}
    <div class="row2">${int_in('Seguidores (total)', 'seguidores', r.seguidores)}${int_in('Views del período', 'views', r.views)}</div>
    <div class="row2">${int_in('Likes del período', 'likes', r.likes)}${int_in('Posts / videos subidos', 'publicaciones', r.publicaciones)}</div>
    <div class="row2">${int_in('Consultas / DMs', 'consultas', r.consultas)}${int_in('Clics al link', 'clics_link', r.clics_link)}</div>
    <p class="hint" id="redHint">${prev ? `Último dato (${fmtDate(prev.fecha)}): ${num(prev.seguidores)} seguidores.` : 'Views, likes, posts y consultas: lo que pasó desde la última carga.'}</p>
    <label>Notas<textarea name="notas" rows="2" placeholder="Ej: video viral del hoodie">${esc(r.notas || '')}</textarea></label>
    <button class="btn primary" type="submit">Guardar</button>
  </form>`, (sh) => {
    const f = qs('#formRed', sh);
    f.elements.cuenta.addEventListener('change', () => { const l = statsCuenta(f.elements.cuenta.value).last; qs('#redHint', sh).textContent = l ? `Último dato (${fmtDate(l.fecha)}): ${num(l.seguidores)} seguidores.` : 'Primera carga de esta cuenta.'; });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = { cuenta: f.elements.cuenta.value, fecha: f.elements.fecha.value, notas: f.elements.notas.value };
      for (const k of ['seguidores', 'views', 'likes', 'publicaciones', 'consultas', 'clics_link']) body[k] = parseNum(f.elements[k].value);
      if (!body.cuenta) return toast('Elegí la cuenta', true);
      await save(isEdit ? 'PUT' : 'POST', 'redes' + (isEdit ? '/' + r.id : ''), body, 'Métricas guardadas ✓');
    });
  });
}

function menuAgregar() {
  openSheet(`${head('Agregar')}
  <div class="menu">
    <button data-action="nueva-venta" data-negocio="supply"><span>Supply</span><b>Venta</b></button>
    <button data-action="nueva-venta" data-negocio="argenreps"><span>ArgenReps</span><b>Venta de guía</b></button>
    <button data-action="nuevo-mov"><span>Caja</span><b>Gasto / aporte</b></button>
    <button data-action="nuevo-producto"><span>Stock</span><b>Producto</b></button>
    <button data-action="nueva-red"><span>Redes</span><b>Métricas</b></button>
  </div>`);
}

let saving = false;
async function save(method, path, body, okMsg) {
  if (saving) return; saving = true;
  const btn = qs('#sheet button[type=submit]'); if (btn) btn.disabled = true;
  try {
    await api(method, path, body);
    closeSheet(); toast(okMsg);
    await loadData();
  } catch (e) { toast(e.message, true); } finally { saving = false; if (btn) btn.disabled = false; }
}
async function del(path, what) {
  if (!confirm(`¿Borrar ${what}? Queda registrado en la actividad.`)) return;
  try { await api('DELETE', path); closeSheet(); toast('Borrado'); await loadData(); } catch (e) { toast(e.message, true); }
}

// ───────────────────────── Eventos ─────────────────────────
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-action], .tabbar button[data-tab]');
  if (!t) return;
  if (t.dataset.tab) { S.tab = t.dataset.tab; S.sub = null; window.scrollTo(0, 0); return render(); }
  const a = t.dataset.action, id = Number(t.dataset.id);
  const find = (tbl) => S.data[tbl].find((x) => x.id === id);
  switch (a) {
    case 'periodo': S.periodo = t.dataset.v; return render();
    case 'negocio': S.negocio = t.dataset.v; return render();
    case 'breakdown': S.breakdown = t.dataset.v; return render();
    case 'sub': S.sub = t.dataset.v || null; window.scrollTo(0, 0); return render();
    case 'close-sheet': return closeSheet();
    case 'nueva-venta': S.ventaNegocio = t.dataset.negocio || 'supply'; return formVenta();
    case 'edit-venta': S.ventaNegocio = null; return formVenta(find('ventas'));
    case 'nuevo-mov': return formMov();
    case 'edit-mov': return formMov(find('movimientos'));
    case 'nuevo-producto': return formProducto();
    case 'edit-producto': return formProducto(find('productos'));
    case 'nueva-red': return formRed({ cuenta: t.dataset.cuenta });
    case 'edit-red': return formRed(find('redes'));
    case 'del-venta': return del('ventas/' + id, 'esta venta (si salió del stock, se devuelve)');
    case 'del-mov': return del('movimientos/' + id, 'este movimiento');
    case 'del-producto': return del('productos/' + id, 'este producto');
    case 'del-red': return del('redes/' + id, 'esta carga');
    case 'q-cliente': S.tab = 'ventas'; S.sub = null; S.q = t.dataset.v; S.periodo = 'todo'; S.negocio = 'todo'; return render();
    case 'export': return exportar();
    case 'logout': await api('DELETE', 'login').catch(() => {}); return showLogin();
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'qVentas') { S.q = e.target.value; const pos = e.target.selectionStart; render(); const s = qs('#qVentas'); s.focus(); s.setSelectionRange(pos, pos); }
  if (e.target.id === 'qStock') { S.qStock = e.target.value; const pos = e.target.selectionStart; render(); const s = qs('#qStock'); s.focus(); s.setSelectionRange(pos, pos); }
});
document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'formAjustes') return;
  e.preventDefault();
  const f = e.target;
  const comisiones = {}; for (const m of MEDIOS) comisiones[m] = parseNum(f.elements['com_' + m].value) || 0;
  const body = { dolar: parseNum(f.elements.dolar.value) || DEFAULT_CONFIG.dolar, comisiones,
    objetivo_mensual: { supply: parseNum(f.elements.obj_supply.value) || 0, argenreps: parseNum(f.elements.obj_argenreps.value) || 0 },
    cuentas: f.elements.cuentas.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 30) };
  try { await api('PUT', 'config', body); toast('Ajustes guardados ✓'); await loadData(); } catch (err) { toast(err.message, true); }
});
qs('#fab').addEventListener('click', menuAgregar);

// ───────────────────────── Backup ─────────────────────────
function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function toCSV(rows) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  // prefijo ' en celdas que empiezan con = + - @ para que Excel no las ejecute como fórmula
  const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && isNaN(Number(s))) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  return '﻿' + [cols.join(';'), ...rows.map((r) => cols.map((c) => cell(r[c])).join(';'))].join('\n');
}
async function exportar() {
  openSheet(`${head('Backup')}
  <p class="muted">Descargá una copia de todo. Guardala en un lugar seguro: tiene datos de clientes.</p>
  <div class="list"><button class="btn" data-x="json">Todo (JSON)</button><button class="btn" data-x="ventas">Ventas (Excel / CSV)</button>
  <button class="btn" data-x="movimientos">Movimientos (CSV)</button><button class="btn" data-x="productos">Stock (CSV)</button><button class="btn" data-x="redes">Redes (CSV)</button></div>`, (sh) => {
    qsa('[data-x]', sh).forEach((b) => b.addEventListener('click', async () => {
      try {
        const d = await api('GET', 'export'); const fecha = today();
        if (b.dataset.x === 'json') download(`panel-backup-${fecha}.json`, JSON.stringify(d, null, 1), 'application/json');
        else download(`panel-${b.dataset.x}-${fecha}.csv`, toCSV(d[b.dataset.x]), 'text/csv;charset=utf-8');
      } catch (e) { toast(e.message, true); }
    }));
  });
}

// ───────────────────────── Carga y tiempo real ─────────────────────────
async function loadData() {
  const prevUser = S.data?.actividad?.[0]?.id;
  const d = await api('GET', 'data');
  const nuevos = prevUser ? d.actividad.filter((a) => a.id > prevUser && a.usuario !== d.user && a.accion !== 'login') : [];
  S.data = d; S.version = d.version;
  qs('#whoami').textContent = d.user;
  if (nuevos.length) toast(`${nuevos[0].usuario} ${nuevos[0].accion === 'crear' ? 'cargó' : nuevos[0].accion === 'borrar' ? 'borró' : 'editó'}: ${nuevos[0].resumen}`.slice(0, 90));
  if (!qs('#sheetWrap').classList.contains('hidden')) { S.pendingRefresh = true; return; }
  render();
}
async function poll() {
  if (document.visibilityState !== 'visible' || !S.data) return;
  try {
    const { v } = await api('GET', 'version');
    setOnline(true);
    if (v !== S.version) await loadData();
  } catch { setOnline(false); }
}
function setOnline(on) { S.online = on; qs('.live').classList.toggle('off', !on); qs('#liveText').textContent = on ? 'en vivo' : 'sin conexión'; }
setInterval(poll, 8000);
document.addEventListener('visibilitychange', poll);
window.addEventListener('online', poll);

// ───────────────────────── Login ─────────────────────────
function showLogin() {
  S.data = null; closeSheet();
  qs('#app').classList.add('hidden'); qs('#login').classList.remove('hidden');
}
qs('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target; const err = qs('#loginError'); err.textContent = '';
  const btn = f.querySelector('button'); btn.disabled = true;
  try {
    await api('POST', 'login', { user: f.user.value, pass: f.pass.value });
    f.pass.value = ''; await start();
  } catch (x) { err.textContent = x.message; } finally { btn.disabled = false; }
});
async function start() {
  try {
    await loadData();
    qs('#login').classList.add('hidden'); qs('#app').classList.remove('hidden');
  } catch (e) {
    if (!S.data) { showLogin(); if (e.message !== 'Sesión vencida') qs('#loginError').textContent = e.message; }
  }
}
start();
