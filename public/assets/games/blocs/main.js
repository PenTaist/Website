import './skin.js';
import { createGame } from '../engine/engine.js';
import { W, H, BX, BY, CELL, COLS, HIDDEN, CALM } from './config.js';
import { COLORS } from './pieces.js';
import { createLogic } from './logic.js';
import { createCity } from './city.js';
import { createEffects } from './effects.js';
import { drawBoard, drawHud, createTitlePieces } from './render.js';
import { songFor } from './music.js';
import { sfx } from './sfx.js';
import { typeByIndex } from './cells.js';

const CLEAR_NAMES = { 2: 'DOUBLE', 3: 'TRIPLE', 4: 'NÉON !' };

const city = createCity();
const fx = createEffects();
const title = createTitlePieces();
let cur = null;
let clock = 0;

const rowCenter = (row) => BY + (row - HIDDEN) * CELL + CELL / 2;
const boardCenterX = BX + (COLS * CELL) / 2;

const shakeBy = (amount, time) => !CALM && cur.shake(amount, time);

const events = {
  move: sfx.move,
  rotate: sfx.rotate,
  land: sfx.land,
  hold: sfx.hold,
  spawn: () => {},
  soft: () => cur.ui.addScore(1),
  lock(cells, type) {
    sfx.lock();
    fx.lock(cells, COLORS[type]);
  },
  hardDrop(distance, trail) {
    sfx.hardDrop();
    cur.ui.addScore(distance * 2);
    fx.trail(trail, distance, '#ffffff');
    shakeBy(Math.min(4, 1 + distance * 0.2), 0.12);
  },
  clear({ rows, count, combo, b2b, points, comboPoints }) {
    cur.ui.addScore(points);
    const grid = logic.state.grid;
    fx.burst(rows, (row, x) => COLORS[typeByIndex(grid[row][x])] ?? '#fff');
    const middle = rowCenter(rows[Math.floor(rows.length / 2)]);
    fx.floaters.add(`+${points.toLocaleString('fr-FR')}`, boardCenterX, middle - 10, { color: '#ffffff', size: 18, life: 1.1, rise: 36 });
    if (count >= 4) {
      sfx.quad();
      shakeBy(6, 0.4);
      if (!CALM) cur.flash('#ffffff', 0.25);
      fx.banner(CLEAR_NAMES[4], '#35e6ff', { sub: b2b ? 'SÉRIE ×1,5' : '4 LIGNES', size: 46, duration: 1.5 });
    } else {
      sfx.line(count);
      shakeBy(2, 0.15);
      if (count >= 2) fx.banner(CLEAR_NAMES[count], count === 2 ? '#ffd23f' : '#ff3fa4', { size: 38, duration: 1.1 });
    }
    if (combo > 0) {
      sfx.combo(combo);
      fx.floaters.add(`COMBO ×${combo}`, boardCenterX, middle + 18, { color: '#ffd23f', size: 15, life: 1.1, rise: 28 });
      if (comboPoints && count === 1) fx.banner(`COMBO ×${combo}`, '#ffd23f', { size: 28, duration: 0.9 });
    }
  },
  perfect(points) {
    cur.ui.addScore(points);
    sfx.perfect();
    fx.banner('BOARD VIDE !', '#4dff9a', { sub: `+${points.toLocaleString('fr-FR')}`, size: 34, duration: 2 });
    if (!CALM) cur.flash('#4dff9a', 0.35);
    for (let i = 0; i < 6; i++) fx.sparkle(BX + Math.random() * COLS * CELL, BY + 200 + Math.random() * 300, '#4dff9a', 14);
  },
  levelUp(level) {
    sfx.levelUp();
    city.setTheme(level - 1);
    fx.banner(`NIVEAU ${level}`, '#ff3fa4', { size: 32, duration: 1.6 });
    cur.audio.playMusic(songFor(level));
  },
  over() {
    cur.over('Game over');
  },
};

const logic = createLogic(events);

const ambient = (dt) => {
  clock += dt;
  city.update(dt);
  fx.update(dt);
};

const drawScene = (ctx, api) => {
  if (api.state === 'ready') {
    city.setParallax(Math.sin(clock * 0.25));
    city.draw(ctx, { title: true });
    title.draw(ctx);
    city.drawRain(ctx, true);
    return;
  }
  const piece = logic.state.piece;
  if (piece) city.setParallax((piece.x - 4.5) / 5);
  city.draw(ctx);
  drawBoard(ctx, logic, fx, { theme: city.theme, time: clock, dim: api.state === 'over' });
  drawHud(ctx, logic, { theme: city.theme });
  fx.drawOver(ctx);
  city.drawRain(ctx, true);
};

const settle = (dt) => {
  const offsets = logic.state.rowOffset;
  const k = Math.exp(-dt * 13);
  offsets.forEach((v, i) => {
    offsets[i] = Math.abs(v) < 0.01 ? 0 : v * k;
  });
};

const addTouch = (api) => {
  const canvas = api.canvas;
  let g = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || api.state !== 'running') return;
    const p = api.toCanvas(e.clientX, e.clientY);
    g = { id: e.pointerId, x: p.x, y: p.y, startX: p.x, startY: p.y, time: performance.now(), moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id || api.state !== 'running') return;
    const p = api.toCanvas(e.clientX, e.clientY);
    const step = CELL * 0.9;
    while (Math.abs(p.x - g.x) >= step) {
      const dir = Math.sign(p.x - g.x);
      logic.shift(dir);
      g.x += dir * step;
      g.moved = true;
    }
    if (p.y - g.y >= step * 1.2) {
      events.soft();
      g.y += step * 1.2;
      g.moved = true;
    }
  });
  const end = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const p = api.toCanvas(e.clientX, e.clientY);
    const elapsed = performance.now() - g.time;
    if (api.state === 'running') {
      if (!g.moved && elapsed < 280) logic.rotate(1);
      else if (p.y - g.startY > 110 && elapsed < 320 && Math.abs(p.x - g.startX) < 60) logic.hardDrop();
    }
    g = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', () => (g = null));
};

const KEY_ACTIONS = {
  KeyX: () => logic.rotate(1),
  KeyZ: () => logic.rotate(-1),
  KeyC: () => logic.hold(),
  ShiftLeft: () => logic.hold(),
  ShiftRight: () => logic.hold(),
};

const api = createGame({
  slug: 'blocs',
  name: 'Blocs',
  width: W,
  height: H,
  padLayout: 'row',
  pad: [
    { action: 'left', label: '◀', area: 'l' },
    { action: 'up', label: '⟳', area: 'rot' },
    { action: 'down', label: '▼', area: 'd' },
    { action: 'right', label: '▶', area: 'r' },
    { action: 'action', label: '⤓', area: 'drop' },
    { action: 'hold', label: '⇄', area: 'hold' },
  ],
  music: () => songFor(1),
  reset(a) {
    cur = a;
    logic.reset();
    fx.clear();
    city.setTheme(0);
  },
  update(dt, a) {
    ambient(dt);
    logic.update(dt, a.held);
    settle(dt);
  },
  idle(dt, a) {
    if (a.state === 'paused') return;
    ambient(dt);
    title.update(dt);
  },
  draw: (ctx, a) => drawScene(ctx, a),
  onAction(action) {
    if (action === 'left') logic.press(-1);
    else if (action === 'right') logic.press(1);
    else if (action === 'up') logic.rotate(1);
    else if (action === 'action') logic.hardDrop();
    else if (action === 'hold') logic.hold();
  },
  onOver() {
    sfx.gameOver();
    shakeBy(8, 0.5);
    for (let i = 0; i < 10; i++) fx.sparkle(BX + Math.random() * COLS * CELL, BY + 300 + Math.random() * 260, '#ff4d6d', 10);
  },
});

addEventListener('keydown', (e) => {
  const action = KEY_ACTIONS[e.code];
  if (!action || e.repeat || e.ctrlKey || e.metaKey || e.altKey || api.state !== 'running') return;
  e.preventDefault();
  action();
});

addTouch(api);
