import { mouse, onFrame, rand } from './env.js';

const RADIUS = 260;

const burst = (el, setVars, duration = 180) => {
  setVars();
  el.classList.add('is-glitch');
  setTimeout(() => el.classList.remove('is-glitch'), duration);
};

const schedule = (fn, min, max) => {
  const loop = () => {
    fn();
    setTimeout(loop, rand(min, max));
  };
  setTimeout(loop, rand(min, max));
};

export const initHero = (reducedMotion) => {
  const name = document.querySelector('[data-letters]');
  const avatar = document.querySelector('[data-glitch]');
  if (!name) return;
  const letters = [...name.querySelectorAll('.l')];

  const glitchName = () =>
    burst(name, () => letters.forEach((l) => l.style.setProperty('--gx', `${rand(-0.06, 0.06)}em`)), 140);

  const glitchAvatar = () =>
    avatar &&
    burst(
      avatar,
      () => {
        const a = rand(0, 70);
        const b = rand(0, 70);
        avatar.style.setProperty('--g1', `${a}%`);
        avatar.style.setProperty('--g2', `${Math.max(0, 85 - a)}%`);
        avatar.style.setProperty('--g3', `${b}%`);
        avatar.style.setProperty('--g4', `${Math.max(0, 90 - b)}%`);
        avatar.style.setProperty('--gx1', `${rand(-18, 18)}px`);
        avatar.style.setProperty('--gx2', `${rand(-18, 18)}px`);
      },
      220,
    );

  if (reducedMotion) return;

  schedule(glitchName, 2500, 6000);
  schedule(glitchAvatar, 1800, 4500);
  avatar?.addEventListener('pointerenter', () => {
    glitchAvatar();
    setTimeout(glitchAvatar, 260);
  });

  let centers = [];
  const measure = () => {
    centers = letters.map((l) => {
      const r = l.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 + scrollY };
    });
  };
  measure();
  addEventListener('resize', measure);
  document.fonts?.ready.then(measure);

  onFrame(() => {
    if (scrollY > innerHeight) return;
    letters.forEach((l, i) => {
      const c = centers[i];
      const dx = mouse.x - c.x;
      const dy = mouse.y + scrollY - c.y;
      const d = Math.hypot(dx, dy);
      const f = mouse.active && d < RADIUS ? 1 - d / RADIUS : 0;
      l.style.setProperty('--ty', `${-f * 0.18}em`);
      l.style.setProperty('--sy', String(1 + f * 0.22));
      l.style.setProperty('--rot', `${(dx / RADIUS) * f * -8}deg`);
      l.classList.toggle('is-hot', f > 0.62);
    });
  });
};
