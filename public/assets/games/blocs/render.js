import { W, H, BX, BY, CELL, COLS, ROWS, HIDDEN, FONT, CALM } from './config.js';
import { drawCell, rgba, typeByIndex } from './cells.js';
import { SHAPES, COLORS } from './pieces.js';
import { THEMES } from './city.js';
import { rand } from '../engine/fx.js';

const BW = COLS * CELL;
const BH = (ROWS - HIDDEN) * CELL;
const MINI = 16;

const label = (ctx, text, x, y, color, align = 'left') => {
  ctx.font = `700 11px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
};

const panel = (ctx, x, y, w, h, color) => {
  ctx.fillStyle = 'rgba(8, 4, 24, 0.66)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = rgba(color, 0.45);
  ctx.lineWidth = 1.2;
  ctx.stroke();
};

const miniPiece = (ctx, type, cx, cy, size = MINI, alpha = 1) => {
  const cells = SHAPES[type][0];
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX + 1;
  const h = Math.max(...ys) - minY + 1;
  cells.forEach(([x, y]) => drawCell(ctx, type, cx + (x - minX - w / 2) * size, cy + (y - minY - h / 2) * size, size, { alpha }));
};

export const drawBoard = (ctx, logic, fx, { theme, time, dim }) => {
  const s = logic.state;
  const color = THEMES[theme].glow;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.fillStyle = 'rgba(6, 3, 20, 0.74)';
  ctx.beginPath();
  ctx.roundRect(BX - 6, BY - 6, BW + 12, BH + 12, 10);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = rgba(color, 0.85);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < COLS; x++) {
    ctx.moveTo(BX + x * CELL + 0.5, BY);
    ctx.lineTo(BX + x * CELL + 0.5, BY + BH);
  }
  for (let y = 1; y < ROWS - HIDDEN; y++) {
    ctx.moveTo(BX, BY + y * CELL + 0.5);
    ctx.lineTo(BX + BW, BY + y * CELL + 0.5);
  }
  ctx.stroke();

  fx.drawUnder(ctx);

  ctx.save();
  ctx.beginPath();
  ctx.rect(BX - 4, BY - 4, BW + 8, BH + 8);
  ctx.clip();
  const clearing = s.clearing;
  for (let y = HIDDEN; y < ROWS; y++) {
    const row = s.grid[y];
    const rowShift = (s.rowOffset[y] || 0) * CELL;
    const isClearing = clearing?.rows.includes(y);
    const p = clearing ? clearing.time / clearing.duration : 0;
    for (let x = 0; x < COLS; x++) {
      if (!row[x]) continue;
      const type = typeByIndex(row[x]);
      const px = BX + x * CELL;
      const py = BY + (y - HIDDEN) * CELL - rowShift;
      if (isClearing) {
        const scale = Math.max(0, 1 - Math.max(0, p - 0.35) / 0.65);
        drawCell(ctx, type, px, py, CELL, { alpha: scale, scale: 0.6 + scale * 0.4 });
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.max(0, 1 - p * 2.2)})`;
        ctx.fillRect(px, py, CELL, CELL);
      } else {
        drawCell(ctx, type, px, py, CELL, { alpha: dim ? 0.45 : 1 });
      }
    }
  }
  if (s.piece && !clearing) {
    const gy = logic.ghostY();
    SHAPES[s.piece.type][s.piece.rot].forEach(([cx, cy]) => {
      const y = gy + cy;
      if (y >= HIDDEN) drawCell(ctx, s.piece.type, BX + (s.piece.x + cx) * CELL, BY + (y - HIDDEN) * CELL, CELL, { ghost: true });
    });
    const warn = s.grounded ? 0.75 + 0.25 * Math.sin(time * 30) : 1;
    SHAPES[s.piece.type][s.piece.rot].forEach(([cx, cy]) => {
      const y = s.piece.y + cy;
      if (y >= HIDDEN) drawCell(ctx, s.piece.type, BX + (s.piece.x + cx) * CELL, BY + (y - HIDDEN) * CELL, CELL, { alpha: warn });
    });
  }
  ctx.restore();
};

export const drawHud = (ctx, logic, { theme }) => {
  const s = logic.state;
  const color = THEMES[theme].glow;
  const text = '#f2e9ff';

  panel(ctx, 8, 40, 84, 84, color);
  label(ctx, 'RÉSERVE', 50, 56, rgba(color, 0.95), 'center');
  if (s.hold) miniPiece(ctx, s.hold, 50, 92, MINI, s.canHold ? 1 : 0.35);

  panel(ctx, 8, 138, 84, 118, color);
  label(ctx, 'NIVEAU', 50, 156, rgba(color, 0.95), 'center');
  ctx.font = `800 24px ${FONT}`;
  ctx.fillStyle = text;
  ctx.fillText(String(s.level), 50, 182);
  label(ctx, 'LIGNES', 50, 208, rgba(color, 0.95), 'center');
  ctx.font = `800 24px ${FONT}`;
  ctx.fillStyle = text;
  ctx.fillText(String(s.lines), 50, 234);

  panel(ctx, 388, 40, 84, 216, color);
  label(ctx, 'SUIVANTES', 430, 56, rgba(color, 0.95), 'center');
  s.queue.slice(0, 3).forEach((type, i) => miniPiece(ctx, type, 430, 94 + i * 56, MINI));

  if (s.combo > 0) {
    panel(ctx, 388, 270, 84, 44, color);
    label(ctx, 'COMBO', 430, 287, rgba(color, 0.95), 'center');
    ctx.font = `800 18px ${FONT}`;
    ctx.fillStyle = text;
    ctx.textAlign = 'center';
    ctx.fillText(`×${s.combo}`, 430, 307);
  }
  if (s.backToBack) label(ctx, 'SÉRIE ★', 430, 332, '#ffd23f', 'center');
};

export const createTitlePieces = () => {
  const types = Object.keys(COLORS);
  const make = (initial) => ({
    type: types[Math.floor(Math.random() * types.length)],
    x: rand(30, W - 30),
    y: initial ? rand(-60, H) : rand(-180, -60),
    speed: rand(18, 44),
    angle: rand(0, Math.PI * 2),
    spin: rand(-0.5, 0.5),
    scale: rand(0.8, 1.5),
    alpha: rand(0.55, 0.95),
  });
  const list = Array.from({ length: CALM ? 6 : 10 }, () => make(true));
  return {
    update(dt) {
      list.forEach((p, i) => {
        p.y += p.speed * dt;
        p.angle += p.spin * dt;
        if (p.y > H + 80) list[i] = make(false);
      });
    },
    draw(ctx) {
      list.forEach((p) => {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.globalAlpha = p.alpha;
        const cells = SHAPES[p.type][0];
        const cx = cells.reduce((a, [x]) => a + x, 0) / 4 + 0.5;
        const cy = cells.reduce((a, [, y]) => a + y, 0) / 4 + 0.5;
        const size = CELL * p.scale;
        cells.forEach(([x, y]) => {
          ctx.save();
          ctx.translate((x + 0.5 - cx) * size, (y + 0.5 - cy) * size);
          ctx.scale(p.scale, p.scale);
          drawCell(ctx, p.type, -CELL / 2, -CELL / 2, CELL);
          ctx.restore();
        });
        ctx.restore();
      });
    },
  };
};
