export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (min, max) => min + Math.random() * (max - min);
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export const mouse = { x: innerWidth / 2, y: innerHeight / 2, active: false };
addEventListener(
  'pointermove',
  (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
  },
  { passive: true },
);
document.addEventListener('pointerleave', () => (mouse.active = false));

const tasks = new Set();
let running = false;
const frame = (now) => {
  tasks.forEach((fn) => fn(now));
  if (tasks.size) requestAnimationFrame(frame);
  else running = false;
};

export const onFrame = (fn) => {
  tasks.add(fn);
  if (!running) {
    running = true;
    requestAnimationFrame(frame);
  }
  return () => tasks.delete(fn);
};

export const onVisible = (elements, callback, options = { threshold: 0.15 }) => {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      callback(entry.target);
      observer.unobserve(entry.target);
    });
  }, options);
  elements.forEach((el) => observer.observe(el));
};
