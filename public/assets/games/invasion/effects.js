import { createParticles, createFloaters, rand } from '../engine/fx.js';
import { S } from './state.js';
import { reduced, MONO_FAMILY } from './config.js';

export const particles = createParticles(900);
export const floaters = createFloaters();

const FIRE = ['#fff27a', '#ffb347', '#ff6a3d', '#ff4fa3'];

export const shake = (amount, time = 0.25) => S.api.shake(reduced ? amount * 0.25 : amount, time);
export const flash = (color, time = 0.15) => !reduced && S.api.flash(color, time);
export const aberrate = (value) => {
  if (!reduced) S.aberration = Math.max(S.aberration, value);
};

export const popText = (text, x, y, color = '#ffffff', size = 13) => floaters.add(text, x, y, { color, size, font: MONO_FAMILY, rise: 34 });

export const explode = (x, y, size = 1, colors = FIRE) => {
  particles.emit({ x, y, count: Math.round(16 * size), speed: [40, 210 * size], life: [0.3, 0.85], size: [2, 5], color: colors, drag: 2 });
  particles.emit({ x, y, count: Math.round(4 * size), speed: [5, 60], life: [0.2, 0.45], size: [8, 14], color: '#ffffff', shape: 'circle', drag: 3 });
};

export const sparks = (x, y, color = '#fff27a', count = 6) =>
  particles.emit({ x, y, count, speed: [40, 140], life: [0.15, 0.4], size: [1.5, 3], color, drag: 2 });

export const trail = (x, y, color) =>
  particles.emit({ x: x + rand(-3, 3), y, count: 1, speed: [5, 25], angle: [Math.PI * 0.4, Math.PI * 0.6], life: [0.15, 0.3], size: [2, 4], color });

export const updateEffects = (dt) => {
  particles.update(dt);
  floaters.update(dt);
};

export const clearEffects = () => {
  particles.clear();
  floaters.clear();
};
