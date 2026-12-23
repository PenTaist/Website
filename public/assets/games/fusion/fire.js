import { createParticles, rand } from '../engine/fx.js';

const COLS = 66;
const ROWS = 46;
const LAYERS = [
  ['#9c1d07', 1],
  ['#e0480e', 0.78],
  ['#ff8a1c', 0.56],
  ['#ffd04a', 0.34],
  ['#fff3b8', 0.15],
];

export const createFire = () => {
  const buffer = document.createElement('canvas');
  buffer.width = COLS;
  buffer.height = ROWS;
  const g = buffer.getContext('2d');
  const embers = createParticles(120);
  let carry = 0;

  return {
    embers,
    update(dt, intensity) {
      carry += dt * (4 + intensity * 16);
      while (carry >= 1) {
        carry -= 1;
        embers.emit({
          x: rand(165, 315),
          y: 138,
          count: 1,
          speed: [20, 60],
          angle: [-Math.PI * 0.7, -Math.PI * 0.3],
          life: [1.4, 3],
          size: [2, 3],
          color: ['#ffb347', '#ff7a1a', '#ffd98a'],
          gravity: -6,
          drag: 0.15,
        });
      }
      embers.update(dt);
    },
    draw(ctx, time, intensity, calm) {
      g.clearRect(0, 0, COLS, ROWS);
      const speed = calm ? 0.4 : 1;
      for (let x = 0; x < COLS; x++) {
        const centre = 1 - Math.abs(x - COLS / 2) / (COLS / 2);
        const wobble = 0.72 + 0.28 * Math.sin(time * 8 * speed + x * 0.9) + 0.14 * Math.sin(time * 14 * speed + x * 2.3);
        const height = (5 + 36 * intensity * centre ** 0.8) * wobble;
        LAYERS.forEach(([color, share]) => {
          const h = Math.round(height * share);
          if (h < 1) return;
          g.fillStyle = color;
          g.fillRect(x, ROWS - h, 1, h);
        });
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(buffer, 141, 12, COLS * 3, ROWS * 3);
    },
    drawEmbers(ctx) {
      embers.draw(ctx);
    },
  };
};
