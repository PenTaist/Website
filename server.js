import http from 'node:http';
import path from 'node:path';
import { config } from './src/config.js';
import { build } from './src/build.js';
import { readData, writeData, ValidationError } from './src/lib/store.js';
import { login, logout, checkSession, isLocked, COOKIE } from './src/lib/auth.js';
import { send, sendJson, readJson, parseCookies, serveFile } from './src/lib/http.js';

const ADMIN_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const adminHeaders = { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' };

const clientIp = (req) => {
  const remote = req.socket.remoteAddress ?? '';
  const proxied = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote);
  return (proxied && req.headers['x-real-ip']) || remote;
};

const sameOrigin = (req) => {
  const origin = req.headers.origin;
  if (!origin) return req.headers['sec-fetch-site'] === 'same-origin';
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
};

const cookie = (value, maxAge) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

const api = async (req, res, route) => {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  const authed = checkSession(token);
  const json = (status, data, headers) => sendJson(res, status, data, { ...adminHeaders, ...headers });

  if (req.method !== 'GET' && !sameOrigin(req)) return json(403, { error: 'Origine refusée.' });

  if (route === 'session' && req.method === 'GET') return json(200, { authenticated: authed });

  if (route === 'login' && req.method === 'POST') {
    const ip = clientIp(req);
    if (isLocked(ip)) return json(429, { error: 'Trop de tentatives. Réessaie dans 15 minutes.' });
    const { password } = await readJson(req, 4096);
    const result = await login(ip, password);
    if (result.error === 'unconfigured') return json(503, { error: 'Aucun mot de passe configuré : lance « npm run set-password ».' });
    if (result.error === 'locked') return json(429, { error: 'Trop de tentatives. Réessaie dans 15 minutes.' });
    if (result.error) return json(401, { error: 'Mot de passe incorrect.' });
    return json(200, { ok: true }, { 'Set-Cookie': cookie(result.token, config.sessionTtl / 1000) });
  }

  if (route === 'logout' && req.method === 'POST') {
    logout(token);
    return json(200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
  }

  if (!authed) return json(401, { error: 'Session expirée, reconnecte-toi.' });

  if (route === 'data' && req.method === 'GET') return json(200, await readData());

  if (route === 'data' && req.method === 'PUT') {
    const data = await writeData(await readJson(req));
    await build(data);
    return json(200, { ok: true, data });
  }

  return json(404, { error: 'Route inconnue.' });
};

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  try {
    if (pathname.startsWith('/admin/api/')) return await api(req, res, pathname.slice('/admin/api/'.length));
    if (!['GET', 'HEAD'].includes(req.method)) return send(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
    if (pathname === '/admin') return send(res, 301, '', { Location: '/admin/' });
    if (pathname.startsWith('/admin/')) {
      res.setHeader('X-Robots-Tag', adminHeaders['X-Robots-Tag']);
      return await serveFile(req, res, config.paths.adminUi, pathname.slice('/admin'.length), { csp: ADMIN_CSP });
    }
    if (config.dev) {
      return await serveFile(req, res, config.paths.public, pathname, { fallback: path.join(config.paths.public, '404.html') });
    }
    return send(res, 404, 'Not found');
  } catch (err) {
    if (err instanceof ValidationError) return sendJson(res, 422, { error: err.message }, adminHeaders);
    if (err.status) return sendJson(res, err.status, { error: 'Requête invalide.' }, adminHeaders);
    console.error(err);
    return sendJson(res, 500, { error: 'Erreur serveur.' }, adminHeaders);
  }
});

server.headersTimeout = 10_000;
server.requestTimeout = 15_000;

await build();
server.listen(config.port, config.host, () => {
  console.log(`✔ ${config.dev ? 'Site + admin' : 'Admin'} sur http://${config.host}:${config.port}${config.dev ? '/' : '/admin/'}`);
});

const shutdown = () => server.close(() => process.exit(0));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
