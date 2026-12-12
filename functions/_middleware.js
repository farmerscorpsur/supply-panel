import { getUser } from '../lib/auth.js';
import { ensureSchema } from '../lib/db.js';

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});

export async function onRequest(context) {
  const { request, env, next, data } = context;
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/')) return next();

  if (!env.DB) return json({ error: 'Falta conectar la base D1 con el nombre DB en Cloudflare.' }, 500);
  if (!env.USERS || !env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    return json({ error: 'Faltan los secrets USERS y SESSION_SECRET (mínimo 32 caracteres) en Cloudflare.' }, 500);
  }

  // CSRF: toda escritura tiene que venir de esta misma web (Origin igual) y con el header propio de la app
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const origin = request.headers.get('Origin');
    if (!origin || origin !== url.origin || request.headers.get('X-SP') !== '1') {
      return json({ error: 'Origen no permitido' }, 403);
    }
    const len = Number(request.headers.get('Content-Length') || 0);
    if (len > 100_000) return json({ error: 'Request demasiado grande' }, 413);
  }

  try {
    await ensureSchema(env.DB);
    if (url.pathname === '/api/login') return await next();

    const user = await getUser(request, env);
    if (!user) return json({ error: 'No autorizado' }, 401);
    data.user = user;
    return await next();
  } catch (e) {
    console.error(e);
    return json({ error: 'Error interno' }, 500); // sin filtrar detalles al cliente
  }
}
