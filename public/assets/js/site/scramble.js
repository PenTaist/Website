import { onVisible } from './env.js';

const GLYPHS = '!<>-_\\/[]{}—=+*^?#01ABCDEFX§$%&';

export const scramble = (el, { duration = 700 } = {}) => {
  const final = el.dataset.final ?? el.textContent;
  el.dataset.final = final;
  if (el.dataset.busy) return;
  el.dataset.busy = '1';
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const revealed = Math.floor(t * final.length);
    el.textContent = [...final]
      .map((ch, i) => (i < revealed || ch === ' ' ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
      .join('');
    if (t < 1) requestAnimationFrame(step);
    else {
      el.textContent = final;
      delete el.dataset.busy;
    }
  };
  requestAnimationFrame(step);
};

export const initScramble = () => {
  const heads = document.querySelectorAll('[data-scramble]');
  heads.forEach((el) => el.setAttribute('aria-label', el.textContent));
  onVisible(heads, (el) => scramble(el, { duration: 900 }), { threshold: 0.6 });

  document.querySelectorAll('[data-scramble-hover]').forEach((el) => {
    const trigger = el.closest('a, button') ?? el;
    trigger.addEventListener('pointerenter', () => scramble(el, { duration: 400 }));
  });
};
