export const CELL = 32;
export const COLS = 19;
export const ROWS = 13;
export const WIDTH = (COLS + 2) * CELL;
export const HEIGHT = (ROWS + 2) * CELL;
export const SCARABS_PER_LEVEL = 5;

export const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export const cellCenter = (c, r) => ({ x: (c + 1.5) * CELL, y: (r + 1.5) * CELL });
export const sameCell = (a, b) => a.c === b.c && a.r === b.r;
