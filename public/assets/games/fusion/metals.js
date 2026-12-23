const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

export const mix = (a, b, t) => {
  const [A, B] = [parse(a), parse(b)];
  return toHex(A.map((v, i) => v + (B[i] - v) * t));
};

const hsl = (h, s, l) => {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return toHex([f(0) * 255, f(8) * 255, f(4) * 255]);
};

const BASE = [
  ['Silex', '#8d8678'],
  ['Cuivre', '#d2693c'],
  ['Bronze', '#a07b38'],
  ['Fer', '#66768a'],
  ['Acier', '#9fb8d2'],
  ['Argent', '#e4e8ee'],
  ['Or', '#f4c02a'],
  ['Platine', '#b8e4dc'],
  ['Mithril', '#47d1ee'],
  ['Adamantite', '#a85cff'],
  ['Cœur d’étoile', '#ff6f8e'],
];
const BEYOND = ['Étoile filante', 'Nova', 'Comète', 'Aurore', 'Nébuleuse', 'Quasar', 'Infini'];

const cache = new Map();

export const tierOf = (value) => Math.round(Math.log2(value)) - 1;

export const metalFor = (value) => {
  if (cache.has(value)) return cache.get(value);
  const tier = tierOf(value);
  const beyond = tier >= BASE.length;
  const [name, color] = beyond ? [BEYOND[(tier - BASE.length) % BEYOND.length], hsl((tier * 47) % 360, 0.85, 0.62)] : BASE[tier];
  const luminance = parse(color).reduce((sum, v, i) => sum + v * [0.3, 0.59, 0.11][i], 0);
  const metal = {
    value,
    tier,
    name,
    color,
    glow: tier >= 6,
    dark: luminance > 150,
    pal: {
      o: mix(color, '#000000', 0.68),
      d: mix(color, '#000000', 0.36),
      m: color,
      l: mix(color, '#ffffff', 0.26),
      h: mix(color, '#ffffff', 0.62),
    },
  };
  cache.set(value, metal);
  return metal;
};
