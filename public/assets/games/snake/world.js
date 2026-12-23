import { sprite } from '../engine/sprites.js';
import { CELL, COLS, ROWS, WIDTH, HEIGHT } from './config.js';

const GLYPHS = [
  ['..###..', '.#.#.#.', '#.###.#', '.#.#.#.', '..###..', '...#...', '..#.#..'],
  ['..###..', '.#...#.', '.#...#.', '..###..', '.#####.', '...#...', '...#...'],
  ['.......', '##.##.#', '..#..#.', '.......', '##.##.#', '..#..#.', '.......'],
  ['..###..', '.#...#.', '#..#..#', '#.###.#', '#..#..#', '.#...#.', '..###..'],
  ['#.....#', '.#...#.', '..#.#..', '...#...', '...#...', '..###..', '.#...#.'],
  ['...#...', '..###..', '...#...', '..###..', '...#...', '..###..', '...#...'],
  ['..##...', '.#.#...', '...#...', '...#...', '...#...', '..#.#..', '.#...#.'],
];

const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const FLOOR = ['#c9a063', '#c29a5c', '#cfa86b', '#bb9255'];

const floorTile = (g, x, y, rnd) => {
  g.fillStyle = FLOOR[Math.floor(rnd() * FLOOR.length)];
  g.fillRect(x, y, CELL, CELL);
  for (let i = 0; i < 14; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(90, 60, 25, 0.35)' : 'rgba(255, 235, 190, 0.3)';
    g.fillRect(x + Math.floor(rnd() * CELL), y + Math.floor(rnd() * CELL), 1 + Math.floor(rnd() * 2), 1);
  }
  g.fillStyle = 'rgba(255, 232, 180, 0.35)';
  g.fillRect(x, y, CELL, 1);
  g.fillRect(x, y, 1, CELL);
  g.fillStyle = 'rgba(70, 45, 18, 0.5)';
  g.fillRect(x, y + CELL - 1, CELL, 1);
  g.fillRect(x + CELL - 1, y, 1, CELL);
  if (rnd() < 0.22) {
    g.strokeStyle = 'rgba(70, 45, 18, 0.7)';
    g.lineWidth = 1;
    g.beginPath();
    let cx = x + rnd() * CELL;
    let cy = y + rnd() * CELL;
    g.moveTo(cx, cy);
    for (let i = 0; i < 4; i++) {
      cx += (rnd() - 0.5) * 12;
      cy += (rnd() - 0.2) * 9;
      g.lineTo(cx, cy);
    }
    g.stroke();
  }
  if (rnd() < 0.12) {
    g.fillStyle = 'rgba(235, 205, 150, 0.45)';
    g.beginPath();
    g.ellipse(x + 8 + rnd() * 16, y + 8 + rnd() * 16, 8, 3, 0, 0, Math.PI * 2);
    g.fill();
  }
};

const wallTile = (g, x, y, c, r, rnd) => {
  g.fillStyle = '#8c5e32';
  g.fillRect(x, y, CELL, CELL);
  g.fillStyle = '#9b6b3a';
  g.fillRect(x, y, CELL, 2);
  g.fillStyle = '#5a3a1c';
  [0, 16].forEach((by) => {
    g.fillRect(x, y + by + 15, CELL, 1);
    const off = (by ? 8 : 0) + ((c + r) % 2 ? 4 : 0);
    g.fillRect(x + off, y + by, 1, 16);
    g.fillRect(x + off + 16, y + by, 1, 16);
  });
  for (let i = 0; i < 10; i++) {
    g.fillStyle = 'rgba(40, 22, 8, 0.28)';
    g.fillRect(x + Math.floor(rnd() * CELL), y + Math.floor(rnd() * CELL), 2, 1);
  }
};

const carve = (g, x, y, index) => {
  const rows = GLYPHS[index % GLYPHS.length];
  const shadow = sprite(rows.map((row) => row.replace(/#/g, 's')), { s: '#2e1a08' }, 3);
  const gold = sprite(rows.map((row) => row.replace(/#/g, 'g')), { g: '#e0a850' }, 3);
  g.drawImage(shadow, x + 6, y + 6);
  g.drawImage(gold, x + 5, y + 5);
};

const torchSpots = () => [
  ...[3, 9, 15].map((c) => ({ c, r: ROWS + 1 })),
  ...[3, 9].flatMap((r) => [{ c: 0, r }, { c: COLS + 1, r }]),
];

export const buildWorld = (torchSprite) => {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const g = canvas.getContext('2d');
  const rnd = seeded(2641);
  const total = { c: COLS + 2, r: ROWS + 2 };
  let glyph = 0;

  for (let r = 0; r < total.r; r++) {
    for (let c = 0; c < total.c; c++) {
      const x = c * CELL;
      const y = r * CELL;
      const wall = r === 0 || c === 0 || r === total.r - 1 || c === total.c - 1;
      if (!wall) {
        floorTile(g, x, y, rnd);
        continue;
      }
      wallTile(g, x, y, c, r, rnd);
      const corner = (r === 0 || r === total.r - 1) && (c === 0 || c === total.c - 1);
      if (!corner && (c + r) % 2 === 0) carve(g, x, y, glyph++);
    }
  }

  const shade = (x, y, w, h, x2, y2) => {
    const grad = g.createLinearGradient(x, y, x2, y2);
    grad.addColorStop(0, 'rgba(20, 10, 2, 0.55)');
    grad.addColorStop(1, 'rgba(20, 10, 2, 0)');
    g.fillStyle = grad;
    g.fillRect(x, y, w, h);
  };
  shade(CELL, CELL, WIDTH - CELL * 2, 12, 0, CELL, 0, CELL + 12);
  shade(CELL, CELL, 12, HEIGHT - CELL * 2, CELL, 0, CELL + 12, 0);
  shade(CELL, HEIGHT - CELL - 12, WIDTH - CELL * 2, 12, 0, HEIGHT - CELL, 0, HEIGHT - CELL - 12);
  shade(WIDTH - CELL - 12, CELL, 12, HEIGHT - CELL * 2, WIDTH - CELL, 0, WIDTH - CELL - 12, 0);

  const torches = torchSpots().map(({ c, r }) => ({ x: c * CELL + CELL / 2, y: r * CELL + CELL / 2 + 4 }));
  torches.forEach(({ x, y }) => {
    g.fillStyle = 'rgba(0, 0, 0, 0.35)';
    g.fillRect(x - 7, y - 8, 14, 22);
    g.drawImage(torchSprite, x - torchSprite.width / 2, y - torchSprite.height / 2 + 2);
  });

  return { canvas, torches };
};

export const drawFlames = (ctx, torches, time) => {
  torches.forEach(({ x, y }, i) => {
    const f = 1 + Math.sin(time * 11 + i * 3) * 0.14 + Math.sin(time * 23 + i) * 0.08;
    const sway = Math.sin(time * 7 + i * 2) * 1.2;
    [
      ['#e2561b', 6, 11],
      ['#ff9d2e', 4.5, 8.5],
      ['#ffe08a', 2.8, 5.5],
      ['#fff7d6', 1.4, 2.8],
    ].forEach(([color, rx, ry]) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x + sway * (ry / 11), y - 12 - (ry * f) / 2, rx, ry * f, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  });
};
