import { sprite } from '../engine/sprites.js';
import { mix } from './metals.js';

export const W = 480;
export const H = 700;
export const CELL = 100;
export const STEP = 108;
export const BX = 28;
export const BY = 164;

const WIDTH = 22;
const HEIGHT = 16;

const ingotRows = () => {
  const rows = [];
  for (let y = 0; y < HEIGHT; y++) {
    const top = y < 7;
    const x0 = top ? 4 - Math.floor((y + 1) / 2) : y >= 14 ? 1 : 0;
    const x1 = WIDTH - 1 - x0;
    let row = '';
    for (let x = 0; x < WIDTH; x++) {
      if (x < x0 || x > x1) row += '.';
      else if (x === x0 || x === x1 || y === 0 || y === HEIGHT - 1) row += 'o';
      else if (top) row += y === 1 || x === x0 + 1 ? 'h' : y > 4 && x > x1 - 3 ? 'm' : 'l';
      else if (y === 7) row += 'h';
      else if (x === x0 + 1) row += 'l';
      else if (x >= x1 - 1) row += 'd';
      else row += y < 12 ? 'm' : 'd';
    }
    rows.push(row);
  }
  return rows;
};

const ROWS = ingotRows();

export const ingot = (metal) => sprite(ROWS, metal.pal, 4);

export const HAMMER = sprite(
  [
    '.oooooooooo.',
    'ohhhhhlllllo',
    'ollllllllddo',
    'oddddddddddo',
    '.oooooooooo.',
    '.....owwo...',
    '.....owwo...',
    '.....owwo...',
    '.....owwo...',
    '.....owwo...',
    '.....oooo...',
  ],
  { o: '#24140d', h: '#eef2f8', l: '#aab6c4', d: '#657080', w: '#a06c3a' },
  3,
);

const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const surface = (dpr) => {
  const canvas = document.createElement('canvas');
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  return [canvas, g];
};

const arch = (g, x, y, w, h) => {
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x, y + 32);
  g.quadraticCurveTo(x, y, x + w / 2, y);
  g.quadraticCurveTo(x + w, y, x + w, y + 32);
  g.lineTo(x + w, y + h);
  g.closePath();
};

const walls = (g) => {
  const rand = rng(7);
  g.fillStyle = '#0d0705';
  g.fillRect(0, 0, W, H);
  for (let y = 0, row = 0; y < H; y += 34, row++) {
    let x = -(row % 2) * 30 - rand() * 20;
    while (x < W) {
      const w = 56 + rand() * 50;
      g.fillStyle = mix('#2a1c14', '#48362b', rand());
      g.fillRect(x + 1, y + 1, w - 2, 32);
      g.fillStyle = 'rgb(255 200 150 / 0.08)';
      g.fillRect(x + 1, y + 1, w - 2, 2);
      g.fillStyle = 'rgb(0 0 0 / 0.28)';
      g.fillRect(x + 1, y + 30, w - 2, 3);
      for (let i = 0; i < 6; i++) {
        g.fillStyle = rand() > 0.5 ? 'rgb(0 0 0 / 0.2)' : 'rgb(255 220 180 / 0.06)';
        g.fillRect(x + 3 + rand() * (w - 8), y + 3 + rand() * 26, 2, 2);
      }
      x += w;
    }
  }
};

const hearth = (g) => {
  const soot = g.createRadialGradient(240, 30, 10, 240, 30, 190);
  soot.addColorStop(0, 'rgb(0 0 0 / 0.65)');
  soot.addColorStop(1, 'rgb(0 0 0 / 0)');
  g.fillStyle = soot;
  g.fillRect(0, 0, W, 200);
  g.fillStyle = '#54402f';
  arch(g, 126, 2, 228, 152);
  g.fill();
  g.strokeStyle = '#7b6350';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#080302';
  arch(g, 140, 12, 200, 142);
  g.fill();
  const inner = g.createRadialGradient(240, 150, 5, 240, 150, 120);
  inner.addColorStop(0, 'rgb(120 40 8 / 0.9)');
  inner.addColorStop(1, 'rgb(20 6 2 / 0)');
  g.fillStyle = inner;
  arch(g, 140, 12, 200, 142);
  g.fill();
};

const anvil = (g) => {
  const points = [
    [8, 598], [472, 598], [472, 612], [440, 626], [384, 634], [364, 652], [376, 672], [424, 686], [434, 700],
    [46, 700], [56, 686], [104, 672], [116, 652], [96, 634], [40, 626], [8, 612],
  ];
  const steel = g.createLinearGradient(0, 598, 0, 700);
  steel.addColorStop(0, '#7a8590');
  steel.addColorStop(0.35, '#3f4851');
  steel.addColorStop(1, '#1d2228');
  g.fillStyle = steel;
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
  g.strokeStyle = '#0c0f12';
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = 'rgb(255 255 255 / 0.18)';
  g.fillRect(12, 601, 456, 3);
  g.fillStyle = 'rgb(255 255 255 / 0.06)';
  g.fillRect(124, 640, 6, 40);
  g.fillRect(350, 640, 4, 40);
};

const plate = (g) => {
  const x = BX - 14;
  const y = BY - 14;
  const size = 4 * STEP - 8 + 28;
  const iron = g.createLinearGradient(0, y, 0, y + size);
  iron.addColorStop(0, '#34302d');
  iron.addColorStop(1, '#171412');
  g.fillStyle = iron;
  g.beginPath();
  g.roundRect(x, y, size, size, 12);
  g.fill();
  g.strokeStyle = '#625850';
  g.lineWidth = 3;
  g.stroke();
  [[x + 9, y + 9], [x + size - 9, y + 9], [x + 9, y + size - 9], [x + size - 9, y + size - 9]].forEach(([cx, cy]) => {
    g.fillStyle = '#74695f';
    g.beginPath();
    g.arc(cx, cy, 4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgb(255 255 255 / 0.3)';
    g.fillRect(cx - 2, cy - 2, 2, 2);
  });
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const sx = BX + c * STEP;
      const sy = BY + r * STEP;
      g.fillStyle = '#0c0807';
      g.beginPath();
      g.roundRect(sx, sy, CELL, CELL, 10);
      g.fill();
      const shade = g.createLinearGradient(0, sy, 0, sy + 36);
      shade.addColorStop(0, 'rgb(0 0 0 / 0.65)');
      shade.addColorStop(1, 'rgb(0 0 0 / 0)');
      g.fillStyle = shade;
      g.fillRect(sx, sy, CELL, 36);
      g.strokeStyle = 'rgb(255 190 130 / 0.07)';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(sx + 1, sy + 1, CELL - 2, CELL - 2, 9);
      g.stroke();
    }
  }
};

const ledge = (g) => {
  const rand = rng(21);
  g.fillStyle = '#5b4636';
  g.fillRect(118, 148, 244, 18);
  g.fillStyle = 'rgb(255 220 180 / 0.18)';
  g.fillRect(118, 148, 244, 3);
  g.fillStyle = 'rgb(0 0 0 / 0.4)';
  g.fillRect(118, 162, 244, 4);
  [[190, 140, -0.07], [292, 139, 0.09]].forEach(([x, y, angle]) => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.fillStyle = '#3a2314';
    g.beginPath();
    g.roundRect(-52, -10, 104, 20, 8);
    g.fill();
    g.fillStyle = '#5a3b22';
    g.fillRect(-48, -8, 96, 4);
    g.fillStyle = '#ff7a1a';
    g.fillRect(-50, -2, 6, 6);
    g.restore();
  });
  for (let i = 0; i < 26; i++) {
    g.fillStyle = rand() > 0.5 ? '#ff7a1a' : '#c43a0a';
    g.fillRect(150 + rand() * 180, 142 + rand() * 7, 3, 3);
  }
};

export const buildScene = (dpr) => {
  const [back, b] = surface(dpr);
  walls(b);
  hearth(b);
  anvil(b);
  plate(b);
  const [front, f] = surface(dpr);
  ledge(f);
  const [vignette, v] = surface(dpr);
  const shade = v.createRadialGradient(W / 2, H * 0.52, 140, W / 2, H * 0.52, 520);
  shade.addColorStop(0, 'rgb(0 0 0 / 0)');
  shade.addColorStop(1, 'rgb(0 0 0 / 0.62)');
  v.fillStyle = shade;
  v.fillRect(0, 0, W, H);
  return { back, front, vignette };
};
