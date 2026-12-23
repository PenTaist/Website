import { sprite } from '../engine/sprites.js';
import { BRICK_W, BRICK_H, FONT } from './config.js';
import { mix, lighten, darken, rgba } from './colors.js';

export const BRICK_COLORS = {
  r: '#ff3d7f',
  o: '#ff8a2b',
  y: '#ffd23f',
  g: '#3ddc97',
  c: '#35d6ff',
  p: '#a45cff',
  n: '#b9733a',
  2: '#8fb0d6',
  3: '#e6b94a',
  '#': '#6c6580',
  '*': '#ff4630',
};

export const CAPSULES = {
  multi: { color: '#35d6ff', letter: 'M', name: 'MULTI-BALLE' },
  wide: { color: '#3ddc97', letter: 'W', name: 'RAQUETTE LARGE' },
  laser: { color: '#ff3d7f', letter: 'L', name: 'LASER' },
  slow: { color: '#6a8cff', letter: 'S', name: 'BALLE LENTE' },
  fire: { color: '#ff8a2b', letter: 'F', name: 'BALLE DE FEU' },
  life: { color: '#ff7ad9', letter: '♥', name: '+1 VIE' },
  short: { color: '#7a1f2e', letter: '!', name: 'RAQUETTE COURTE' },
};

const SCALE = 2;
const GW = BRICK_W / SCALE;
const GH = BRICK_H / SCALE;
const cache = new Map();

const brickRows = () =>
  Array.from({ length: GH }, (_, y) =>
    Array.from({ length: GW }, (_, x) => {
      if (y === 0 || y === GH - 1 || x === 0 || x === GW - 1) return 'o';
      if (y === 1 || x === 1) return 'h';
      if (y === GH - 2 || x === GW - 2) return 's';
      if (y === 2 && x > 2 && x < 8) return 'w';
      if (y === 3 && x === 2) return 'w';
      return 'b';
    }).join(''),
  );

const palette = (base) => ({ o: darken(base, 0.55), h: lighten(base, 0.45), b: base, s: darken(base, 0.28), w: '#ffffff' });

const crack = (canvas, level) => {
  const g = canvas.getContext('2d');
  const lines = [
    [[34, 4], [30, 10], [34, 14], [28, 20], [32, 26]],
    [[10, 36], [14, 30], [10, 24], [16, 18], [12, 8]],
    [[56, 2], [52, 12], [58, 18], [50, 30], [54, 38]],
  ].slice(0, level);
  g.lineWidth = 2;
  g.lineCap = 'butt';
  lines.forEach((points) => {
    g.strokeStyle = 'rgba(10, 4, 20, 0.85)';
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x * 0.6 + 4, y * 0.5) : g.moveTo(x * 0.6 + 4, y * 0.5)));
    g.stroke();
    g.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    g.lineWidth = 1;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x * 0.6 + 5, y * 0.5 + 1) : g.moveTo(x * 0.6 + 5, y * 0.5 + 1)));
    g.stroke();
    g.lineWidth = 2;
  });
};

const decorate = (canvas, type) => {
  const g = canvas.getContext('2d');
  if (type === '#') {
    g.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let x = -BRICK_H; x < BRICK_W; x += 10) {
      g.beginPath();
      g.moveTo(x, BRICK_H);
      g.lineTo(x + 5, BRICK_H);
      g.lineTo(x + 5 + BRICK_H, 0);
      g.lineTo(x + BRICK_H, 0);
      g.fill();
    }
    g.fillStyle = '#c9c2d8';
    [6, BRICK_W - 8].forEach((x) => g.fillRect(x, 8, 2, 2));
  }
  if (type === '*') {
    g.fillStyle = '#ffe15a';
    const cx = BRICK_W / 2;
    const cy = BRICK_H / 2;
    g.fillRect(cx - 1, cy - 6, 2, 12);
    g.fillRect(cx - 6, cy - 1, 12, 2);
    g.fillStyle = '#fff6c2';
    g.fillRect(cx - 3, cy - 3, 6, 6);
    g.fillStyle = '#ff4630';
    g.fillRect(cx - 1, cy - 1, 2, 2);
  }
};

export const brickImage = (type, hp = 1, maxHp = 1) => {
  const key = `${type}${hp}${maxHp}`;
  if (cache.has(key)) return cache.get(key);
  const base = type === '3' && hp < 3 ? mix(BRICK_COLORS[3], BRICK_COLORS[2], 0.35 * (3 - hp)) : BRICK_COLORS[type];
  const canvas = document.createElement('canvas');
  canvas.width = BRICK_W;
  canvas.height = BRICK_H;
  canvas.getContext('2d').drawImage(sprite(brickRows(), palette(base), SCALE), 0, 0);
  decorate(canvas, type);
  if (maxHp > hp) crack(canvas, maxHp - hp);
  cache.set(key, canvas);
  return canvas;
};

export const capsuleImage = (kind) => {
  const key = `cap-${kind}`;
  if (cache.has(key)) return cache.get(key);
  const { color, letter } = CAPSULES[kind];
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 28;
  const g = canvas.getContext('2d');
  g.translate(6, 6);
  g.save();
  g.shadowColor = color;
  g.shadowBlur = 8;
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(0, 0, 36, 16, 8);
  g.fill();
  g.restore();
  const body = g.createLinearGradient(0, 0, 0, 16);
  body.addColorStop(0, lighten(color, 0.55));
  body.addColorStop(0.5, color);
  body.addColorStop(1, darken(color, 0.4));
  g.fillStyle = body;
  g.beginPath();
  g.roundRect(0, 0, 36, 16, 8);
  g.fill();
  g.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = '#fff';
  g.font = `400 12px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(letter, 18, 9);
  cache.set(key, canvas);
  return canvas;
};

const PADDLE_PALETTE = { o: '#2b0b3f', h: '#ffb3e6', b: '#ff4fa8', s: '#a01a72', c: '#35d6ff' };
const CAP_LEFT = ['..oooo', '.ohhhh', 'ohhbbb', 'ohbbbb', 'osbbbb', '.osssb', '..oooo'];
const MID = ['o', 'h', 'h', 'b', 's', 's', 'o'];
const CANNON = ['.oo.', 'ohho', 'ohho', 'obbo', 'obbo'];

export const paddleParts = () => ({
  left: sprite(CAP_LEFT, PADDLE_PALETTE, 2),
  right: sprite(CAP_LEFT.map((row) => [...row].reverse().join('')), PADDLE_PALETTE, 2),
  mid: sprite(MID, PADDLE_PALETTE, 2),
  cannon: sprite(CANNON, PADDLE_PALETTE, 2),
});

export const heartImage = (on = true) =>
  sprite(['.rr.rr.', 'rwrrrrr', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], { r: on ? '#ff4f8f' : '#3a2146', w: on ? '#ffd0e4' : '#3a2146' }, 2);

export const ballImage = () => {
  if (cache.has('ball')) return cache.get('ball');
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const g = canvas.getContext('2d');
  const glow = g.createRadialGradient(16, 16, 2, 16, 16, 15);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  glow.addColorStop(0.3, 'rgba(255, 225, 120, 0.75)');
  glow.addColorStop(1, 'rgba(255, 90, 160, 0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 32, 32);
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(16, 16, 5.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = rgba('#ffd23f', 0.6);
  g.beginPath();
  g.arc(17, 17.5, 3.5, 0, Math.PI * 2);
  g.fill();
  cache.set('ball', canvas);
  return canvas;
};
