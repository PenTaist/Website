import { W, SHIELD_Y } from './config.js';

const CELL = 3;
const COLS = 24;
const ROWS = 14;
const SHAPE = [
  '....################....',
  '..####################..',
  '.######################.',
  '########################',
  '########################',
  '########################',
  '########################',
  '########################',
  '########################',
  '########################',
  '########################',
  '#######..........#######',
  '######............######',
  '#####..............#####',
].map((row) => (row.length === COLS ? row : row.padEnd(COLS, '.')));

const COUNT = 4;
const hash = (c, r) => ((c * 73856093) ^ (r * 19349663)) & 7;

export const createShields = () => {
  const list = Array.from({ length: COUNT }, (_, i) => {
    const canvas = document.createElement('canvas');
    canvas.width = COLS * CELL;
    canvas.height = ROWS * CELL;
    return { x: Math.round((W / COUNT) * (i + 0.5) - (COLS * CELL) / 2), cells: new Uint8Array(COLS * ROWS), canvas, dirty: true };
  });

  const repaint = (shield) => {
    const g = shield.canvas.getContext('2d');
    g.clearRect(0, 0, shield.canvas.width, shield.canvas.height);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!shield.cells[r * COLS + c]) continue;
        const edge = r === 0 || !shield.cells[(r - 1) * COLS + c];
        const light = 62 + hash(c, r) * 2 + (edge ? 16 : 0) - r;
        g.fillStyle = `hsl(${28 + r * 1.2} 95% ${light}%)`;
        g.fillRect(c * CELL, r * CELL, CELL, CELL);
      }
    }
    shield.dirty = false;
  };

  const cellAt = (shield, x, y) => {
    const c = Math.floor((x - shield.x) / CELL);
    const r = Math.floor((y - SHIELD_Y) / CELL);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return -1;
    return shield.cells[r * COLS + c] ? r * COLS + c : -1;
  };

  const erodeCircle = (x, y, radius) => {
    let removed = 0;
    list.forEach((shield) => {
      const cx = (x - shield.x) / CELL;
      const cy = (y - SHIELD_Y) / CELL;
      for (let r = Math.max(0, Math.floor(cy - radius - 1)); r <= Math.min(ROWS - 1, Math.ceil(cy + radius + 1)); r++) {
        for (let c = Math.max(0, Math.floor(cx - radius - 1)); c <= Math.min(COLS - 1, Math.ceil(cx + radius + 1)); c++) {
          const dist = Math.hypot(c + 0.5 - cx, r + 0.5 - cy);
          if (shield.cells[r * COLS + c] && dist <= radius + (Math.random() - 0.5) * 1.2) {
            shield.cells[r * COLS + c] = 0;
            shield.dirty = true;
            removed += 1;
          }
        }
      }
    });
    return removed;
  };

  return {
    reset() {
      list.forEach((shield) => {
        SHAPE.forEach((row, r) => [...row].forEach((ch, c) => (shield.cells[r * COLS + c] = ch === '#' ? 1 : 0)));
        shield.dirty = true;
      });
    },
    hitSegment(x, y0, y1) {
      const dir = y1 >= y0 ? 1 : -1;
      for (let y = y0; dir > 0 ? y <= y1 : y >= y1; y += 2 * dir) {
        if (list.some((shield) => cellAt(shield, x, y) >= 0)) {
          erodeCircle(x, y, 2.2);
          return { x, y };
        }
      }
      return null;
    },
    erodeRect(x, y, w, h) {
      return erodeCircle(x + w / 2, y + h / 2, Math.max(w, h) / (2 * CELL) + 0.5);
    },
    draw(ctx) {
      list.forEach((shield) => {
        if (shield.dirty) repaint(shield);
        ctx.drawImage(shield.canvas, shield.x, SHIELD_Y);
      });
    },
  };
};
