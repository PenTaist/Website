export const WIDTH = 420;
export const HEIGHT = 640;
export const GROUND = HEIGHT - 64;
export const FLAME_X = 112;
export const FLAME_RADIUS = 11;
export const PIPE_WIDTH = 56;
export const CAP_WIDTH = 76;
export const CAP_HEIGHT = 34;
export const PIPE_SPACING = 232;
export const PIPES_PER_LEVEL = 7;
export const GRAVITY = 1150;
export const FLAP = -355;
export const MEDALS = [
  { name: 'or', min: 40, color: '#ffd25a' },
  { name: 'argent', min: 25, color: '#cfd6e6' },
  { name: 'bronze', min: 10, color: '#c77a3b' },
];
export const medalFor = (score) => MEDALS.find((m) => score >= m.min) ?? null;
