import { COLS, ROWS, HIDDEN } from './config.js';
import { SHAPES, TYPES, kicks, createBag } from './pieces.js';

const LOCK_DELAY = 0.5;
const MAX_LOCK_RESETS = 15;
const DAS = 0.14;
const ARR = 0.035;
const LINE_POINTS = [0, 100, 300, 500, 800];
const CLEAR_TIME = 0.5;

export const gravityFor = (level) => Math.max(0.02, (0.8 - (level - 1) * 0.007) ** (level - 1));

export const createLogic = (events) => {
  const state = {
    grid: [],
    rowOffset: [],
    piece: null,
    queue: [],
    hold: null,
    canHold: true,
    level: 1,
    lines: 0,
    combo: -1,
    backToBack: false,
    clearing: null,
    over: false,
    lockTimer: 0,
    lockResets: 0,
    lowestY: 0,
    fall: 0,
    grounded: false,
    das: { dir: 0, last: 0, timer: 0, active: false },
  };
  let nextType = createBag();

  const emptyRow = () => Array(COLS).fill(0);

  const collides = (type, rot, x, y) =>
    SHAPES[type][rot].some(([cx, cy]) => {
      const gx = x + cx;
      const gy = y + cy;
      return gx < 0 || gx >= COLS || gy >= ROWS || (gy >= 0 && state.grid[gy][gx]);
    });

  const pieceCells = (piece = state.piece) => SHAPES[piece.type][piece.rot].map(([cx, cy]) => [piece.x + cx, piece.y + cy]);

  const ghostY = () => {
    let y = state.piece.y;
    while (!collides(state.piece.type, state.piece.rot, state.piece.x, y + 1)) y += 1;
    return y;
  };

  const refill = () => {
    while (state.queue.length < 4) state.queue.push(nextType());
  };

  const spawn = (held) => {
    refill();
    const type = held ?? state.queue.shift();
    refill();
    state.piece = { type, rot: 0, x: type === 'O' ? 4 : 3, y: 1 };
    state.lockTimer = 0;
    state.lockResets = 0;
    state.lowestY = state.piece.y;
    state.fall = 0;
    state.grounded = false;
    if (collides(type, 0, state.piece.x, state.piece.y)) {
      state.over = true;
      events.over();
      return;
    }
    events.spawn(type);
  };

  const touchLock = () => {
    if (!state.grounded || state.lockResets >= MAX_LOCK_RESETS) return;
    state.lockTimer = 0;
    state.lockResets += 1;
  };

  const tryMove = (dx, dy) => {
    const p = state.piece;
    if (collides(p.type, p.rot, p.x + dx, p.y + dy)) return false;
    p.x += dx;
    p.y += dy;
    if (p.y > state.lowestY) {
      state.lowestY = p.y;
      state.lockResets = 0;
      state.lockTimer = 0;
    } else if (dx) {
      touchLock();
    }
    return true;
  };

  const shift = (dir) => {
    if (state.clearing || state.over || !tryMove(dir, 0)) return false;
    events.move();
    return true;
  };

  const rotate = (dir = 1) => {
    if (state.clearing || state.over) return false;
    const p = state.piece;
    const to = (p.rot + dir + 4) % 4;
    for (const [kx, ky] of kicks(p.type, p.rot, to)) {
      if (!collides(p.type, to, p.x + kx, p.y + ky)) {
        p.rot = to;
        p.x += kx;
        p.y += ky;
        if (p.y > state.lowestY) {
          state.lowestY = p.y;
          state.lockResets = 0;
        }
        touchLock();
        events.rotate();
        return true;
      }
    }
    return false;
  };

  const removeRows = (rows) => {
    const sorted = [...rows].sort((a, b) => a - b);
    const kept = state.grid.filter((_, y) => !sorted.includes(y));
    const offsets = state.grid.map((_, y) => {
      if (sorted.includes(y)) return null;
      return sorted.filter((r) => r > y).length;
    });
    state.grid = [...sorted.map(emptyRow), ...kept];
    state.rowOffset = [...sorted.map(() => 0), ...offsets.filter((o) => o !== null)];
    return state.rowOffset;
  };

  const finishClear = () => {
    const { rows } = state.clearing;
    state.clearing = null;
    removeRows(rows);
    if (state.grid.every((row) => row.every((v) => !v))) events.perfect(2000 * state.level);
    const level = Math.min(30, 1 + Math.floor(state.lines / 10));
    if (level > state.level) {
      state.level = level;
      events.levelUp(level);
    }
    spawn();
  };

  const lock = () => {
    const cells = pieceCells();
    const index = TYPES.indexOf(state.piece.type) + 1;
    cells.forEach(([x, y]) => {
      if (y >= 0) state.grid[y][x] = index;
    });
    const locked = state.piece;
    state.piece = null;
    state.canHold = true;
    events.lock(cells, locked.type);
    if (cells.every(([, y]) => y < HIDDEN)) {
      state.over = true;
      events.over();
      return;
    }
    const rows = state.grid.flatMap((row, y) => (row.every(Boolean) ? [y] : []));
    if (!rows.length) {
      state.combo = -1;
      spawn();
      return;
    }
    state.combo += 1;
    let points = LINE_POINTS[Math.min(rows.length, 4)] * state.level;
    const quad = rows.length >= 4;
    const b2b = quad && state.backToBack;
    if (b2b) points = Math.floor(points * 1.5);
    state.backToBack = quad;
    const comboPoints = state.combo > 0 ? 50 * state.combo * state.level : 0;
    state.lines += rows.length;
    state.clearing = { rows, time: 0, duration: CLEAR_TIME };
    events.clear({ rows, count: rows.length, combo: state.combo, b2b, points: points + comboPoints, comboPoints });
  };

  const hardDrop = () => {
    if (state.clearing || state.over || !state.piece) return;
    const from = state.piece.y;
    const to = ghostY();
    state.piece.y = to;
    const trail = pieceCells();
    events.hardDrop(to - from, trail);
    lock();
  };

  const swapHold = () => {
    if (state.clearing || state.over || !state.canHold || !state.piece) return;
    const current = state.piece.type;
    const previous = state.hold;
    state.hold = current;
    state.canHold = false;
    spawn(previous ?? undefined);
    events.hold();
  };

  const stepHorizontal = (dt, held) => {
    const das = state.das;
    const left = held('left');
    const right = held('right');
    const dir = left && right ? das.last : left ? -1 : right ? 1 : 0;
    if (dir !== das.dir) {
      das.dir = dir;
      das.timer = 0;
      das.active = false;
    }
    if (!dir) return;
    das.timer += dt;
    if (!das.active) {
      if (das.timer < DAS) return;
      das.active = true;
      das.timer -= DAS;
      shift(dir);
    }
    while (das.timer >= ARR) {
      das.timer -= ARR;
      shift(dir);
    }
  };

  const stepGravity = (dt, held) => {
    const p = state.piece;
    const soft = held('down');
    const interval = soft ? Math.min(gravityFor(state.level), 0.035) : gravityFor(state.level);
    const grounded = collides(p.type, p.rot, p.x, p.y + 1);
    if (grounded) {
      if (!state.grounded) events.land();
      state.grounded = true;
      state.lockTimer += dt * (soft ? 3 : 1);
      if (state.lockTimer >= LOCK_DELAY) lock();
      return;
    }
    state.grounded = false;
    state.fall += dt;
    while (state.fall >= interval && state.piece && !collides(p.type, p.rot, p.x, p.y + 1)) {
      state.fall -= interval;
      tryMove(0, 1);
      if (soft) events.soft();
    }
  };

  return {
    state,
    collides,
    pieceCells,
    ghostY,
    shift,
    rotate,
    hardDrop,
    hold: swapHold,
    press(dir) {
      state.das.last = dir;
      state.das.dir = dir;
      state.das.timer = 0;
      state.das.active = false;
      shift(dir);
    },
    reset() {
      state.grid = Array.from({ length: ROWS }, emptyRow);
      state.rowOffset = Array(ROWS).fill(0);
      Object.assign(state, { hold: null, canHold: true, level: 1, lines: 0, combo: -1, backToBack: false, clearing: null, over: false });
      state.das = { dir: 0, last: 0, timer: 0, active: false };
      state.queue = [];
      nextType = createBag();
      spawn();
    },
    update(dt, held) {
      if (state.over) return;
      if (state.clearing) {
        state.clearing.time += dt;
        if (state.clearing.time >= state.clearing.duration) finishClear();
        return;
      }
      if (!state.piece) return;
      stepHorizontal(dt, held);
      if (state.piece) stepGravity(dt, held);
    },
  };
};
