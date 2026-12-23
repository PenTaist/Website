import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import { config } from '../config.js';

const scrypt = promisify(scryptCb);
const PARAMS = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEYLEN = 64;
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

const sessions = new Map();
const attempts = new Map();

export const COOKIE = '__Host-pt_admin';

export const hashPassword = async (password) => {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, KEYLEN, PARAMS);
  return `scrypt$${PARAMS.N}$${PARAMS.r}$${PARAMS.p}$${salt.toString('base64')}$${key.toString('base64')}`;
};

const verifyPassword = async (password, stored) => {
  const [scheme, N, r, p, salt, hash] = String(stored).split('$');
  if (scheme !== 'scrypt') return false;
  const expected = Buffer.from(hash, 'base64');
  const key = await scrypt(password.normalize('NFKC'), Buffer.from(salt, 'base64'), expected.length, {
    N: Number(N),
    r: Number(r),
    p: Number(p),
    maxmem: PARAMS.maxmem,
  });
  return timingSafeEqual(key, expected);
};

const loadHash = async () => {
  try {
    return JSON.parse(await fs.readFile(config.paths.admin, 'utf8')).passwordHash;
  } catch {
    return null;
  }
};

const digest = (token) => createHash('sha256').update(token).digest('hex');

export const isLocked = (ip) => {
  const entry = attempts.get(ip);
  if (!entry) return false;
  if (entry.until && entry.until < Date.now()) {
    attempts.delete(ip);
    return false;
  }
  return Boolean(entry.until);
};

export const login = async (ip, password) => {
  if (isLocked(ip)) return { error: 'locked' };
  const stored = await loadHash();
  if (!stored) return { error: 'unconfigured' };

  const ok = typeof password === 'string' && password.length <= 256 && (await verifyPassword(password, stored));
  if (!ok) {
    const entry = attempts.get(ip) ?? { count: 0 };
    entry.count += 1;
    if (entry.count >= MAX_FAILS) entry.until = Date.now() + LOCK_MS;
    attempts.set(ip, entry);
    return { error: 'invalid' };
  }

  attempts.delete(ip);
  const token = randomBytes(32).toString('base64url');
  sessions.set(digest(token), { expires: Date.now() + config.sessionTtl });
  return { token };
};

export const checkSession = (token) => {
  if (!token) return false;
  const key = digest(token);
  const session = sessions.get(key);
  if (!session || session.expires < Date.now()) {
    sessions.delete(key);
    return false;
  }
  session.expires = Date.now() + config.sessionTtl;
  return true;
};

export const logout = (token) => token && sessions.delete(digest(token));

setInterval(() => {
  const now = Date.now();
  sessions.forEach((s, key) => s.expires < now && sessions.delete(key));
  attempts.forEach((a, ip) => a.until && a.until < now && attempts.delete(ip));
}, 60_000).unref();
