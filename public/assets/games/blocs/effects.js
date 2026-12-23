import { BX, BY, CELL, COLS, HIDDEN, FONT_DISPLAY, CALM } from './config.js';
import { rgba } from './cells.js';
import { createParticles, createFloaters, ease } from '../engine/fx.js';

export const createEffects = () => {
  const particles = createParticles(500);
  const floaters = createFloaters();
  let banners = [];
  let trails = [];
  let lockFlashes = [];
  let waves = [];

  const cellX = (x) => BX + x * CELL;
  const cellY = (y) => BY + (y - HIDDEN) * CELL;

  return {
    particles,
    floaters,
    clear() {
      particles.clear();
      floaters.clear();
      banners = [];
      trails = [];
      lockFlashes = [];
      waves = [];
    },
    banner(text, color, { sub = '', size = 40, duration = 1.3 } = {}) {
      banners.push({ text, sub, color, size, time: 0, duration });
    },
    lock(cells, color) {
      lockFlashes.push({ cells, color, life: 0.25 });
    },
    trail(cells, distance, color) {
      if (distance < 2) return;
      trails.push({ cells, distance, color, life: 0.22 });
      cells.forEach(([x, y]) =>
        particles.emit({ x: cellX(x) + CELL / 2, y: cellY(y) + CELL, count: CALM ? 1 : 3, speed: [20, 90], angle: [-Math.PI, 0], life: [0.2, 0.5], size: [1.5, 3], color, gravity: 220 }),
      );
    },
    burst(rows, colorOf) {
      rows.forEach((row) => {
        waves.push({ y: cellY(row), life: 0.5, max: 0.5 });
        for (let x = 0; x < COLS; x++) {
          particles.emit({
            x: cellX(x) + CELL / 2,
            y: cellY(row) + CELL / 2,
            count: CALM ? 1 : 4,
            speed: [60, rows.length >= 4 ? 340 : 230],
            life: [0.45, 1],
            size: [2, 5],
            color: [colorOf(row, x), '#ffffff'],
            gravity: 420,
            drag: 0.6,
          });
        }
      });
    },
    sparkle(x, y, color, count = 20) {
      particles.emit({ x, y, count, speed: [40, 200], life: [0.5, 1.1], size: [2, 4], color: [color, '#fff'], gravity: 120, drag: 1 });
    },
    update(dt) {
      particles.update(dt);
      floaters.update(dt);
      banners.forEach((b) => (b.time += dt));
      banners = banners.filter((b) => b.time < b.duration);
      trails.forEach((t) => (t.life -= dt));
      trails = trails.filter((t) => t.life > 0);
      lockFlashes.forEach((l) => (l.life -= dt));
      lockFlashes = lockFlashes.filter((l) => l.life > 0);
      waves.forEach((w) => (w.life -= dt));
      waves = waves.filter((w) => w.life > 0);
    },
    drawUnder(ctx) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      trails.forEach((t) => {
        const k = t.life / 0.22;
        t.cells.forEach(([x, y]) => {
          const top = cellY(y - t.distance);
          const grad = ctx.createLinearGradient(0, top, 0, cellY(y) + CELL);
          grad.addColorStop(0, rgba(t.color, 0));
          grad.addColorStop(1, rgba(t.color, 0.45 * k));
          ctx.fillStyle = grad;
          ctx.fillRect(cellX(x) + 3, top, CELL - 6, cellY(y) + CELL - top);
        });
      });
      lockFlashes.forEach((l) => {
        ctx.fillStyle = `rgba(255, 255, 255, ${(l.life / 0.25) * 0.7})`;
        l.cells.forEach(([x, y]) => ctx.fillRect(cellX(x) + 2, cellY(y) + 2, CELL - 4, CELL - 4));
      });
      waves.forEach((w) => {
        const p = 1 - w.life / w.max;
        const x = -80 + p * (COLS * CELL + 160);
        const grad = ctx.createLinearGradient(BX + x - 70, 0, BX + x + 70, 0);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        grad.addColorStop(0.5, `rgba(255, 255, 255, ${0.85 * (1 - p * 0.5)})`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(BX, w.y, COLS * CELL, CELL);
      });
      ctx.restore();
    },
    drawOver(ctx) {
      particles.draw(ctx);
      floaters.draw(ctx);
      banners.forEach((b) => {
        const p = b.time / b.duration;
        const intro = ease.outBack(Math.min(1, b.time / 0.28));
        const alpha = p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1;
        ctx.save();
        ctx.translate(BX + (COLS * CELL) / 2, BY + 230 - p * 24);
        ctx.scale(0.5 + intro * 0.5, 0.5 + intro * 0.5);
        ctx.globalAlpha = alpha;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `400 ${Math.round(b.size * 0.62)}px ${FONT_DISPLAY}`;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 22;
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(8, 4, 24, 0.85)';
        ctx.strokeText(b.text, 0, 0);
        ctx.fillStyle = '#fff';
        ctx.fillText(b.text, 0, 0);
        ctx.shadowBlur = 0;
        if (b.sub) {
          ctx.font = `400 11px ${FONT_DISPLAY}`;
          ctx.fillStyle = b.color;
          ctx.fillText(b.sub, 0, b.size * 0.75);
        }
        ctx.restore();
      });
    },
  };
};
