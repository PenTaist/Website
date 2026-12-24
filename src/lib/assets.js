import fs from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.svg', '.xml', '.txt', '.json', '.webmanifest']);
const MIN_SIZE = 512;

const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);

const hash = (...buffers) => {
  const h = createHash('sha256');
  buffers.forEach((b) => h.update(b));
  return h.digest('hex').slice(0, 10);
};

const walk = async (dir) => {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])));
  return nested.flat();
};

export const createAssets = async (publicDir) => {
  const assetsDir = path.join(publicDir, 'assets');
  const scripts = (await walk(assetsDir)).filter((f) => f.endsWith('.js')).sort();
  const modulesHash = hash(...scripts.flatMap((f) => [path.relative(publicDir, f), readFileSync(f)]));
  const fileHashes = new Map();

  const versioned = (url, version) => `/assets/v/${version}${url.slice('/assets'.length)}`;

  return {
    url(url) {
      if (url.endsWith('.js')) return versioned(url, modulesHash);
      if (!fileHashes.has(url)) fileHashes.set(url, hash(readFileSync(path.join(publicDir, url))));
      return versioned(url, fileHashes.get(url));
    },

    async bundle(target, sources) {
      const parts = await Promise.all(sources.map((src) => fs.readFile(path.join(publicDir, src), 'utf8')));
      const css = `${parts.map((part) => part.trim()).join('\n\n')}\n`;
      await writeIfChanged(path.join(publicDir, target), css);
      fileHashes.delete(target);
      return target;
    },
  };
};

const IMPORT = /^import\s*(?:\{([^}]*)\}\s*from\s*)?'(\.[^']+)';\n?/gm;
const EXPORT = /^export\s+(?:const|let|function|class)\s+([\w$]+)/gm;
const EXPORT_LIST = /^export\s*\{([^}]*)\};?\n?/gm;
const names = (list) => list.split(',').map((n) => n.trim()).filter(Boolean);

const writeIfChanged = async (file, content) => {
  const current = await fs.readFile(file, 'utf8').catch(() => null);
  if (current !== content) await fs.writeFile(file, content);
};

export const bundleScript = async (publicDir, target, entry) => {
  const ids = new Map();
  const modules = [];
  const visit = async (file) => {
    if (ids.has(file)) return ids.get(file);
    const id = `m${ids.size}`;
    ids.set(file, id);
    const source = await fs.readFile(file, 'utf8');
    const imports = [];
    for (const [, list, spec] of source.matchAll(IMPORT)) {
      const dep = await visit(path.resolve(path.dirname(file), spec));
      if (list) imports.push(`const { ${names(list).map((n) => n.replace(/\s+as\s+/, ': ')).join(', ')} } = ${dep};`);
    }
    const exports = [
      ...[...source.matchAll(EXPORT)].map((m) => m[1]),
      ...[...source.matchAll(EXPORT_LIST)].flatMap((m) => names(m[1]).map((n) => n.split(/\s+as\s+/).reverse().join(': '))),
    ];
    const body = source.replace(IMPORT, '').replace(EXPORT_LIST, '').replace(/^export\s+/gm, '').trim();
    modules.push(`const ${id} = (() => {\n${[...imports, body].join('\n')}\nreturn {${exports.length ? ` ${exports.join(', ')} ` : ''}};\n})();`);
    return id;
  };
  await visit(path.join(publicDir, entry));
  await writeIfChanged(path.join(publicDir, target), `${modules.join('\n\n')}\n`);
};

const fresh = async (variant, stat) => {
  const v = await fs.stat(variant).catch(() => null);
  return v?.mtimeMs === stat.mtimeMs;
};

export const precompress = async (publicDir) => {
  const files = await walk(publicDir);
  const existing = new Set(files);
  const stale = files.filter((f) => /\.(br|gz)$/.test(f) && !existing.has(f.slice(0, -3)));
  const sources = files.filter((f) => COMPRESSIBLE.has(path.extname(f)));
  const variants = (file) => [`${file}.br`, `${file}.gz`];

  const compress = async (file) => {
    const stat = await fs.stat(file);
    if (stat.size < MIN_SIZE) return Promise.all(variants(file).map((v) => fs.rm(v, { force: true })));
    const upToDate = await Promise.all(variants(file).map((v) => fresh(v, stat)));
    if (upToDate.every(Boolean)) return null;
    const content = await fs.readFile(file);
    const encoded = await Promise.all([
      brotli(content, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: content.length } }),
      gzip(content, { level: 9 }),
    ]);
    return Promise.all(
      variants(file).map(async (target, i) => {
        await fs.writeFile(target, encoded[i]);
        await fs.utimes(target, stat.atime, stat.mtime);
      }),
    );
  };

  await Promise.all([...stale.map((f) => fs.rm(f, { force: true })), ...sources.map(compress)]);
};
