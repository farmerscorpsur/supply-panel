// Worker principal: sirve la app (carpeta public/) y la API en /api/*
import { onRequest as middleware } from './middleware.js';
import { onRequestPost as loginPost, onRequestDelete as loginDelete } from './login.js';
import { onRequest as api } from './api.js';

const SEC_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Cache-Control': 'no-store',
};

async function route(context) {
  const { request } = context;
  const path = new URL(request.url).pathname;
  if (path === '/api/login') {
    if (request.method === 'POST') return loginPost(context);
    if (request.method === 'DELETE') return loginDelete(context);
    return new Response('Method not allowed', { status: 405 });
  }
  context.params = { path: path.replace(/^\/api\/?/, '').split('/').filter(Boolean) };
  return api(context);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

    const context = { request, env, data: {}, params: {}, waitUntil: ctx.waitUntil.bind(ctx) };
    context.next = () => route(context);
    const res = await middleware(context);

    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(SEC_HEADERS)) out.headers.set(k, v);
    return out;
  },
};
