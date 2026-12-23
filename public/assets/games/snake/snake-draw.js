import { drawSprite } from '../engine/sprites.js';
import { sprites } from './sprites.js';

const wavePoints = (points, time) =>
  points.map((p, i) => {
    const n = points.length;
    const a = points[Math.min(i + 1, n - 1)];
    const b = points[Math.max(i - 1, 0)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const amp = Math.min(1, i / 2) * 2.6 * (i > n - 4 ? 0.6 : 1);
    const w = Math.sin(time * 7 - i * 0.9) * amp;
    return { x: p.x - (dy / len) * w, y: p.y + (dx / len) * w };
  });

const drawTongue = (ctx, time) => {
  const pulse = Math.max(0, Math.sin(time * 6));
  const length = 5 + pulse * pulse * 9;
  ctx.strokeStyle = '#e0323c';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(12 + length, 0);
  ctx.moveTo(12 + length, 0);
  ctx.lineTo(16 + length, -3);
  ctx.moveTo(12 + length, 0);
  ctx.lineTo(16 + length, 3);
  ctx.stroke();
};

export const drawSnake = (ctx, points, { time, angle, alpha = 1 }) => {
  const pos = wavePoints(points, time);
  const n = pos.length;
  const taper = Math.min(n - 1, 6);

  for (let i = n - 1; i >= 1; i--) {
    const fromTail = n - 1 - i;
    const scale = fromTail < taper ? 0.5 + (0.5 * fromTail) / taper : 1;
    const img = sprites.body[i % 2];
    drawSprite(ctx, img, pos[i].x, pos[i].y, { scale, alpha });
    const mid = { x: (pos[i].x + pos[i - 1].x) / 2, y: (pos[i].y + pos[i - 1].y) / 2 };
    drawSprite(ctx, sprites.body[(i + 1) % 2], mid.x, mid.y, { scale: scale * 0.94, alpha });
  }

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(pos[0].x, pos[0].y);
  ctx.rotate(angle);
  drawTongue(ctx, time);
  ctx.restore();
  drawSprite(ctx, sprites.head, pos[0].x, pos[0].y, { rotation: angle, alpha });
};
