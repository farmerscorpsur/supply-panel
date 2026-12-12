// Login para 2+ usuarios. Usuarios y claves en el secret USERS: "ra:clave1,socio:clave2"
// Sesión en cookie HttpOnly firmada con HMAC (secret SESSION_SECRET). Dura 14 días.
// Cambiar SESSION_SECRET en Cloudflare cierra todas las sesiones abiertas.
const enc = new TextEncoder();
const COOKIE_SECURE = '__Host-sp_session'; // __Host-: solo HTTPS, solo este dominio, no pisable por subdominios
const COOKIE_DEV = 'sp_session';
const DAYS = 14;

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

// Comparación en tiempo constante (hashea ambos lados para igualar largos)
async function safeEqual(a, b) {
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(String(a))),
    crypto.subtle.digest('SHA-256', enc.encode(String(b))),
  ]);
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  let r = 0;
  for (let i = 0; i < x.length; i++) r |= x[i] ^ y[i];
  return r === 0;
}

export function parseUsers(env) {
  const map = {};
  for (const pair of String(env.USERS || '').split(',')) {
    const i = pair.indexOf(':');
    if (i > 0) map[pair.slice(0, i).trim().toLowerCase()] = pair.slice(i + 1).trim();
  }
  return map;
}

export async function checkPassword(env, user, pass) {
  const users = parseUsers(env);
  const real = users[String(user || '').trim().toLowerCase()];
  const ok = await safeEqual(real || 'x-no-user-x', String(pass || ''));
  return !!real && ok;
}

export const isSecure = (request) => new URL(request.url).protocol === 'https:';

export async function makeCookie(env, user, secure) {
  const exp = Date.now() + DAYS * 864e5;
  const payload = `${user}|${exp}`;
  const sig = await hmac(env.SESSION_SECRET, payload);
  const name = secure ? COOKIE_SECURE : COOKIE_DEV;
  return `${name}=${encodeURIComponent(`${payload}|${sig}`)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${DAYS * 86400}${secure ? '; Secure' : ''}`;
}

export function clearCookie(secure) {
  const name = secure ? COOKIE_SECURE : COOKIE_DEV;
  return `${name}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
}

export async function getUser(request, env) {
  if (!env.SESSION_SECRET) return null;
  const name = isSecure(request) ? COOKIE_SECURE : COOKIE_DEV;
  const raw = (request.headers.get('Cookie') || '').split(';').map((c) => c.trim()).find((c) => c.startsWith(name + '='));
  if (!raw) return null;
  const [user, exp, sig] = decodeURIComponent(raw.slice(name.length + 1)).split('|');
  if (!user || !exp || !sig || Number(exp) < Date.now()) return null;
  const good = await hmac(env.SESSION_SECRET, `${user}|${exp}`);
  if (!(await safeEqual(good, sig))) return null;
  if (!parseUsers(env)[user]) return null; // si sacan al usuario del secret, pierde acceso al toque
  return user;
}

// Anti fuerza bruta: máx 5 intentos fallidos por IP cada 15 min y 20 por usuario.
export async function loginBlocked(db, ip, user) {
  const since = new Date(Date.now() - 15 * 60e3).toISOString();
  const r = await db.prepare(
    `SELECT SUM(ip = ?) AS por_ip, SUM(usuario = ?) AS por_user FROM login_intentos WHERE cuando > ? AND ok = 0`
  ).bind(ip, user, since).first();
  return (r?.por_ip || 0) >= 5 || (r?.por_user || 0) >= 20;
}

export async function recordLogin(db, ip, user, ok) {
  await db.batch([
    db.prepare('INSERT INTO login_intentos (cuando, ip, usuario, ok) VALUES (?,?,?,?)').bind(new Date().toISOString(), ip, user.slice(0, 40), ok ? 1 : 0),
    db.prepare('DELETE FROM login_intentos WHERE cuando < ?').bind(new Date(Date.now() - 7 * 864e5).toISOString()),
  ]);
}
