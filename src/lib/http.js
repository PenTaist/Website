import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
};

export const SITE_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(config.dev ? [] : ['upgrade-insecure-requests']),
].join('; ');

export const securityHeaders = (csp = SITE_CSP) => ({
  'Content-Security-Policy': csp,
  ...(!config.dev && { 'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload' }),
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=(), browsing-topics=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Permitted-Cross-Domain-Policies': 'none',
});

export const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { ...securityHeaders(), ...headers });
  res.end(body);
};

export const sendJson = (res, status, data, headers = {}) =>
  send(res, status, JSON.stringify(data), { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store', ...headers });

export const readJson = (req, limit = 512 * 1024) =>
  new Promise((resolve, reject) => {
    if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) return reject(Object.assign(new Error('type'), { status: 415 }));
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('too large'), { status: 413 }));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(Object.assign(new Error('json'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });

export const parseCookies = (header = '') =>
  Object.fromEntries(
    header
      .split(';')
      .map((part) => part.trim().split('='))
      .filter(([k, v]) => k && v)
      .map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]),
  );

const VERSIONED = /^\/assets\/v\/[0-9a-f]{10}\//;

export const serveFile = async (req, res, rootDir, urlPath, { csp, fallback } = {}) => {
  const hashed = VERSIONED.test(urlPath);
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath.replace(VERSIONED, '/assets/'));
  } catch {
    return send(res, 400, 'Bad request');
  }
  let file = path.resolve(rootDir, `.${path.posix.normalize(`/${decoded}`)}`);
  if (!file.startsWith(rootDir)) return send(res, 403, 'Forbidden');

  let stat = await fs.stat(file).catch(() => null);
  if (stat?.isDirectory()) {
    if (!urlPath.endsWith('/')) return send(res, 301, '', { Location: `${urlPath}/` });
    file = path.join(file, 'index.html');
    stat = await fs.stat(file).catch(() => null);
  }
  let status = 200;
  if (!stat?.isFile() || path.basename(file).startsWith('.') && !file.includes(`${path.sep}.well-known${path.sep}`)) {
    if (!fallback) return send(res, 404, 'Not found', { 'Content-Type': MIME['.txt'] });
    file = fallback;
    status = 404;
  }

  const ext = path.extname(file);
  res.writeHead(status, {
    ...securityHeaders(csp),
    'Content-Type': MIME[ext] ?? 'application/octet-stream',
    'Cache-Control': ext === '.html' || !hashed ? 'no-cache' : 'public, max-age=31536000, immutable',
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
};
