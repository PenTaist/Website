export const SIZE = 4;
export const SLIDE = 0.12;
const POP = 0.32;
const SPAWN = 0.2;
const VECTORS = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] };

let nextId = 1;

const makeTile = (value, r, c, delay = 0) => ({
  id: nextId++,
  value,
  shown: value,
  r,
  c,
  fr: r,
  fc: c,
  t: 1,
  pop: 0,
  spawn: delay > 0 ? 1 : 0,
  delay,
  merged: false,
  dying: false,
  into: null,
});

const inside = (r, c) => r >= 0 && c >= 0 && r < SIZE && c < SIZE;

export const createBoard = () => {
  let grid = [];
  let tiles = [];
  let events = [];

  const clear = () => {
    grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
    tiles = [];
    events = [];
  };

  const place = (tile) => {
    grid[tile.r][tile.c] = tile;
    tiles.push(tile);
    return tile;
  };

  const spawn = (delay) => {
    const free = [];
    grid.forEach((row, r) => row.forEach((cell, c) => !cell && free.push([r, c])));
    if (!free.length) return null;
    const [r, c] = free[Math.floor(Math.random() * free.length)];
    return place(makeTile(Math.random() < 0.9 ? 2 : 4, r, c, delay));
  };

  clear();

  return {
    get tiles() {
      return tiles;
    },
    get maxValue() {
      return Math.max(2, ...tiles.filter((t) => !t.dying).map((t) => t.value));
    },
    get busy() {
      return tiles.some((t) => t.t < 1);
    },

    reset() {
      clear();
      spawn(0.01);
      spawn(0.2);
    },

    snapshot() {
      return tiles.filter((t) => !t.dying).map((t) => ({ v: t.value, r: t.r, c: t.c }));
    },

    load(cells) {
      clear();
      cells.forEach(({ v, r, c }) => place(makeTile(v, r, c, 0.01)));
    },

    canMove() {
      return grid.some((row, r) =>
        row.some((cell, c) => !cell || grid[r][c + 1]?.value === cell.value || grid[r + 1]?.[c]?.value === cell.value),
      );
    },

    move(direction) {
      const [dr, dc] = VECTORS[direction];
      const rows = [0, 1, 2, 3];
      const cols = [0, 1, 2, 3];
      if (dr > 0) rows.reverse();
      if (dc > 0) cols.reverse();
      tiles.forEach((t) => (t.merged = false));
      let moved = false;
      let gained = 0;
      rows.forEach((r) =>
        cols.forEach((c) => {
          const tile = grid[r][c];
          if (!tile) return;
          let nr = r;
          let nc = c;
          while (inside(nr + dr, nc + dc) && !grid[nr + dr][nc + dc]) {
            nr += dr;
            nc += dc;
          }
          const next = inside(nr + dr, nc + dc) ? grid[nr + dr][nc + dc] : null;
          grid[r][c] = null;
          if (next && next.value === tile.value && !next.merged) {
            Object.assign(tile, { fr: r, fc: c, r: nr + dr, c: nc + dc, t: 0, dying: true, into: next });
            next.value *= 2;
            next.merged = true;
            gained += next.value;
            moved = true;
            return;
          }
          if (nr !== r || nc !== c) {
            Object.assign(tile, { fr: r, fc: c, t: 0 });
            moved = true;
          }
          tile.r = nr;
          tile.c = nc;
          grid[nr][nc] = tile;
        }),
      );
      if (moved) spawn(SLIDE);
      return { moved, gained };
    },

    update(dt) {
      tiles.forEach((tile) => {
        if (tile.delay > 0) {
          tile.delay -= dt;
          return;
        }
        if (tile.spawn > 0) tile.spawn = Math.max(0, tile.spawn - dt / SPAWN);
        if (tile.pop > 0) tile.pop = Math.max(0, tile.pop - dt / POP);
        if (tile.t >= 1) return;
        tile.t = Math.min(1, tile.t + dt / SLIDE);
        if (tile.t < 1 || !tile.dying) return;
        tile.into.shown = tile.into.value;
        tile.into.pop = 1;
        events.push(tile.into);
      });
      tiles = tiles.filter((t) => !(t.dying && t.t >= 1));
    },

    drain() {
      const list = events;
      events = [];
      return list;
    },
  };
};
