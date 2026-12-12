import { checkPassword, makeCookie, clearCookie, isSecure, loginBlocked, recordLogin } from '../../lib/auth.js';
import { log } from '../../lib/db.js';

const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
});

export async function onRequestPost({ request, env }) {
  let body = {};
  try { body = await request.json(); } catch {}
  const user = String(body.user || '').trim().toLowerCase().slice(0, 40);
  const ip = request.headers.get('CF-Connecting-IP') || 'local';

  if (await loginBlocked(env.DB, ip, user)) {
    return json({ error: 'Demasiados intentos. Esperá 15 minutos.' }, 429);
  }
  const ok = await checkPassword(env, user, body.pass);
  await recordLogin(env.DB, ip, user, ok);
  if (!ok) {
    await new Promise((r) => setTimeout(r, 800));
    return json({ error: 'Usuario o clave incorrectos' }, 401);
  }
  await log(env.DB, user, 'login', 'sesion', null, `Ingresó desde ${request.cf?.city || ip}`);
  return json({ ok: true, user }, 200, { 'Set-Cookie': await makeCookie(env, user, isSecure(request)) });
}

export async function onRequestDelete({ request }) {
  return json({ ok: true }, 200, { 'Set-Cookie': clearCookie(isSecure(request)) });
}
