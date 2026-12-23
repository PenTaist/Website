import './skin.js';
import { createGame } from '../engine/engine.js';
import { createParticles, createFloaters } from '../engine/fx.js';
import { W, H, CALM, WALL_T } from './config.js';
import { createWorld } from './world.js';
import { createBackdrop } from './backdrop.js';
import { drawWorld } from './render.js';
import { song } from './music.js';
import { sfx } from './sfx.js';

const fx = { particles: createParticles(700), floaters: createFloaters() };
const backdrop = createBackdrop();
let cur = null;

const shake = (amount, time) => !CALM && cur?.shake(amount, time);

const events = {
  level: (index) => backdrop.setVariant(index),
  launch: () => sfx.launch(),
  paddle: () => sfx.paddle(),
  wall: () => sfx.wall(),
  brick: (row) => {
    sfx.break(row);
    shake(0.8, 0.06);
  },
  crack: (row) => sfx.crack(row),
  metal: () => sfx.metal(),
  explode() {
    sfx.explode();
    shake(5, 0.3);
  },
  score: (points) => !world.world.demo && cur.ui.addScore(points),
  combo: () => {},
  powerup: () => sfx.powerup(),
  malus: () => sfx.malus(),
  life: () => sfx.life(),
  laser: () => sfx.laser(),
  lifeLost() {
    sfx.lifeLost();
    shake(7, 0.4);
    cur.flash('#ff2d6a', 0.25);
  },
  levelClear() {
    sfx.levelClear();
    if (!CALM) cur.flash('#ffffff', 0.2);
    for (let i = 0; i < 8; i++) fx.particles.emit({ x: Math.random() * W, y: 120 + Math.random() * 200, count: 14, speed: [60, 220], life: [0.6, 1.2], size: [2, 5], color: ['#ffd23f', '#ff4fa8', '#35d6ff', '#ffffff'], gravity: 200, drag: 0.8 });
  },
  over() {
    cur.over('Game over');
  },
};

const world = createWorld(events, fx);

const ambient = (dt, speed = 1) => {
  backdrop.update(dt, speed);
  fx.particles.update(dt);
  fx.floaters.update(dt);
};

const api = createGame({
  slug: 'casse-briques',
  name: 'Casse-briques',
  width: W,
  height: H,
  tap: true,
  padLayout: 'none',
  music: song,
  reset(a) {
    cur = a;
    fx.particles.clear();
    fx.floaters.clear();
    world.newGame();
  },
  update(dt, a) {
    if (a.held('left')) world.nudge(-560 * dt);
    if (a.held('right')) world.nudge(560 * dt);
    if (a.held('action')) world.fire();
    world.update(dt);
    ambient(dt, world.world.phase === 'clear' ? 5 : 1 + world.world.boost);
  },
  idle(dt, a) {
    if (a.state === 'paused') return;
    if (a.state === 'ready') {
      if (!world.world.demo) world.startDemo();
      world.update(dt);
    }
    ambient(dt, a.state === 'over' ? 0.4 : 1);
  },
  draw(ctx, a) {
    backdrop.draw(ctx);
    drawWorld(ctx, world.world, fx, backdrop.palette, { hud: a.state !== 'ready' && !world.world.demo, state: a.state });
    if (a.state === 'over') {
      ctx.fillStyle = 'rgba(10, 0, 20, 0.45)';
      ctx.fillRect(0, WALL_T, W, H);
    }
  },
  onAction(action) {
    if (action === 'action' || action === 'tap') world.launchOrFire();
  },
  onOver() {
    sfx.gameOver();
    shake(9, 0.6);
  },
});

const canvas = api.canvas;
let drag = null;

canvas.addEventListener('pointermove', (e) => {
  if (api.state !== 'running') return;
  if (e.pointerType === 'mouse') {
    world.moveTo(api.toCanvas(e.clientX, e.clientY).x);
  } else if (drag && drag.id === e.pointerId) {
    const x = api.toCanvas(e.clientX, e.clientY).x;
    world.nudge((x - drag.x) * 1.3);
    drag.x = x;
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return;
  drag = { id: e.pointerId, x: api.toCanvas(e.clientX, e.clientY).x };
  canvas.setPointerCapture(e.pointerId);
});

['pointerup', 'pointercancel'].forEach((type) => canvas.addEventListener(type, () => (drag = null)));
