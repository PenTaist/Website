import { mouse, lerp, onFrame } from './env.js';

const LABELS = { go: 'voir', play: 'jouer', open: 'ouvrir', join: 'rejoindre', github: 'github', hello: 'salut', home: 'accueil' };

export const initCursor = () => {
  const el = document.querySelector('[data-cursor-el]');
  if (!el) return;
  document.documentElement.classList.add('has-cursor');
  const dot = el.querySelector('.cursor-dot');
  const ring = el.querySelector('.cursor-ring');
  const label = el.querySelector('[data-cursor-label]');
  const ringPos = { x: mouse.x, y: mouse.y };

  onFrame(() => {
    ringPos.x = lerp(ringPos.x, mouse.x, 0.18);
    ringPos.y = lerp(ringPos.y, mouse.y, 0.18);
    dot.style.transform = `translate3d(${mouse.x}px, ${mouse.y}px, 0)`;
    ring.style.transform = `translate3d(${ringPos.x}px, ${ringPos.y}px, 0)`;
    el.style.opacity = mouse.active ? '1' : '0';
  });

  document.addEventListener('pointerover', (e) => {
    const target = e.target.closest('a, button, [data-cursor], input, label');
    const key = target?.closest('[data-cursor]')?.dataset.cursor;
    el.classList.toggle('is-hover', Boolean(target) && !key);
    el.classList.toggle('has-label', Boolean(key && LABELS[key]));
    label.textContent = LABELS[key] ?? '';
  });
  addEventListener('pointerdown', () => el.classList.add('is-down'));
  addEventListener('pointerup', () => el.classList.remove('is-down'));
};

export const initMagnetic = () => {
  document.querySelectorAll('[data-magnetic]').forEach((el) => {
    const strength = 0.3;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left - r.width / 2) * strength;
      const y = (e.clientY - r.top - r.height / 2) * strength;
      el.style.transform = `translate(${x}px, ${y}px)`;
    });
    el.addEventListener('pointerleave', () => {
      el.style.transition = 'transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1)';
      el.style.transform = '';
      setTimeout(() => (el.style.transition = ''), 600);
    });
  });
};

export const initTilt = () => {
  document.querySelectorAll('[data-tilt]').forEach((el) => {
    const max = el.classList.contains('hero-avatar') ? 10 : 7;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      el.style.setProperty('--ry', `${(px - 0.5) * max * 2}deg`);
      el.style.setProperty('--rx', `${(0.5 - py) * max * 2}deg`);
      el.style.setProperty('--mx', `${px * 100}%`);
      el.style.setProperty('--my', `${py * 100}%`);
    });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    });
  });

  document.querySelectorAll('.proj').forEach((el) =>
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    }),
  );
};
