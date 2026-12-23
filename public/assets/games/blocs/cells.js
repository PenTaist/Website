import { COLORS, TYPES } from './pieces.js';

const PAD = 10;
const cache = new Map();

export const rgba = (hex, alpha) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

const roundRect = (g, x, y, w, h, r) => {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
};

const glassCell = (g, color, size, ghost) => {
  const x = PAD + 1;
  const s = size - 2;
  if (ghost) {
    roundRect(g, x + 1, x + 1, s - 2, s - 2, 4);
    g.fillStyle = rgba(color, 0.08);
    g.fill();
    g.strokeStyle = rgba(color, 0.55);
    g.lineWidth = 1.5;
    g.stroke();
    return;
  }
  g.save();
  g.shadowColor = color;
  g.shadowBlur = 9;
  roundRect(g, x, x, s, s, 5);
  g.fillStyle = rgba(color, 0.55);
  g.fill();
  g.restore();
  const body = g.createLinearGradient(x, x, x + s, x + s);
  body.addColorStop(0, rgba('#ffffff', 0.55));
  body.addColorStop(0.35, rgba(color, 0.85));
  body.addColorStop(1, rgba(color, 0.45));
  roundRect(g, x, x, s, s, 5);
  g.fillStyle = body;
  g.fill();
  g.strokeStyle = rgba('#ffffff', 0.7);
  g.lineWidth = 1.2;
  roundRect(g, x + 0.6, x + 0.6, s - 1.2, s - 1.2, 4.5);
  g.stroke();
  g.save();
  roundRect(g, x, x, s, s, 5);
  g.clip();
  g.fillStyle = 'rgba(255, 255, 255, 0.22)';
  g.beginPath();
  g.moveTo(x, x);
  g.lineTo(x + s * 0.75, x);
  g.lineTo(x, x + s * 0.75);
  g.fill();
  g.fillStyle = 'rgba(0, 0, 0, 0.18)';
  g.fillRect(x, x + s * 0.72, s, s * 0.3);
  g.restore();
  g.fillStyle = 'rgba(255, 255, 255, 0.9)';
  g.fillRect(x + 4, x + 3, s * 0.3, 2);
  g.fillRect(x + 3, x + 4, 2, s * 0.2);
};

export const cellSprite = (type, size, ghost = false) => {
  const key = `${type}${size}${ghost}`;
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = size + PAD * 2;
  canvas.height = size + PAD * 2;
  glassCell(canvas.getContext('2d'), COLORS[type], size, ghost);
  cache.set(key, canvas);
  return canvas;
};

export const drawCell = (ctx, type, x, y, size, { ghost = false, alpha = 1, scale = 1 } = {}) => {
  const img = cellSprite(type, size, ghost);
  const s = img.width * scale;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * alpha;
  ctx.drawImage(img, x - ((PAD * 2 + size) * scale - size) / 2, y - ((PAD * 2 + size) * scale - size) / 2, s, s);
  ctx.globalAlpha = prev;
};

export const typeByIndex = (index) => TYPES[index - 1];
