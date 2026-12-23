import { mouse, onFrame } from './env.js';

const CHARS = ' .:-=+*#%@';
const CELL = 16;

export const initAsciiField = (reducedMotion) => {
  const canvas = document.querySelector('[data-ascii]');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let cols = 0;
  let rows = 0;
  let colors = {};
  let visible = true;
  let ripples = [];

  const readColors = () => {
    const css = getComputedStyle(document.documentElement);
    colors = { ink: css.getPropertyValue('--line-strong').trim(), hot: css.getPropertyValue('--hot').trim() };
  };

  const resize = () => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const { width, height } = canvas.getBoundingClientRect();
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    cols = Math.ceil(width / CELL);
    rows = Math.ceil(height / CELL);
    ctx.font = `${CELL - 4}px ui-monospace, Menlo, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  };

  let skip = false;
  const draw = (now) => {
    skip = !skip;
    if (!visible || skip) return;
    const t = now / 1000;
    const rect = canvas.getBoundingClientRect();
    const mx = mouse.x - rect.left;
    const my = mouse.y - rect.top;
    ctx.clearRect(0, 0, rect.width, rect.height);
    ripples = ripples.filter((r) => t - r.t < 1.6);

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const px = x * CELL + CELL / 2;
        const py = y * CELL + CELL / 2;
        let v = Math.sin(x * 0.18 + t * 0.6) * Math.cos(y * 0.22 - t * 0.4) * 0.5 + 0.5;
        v *= 0.35;
        let hot = false;
        if (mouse.active) {
          const d = Math.hypot(px - mx, py - my);
          if (d < 180) {
            v += (1 - d / 180) * 0.9;
            hot = d < 70;
          }
        }
        for (const r of ripples) {
          const d = Math.hypot(px - r.x, py - r.y);
          const wave = (t - r.t) * 420;
          if (Math.abs(d - wave) < 24) {
            v += 0.8 * (1 - (t - r.t) / 1.6);
            hot = true;
          }
        }
        const idx = Math.min(CHARS.length - 1, Math.floor(v * (CHARS.length - 1)));
        if (!idx) continue;
        ctx.fillStyle = hot ? colors.hot : colors.ink;
        ctx.fillText(CHARS[idx], px, py);
      }
    }
  };

  readColors();
  resize();
  addEventListener('resize', resize);
  document.addEventListener('themechange', readColors);
  canvas.closest('section').addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    ripples.push({ x: e.clientX - rect.left, y: e.clientY - rect.top, t: performance.now() / 1000 });
  });
  new IntersectionObserver(([entry]) => (visible = entry.isIntersecting)).observe(canvas);

  if (reducedMotion) draw(0);
  else onFrame(draw);
};
