export const W = 480;
export const H = 640;
export const PLAYER_Y = 560;
export const SHIELD_Y = 474;
export const HORIZON = 562;

export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const MONO_FAMILY = 'ui-monospace, "Cascadia Code", Menlo, Consolas, monospace';
export const mono = (size, weight = 700) => `${weight} ${size}px ${MONO_FAMILY}`;

export const PALETTE = {
  pink: '#ff4fa3',
  orange: '#ff8a3d',
  gold: '#ffd36b',
  cyan: '#7df9ff',
  violet: '#a78bfa',
  red: '#ff4d6d',
  green: '#7df9a0',
};
