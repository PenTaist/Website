import { createGame } from '../engine/engine.js';
import { drawSprite } from '../engine/sprites.js';
import { createParticles, createFloaters, rand, pick, lerp, clamp } from '../engine/fx.js';
import { CELL, COLS, ROWS, WIDTH, HEIGHT, DIRS, SCARABS_PER_LEVEL, cellCenter, sameCell } from './config.js';
import { sprites } from './sprites.js';
import { buildWorld, drawFlames } from './world.js';
import { createLighting } from './lighting.js';
import { drawSnake } from './snake-draw.js';
import { layoutFor } from './levels.js';
import { sfx } from './sfx.js';
import { songs } from './music.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const shake = (api, amount, time) => !reduced && api.shake(amount, time);
const flash = (api, color, time) => api.flash(color, reduced ? time / 4 : time);
const world = buildWorld(sprites.torch);
const lighting = createLighting(WIDTH, HEIGHT);
const sand = createParticles(700);
const floaters = createFloaters();
const dust = Array.from({ length: 40 }, () => ({ x: rand(0, WIDTH), y: rand(0, HEIGHT), vx: rand(-6, 6), vy: rand(-9, -2), r: rand(0.8, 1.8), p: rand(0, 6.28) }));

const FONT = 'ui-monospace, "Cascadia Code", Menlo, Consolas, monospace';
const COMBO_WINDOW = 3.6;
const BONUS_LIFE = 9;
const TRAP_CYCLE = 4.6;

let s = null;
let clock = 0;

const interval = () => Math.max(0.075, 0.175 - 0.012 * (s.level - 1));
const trapPhase = (trap) => {
  const t = (s.trapClock + trap.offset) % TRAP_CYCLE;
  return t < 2.7 ? 'down' : t < 3.5 ? 'warn' : 'up';
};
const spikesAt = (cell) => s.traps.some((trap) => sameCell(trap, cell) && trapPhase(trap) === 'up');

const occupied = (cell) =>
  [...s.snake, ...s.obstacles, ...s.traps, s.food, s.bonus].some((other) => other && sameCell(other, cell));

const freeCell = () => {
  for (let i = 0; i < 300; i++) {
    const cell = { c: Math.floor(rand(0, COLS)), r: Math.floor(rand(0, ROWS)) };
    if (!occupied(cell)) return cell;
  }
  return { c: 0, r: 0 };
};

const newFood = () => ({ ...freeCell(), born: clock });
const newBonus = () => ({ ...freeCell(), kind: pick(['ankh', 'horus']), life: BONUS_LIFE });

const loadLevel = () => {
  const { blocks, traps } = layoutFor(s.level);
  const head = s.snake[0];
  const lane = (cell) =>
    [0, 1, 2, 3, 4, 5].some((k) => cell.c === head.c + s.dir.x * k && cell.r === head.r + s.dir.y * k);
  const safe = (cell) =>
    !s.snake.some((seg) => sameCell(seg, cell)) && !lane(cell) && Math.max(Math.abs(cell.c - head.c), Math.abs(cell.r - head.r)) > 2;
  s.obstacles = blocks.filter(safe);
  s.traps = traps.filter(safe).map((cell) => ({ ...cell, offset: rand(0, TRAP_CYCLE), last: 'down' }));
  const blocked = (cell) => cell && [...s.obstacles, ...s.traps].some((o) => sameCell(o, cell));
  if (blocked(s.food)) s.food = newFood();
  if (blocked(s.bonus)) s.bonus = null;
};

const reset = () => {
  const snake = [{ c: 4, r: 6 }, { c: 3, r: 6 }, { c: 2, r: 6 }];
  s = {
    snake,
    prev: snake.map((p) => ({ ...p })),
    dir: DIRS.right,
    queue: [],
    timer: 0,
    grow: 0,
    food: null,
    bonus: null,
    eaten: 0,
    level: 1,
    combo: 0,
    comboTime: 0,
    obstacles: [],
    traps: [],
    trapClock: 0,
    dying: 0,
    banner: null,
  };
  s.food = newFood();
  sand.clear();
  floaters.clear();
};

const burst = (cell, colors, count = 18) => {
  const { x, y } = cellCenter(cell.c, cell.r);
  sand.emit({ x, y, count, speed: [40, 170], life: [0.4, 0.95], size: [2, 4], color: colors, gravity: 160, drag: 1.2 });
};

const kill = (api, cause) => {
  s.prev = s.snake.map((p) => ({ ...p }));
  s.dying = reduced ? 0.4 : 0.85;
  s.cause = cause;
  const head = s.snake[0];
  burst(head, ['#2f9e6b', '#7be8a8', '#e8b84a', '#d9b878'], 36);
  shake(api, 7, 0.4);
  flash(api, '#ff5a2b', 0.18);
  api.audio.stopMusic();
  sfx.die();
};

const levelUp = (api) => {
  s.level += 1;
  loadLevel();
  api.ui.addScore(50 * s.level);
  s.banner = { text: `Niveau ${s.level}`, sub: s.level >= 3 ? 'Le tombeau se referme…' : 'Les torches vacillent…', time: 2.2 };
  shake(api, 4, 0.3);
  sfx.level();
  if (s.level === 5) api.audio.playMusic(songs.fast);
};

const eatFood = (api) => {
  s.combo = s.comboTime > 0 ? s.combo + 1 : 0;
  s.comboTime = COMBO_WINDOW;
  const mult = Math.min(1 + s.combo, 5);
  const points = 10 * mult;
  api.ui.addScore(points);
  s.grow += 1;
  s.eaten += 1;
  const { x, y } = cellCenter(s.food.c, s.food.r);
  burst(s.food, ['#f2c94c', '#ffe9a0', '#d9a03a', '#d9b878'], 16);
  floaters.add(`+${points}`, x, y - 10, { color: mult > 1 ? '#ffe08a' : '#f2c94c', size: 13 + mult * 2, font: FONT });
  sfx.eat(s.combo);
  if (s.eaten % SCARABS_PER_LEVEL === 0) levelUp(api);
  s.food = newFood();
  if (!s.bonus && s.eaten >= 3 && Math.random() < 0.24) s.bonus = newBonus();
};

const eatBonus = (api) => {
  const { x, y } = cellCenter(s.bonus.c, s.bonus.r);
  api.ui.addScore(200);
  s.grow += 2;
  burst(s.bonus, ['#f6d56a', '#ffffff', '#25b5a5', '#e8b84a'], 34);
  floaters.add('+200', x, y - 12, { color: '#fff2b0', size: 20, life: 1.3, font: FONT });
  flash(api, '#ffe08a', 0.12);
  sfx.bonus();
  s.bonus = null;
};

const step = (api) => {
  if (s.queue.length) s.dir = s.queue.shift();
  const old = s.snake;
  const head = { c: old[0].c + s.dir.x, r: old[0].r + s.dir.y };
  const body = s.grow > 0 ? old : old.slice(0, -1);
  if (head.c < 0 || head.r < 0 || head.c >= COLS || head.r >= ROWS) return kill(api, 'mur');
  if (s.obstacles.some((o) => sameCell(o, head))) return kill(api, 'pierre');
  if (body.some((seg) => sameCell(seg, head))) return kill(api, 'queue');
  if (spikesAt(head)) return kill(api, 'pointes');
  s.snake = [head, ...body];
  s.prev = s.snake.map((_, i) => ({ ...old[Math.min(i, old.length - 1)] }));
  if (s.grow > 0) s.grow -= 1;
  if (sameCell(head, s.food)) eatFood(api);
  else if (s.bonus && sameCell(head, s.bonus)) eatBonus(api);
};

const updateTraps = () => {
  const head = s.snake[0];
  s.traps.forEach((trap) => {
    const phase = trapPhase(trap);
    if (phase !== trap.last) {
      const near = Math.hypot(trap.c - head.c, trap.r - head.r) < 7;
      if (near && phase === 'warn') sfx.warn();
      if (near && phase === 'up') sfx.spikes();
      trap.last = phase;
    }
  });
};

const tickAmbient = (dt) => {
  sand.update(dt);
  floaters.update(dt);
  dust.forEach((d) => {
    d.p += dt;
    d.x += (d.vx + Math.sin(d.p) * 4) * dt;
    d.y += d.vy * dt;
    if (d.y < 0) d.y = HEIGHT;
    if (d.x < 0) d.x = WIDTH;
    if (d.x > WIDTH) d.x = 0;
  });
};

const update = (dt, api) => {
  tickAmbient(dt);
  if (s.banner && (s.banner.time -= dt) <= 0) s.banner = null;
  if (s.dying > 0) {
    s.dying -= dt;
    if (s.dying <= 0) api.over(`Englouti par ${{ mur: 'le mur', pierre: 'la pierre', queue: 'ta propre queue', pointes: 'les pointes' }[s.cause]}`);
    return;
  }
  s.trapClock += dt;
  s.comboTime = Math.max(0, s.comboTime - dt);
  if (s.bonus && (s.bonus.life -= dt) <= 0) s.bonus = null;
  updateTraps();
  s.timer += dt;
  while (s.timer >= interval() && s.dying <= 0) {
    s.timer -= interval();
    step(api);
  }
  if (s.dying <= 0 && spikesAt(s.snake[0])) kill(api, 'pointes');
};

const idle = (dt) => tickAmbient(dt);

const onAction = (action) => {
  const dir = DIRS[action];
  if (!dir || s.dying > 0) return;
  const last = s.queue.at(-1) ?? s.dir;
  if (dir.x === last.x && dir.y === last.y) return;
  if (dir.x === -last.x && dir.y === -last.y) return;
  if (s.queue.length < 3) s.queue.push(dir);
};

const drawTrap = (ctx, trap) => {
  const { x, y } = cellCenter(trap.c, trap.r);
  const phase = trapPhase(trap);
  ctx.fillStyle = 'rgba(30, 16, 6, 0.75)';
  ctx.fillRect(x - 13, y - 13, 26, 26);
  const holes = [[-7, -7], [7, -7], [-7, 7], [7, 7], [0, 0]];
  const lift = phase === 'up' ? 1 : phase === 'warn' ? 0.25 + 0.15 * Math.sin(clock * 30) : 0;
  holes.forEach(([dx, dy]) => {
    ctx.fillStyle = '#120a04';
    ctx.fillRect(x + dx - 2, y + dy - 2, 4, 4);
    if (lift <= 0) return;
    ctx.fillStyle = phase === 'up' ? '#d8d8d0' : '#9a9a92';
    ctx.beginPath();
    ctx.moveTo(x + dx - 3, y + dy + 3);
    ctx.lineTo(x + dx + 3, y + dy + 3);
    ctx.lineTo(x + dx, y + dy + 3 - 12 * lift);
    ctx.fill();
  });
  if (phase === 'warn') {
    ctx.strokeStyle = `rgba(255, 90, 40, ${0.4 + 0.4 * Math.sin(clock * 20)})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 14, y - 14, 28, 28);
  }
};

const drawHorus = (ctx, x, y) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#f6d56a';
  ctx.fillStyle = '#f4efe0';
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.quadraticCurveTo(0, -12, 12, 0);
  ctx.quadraticCurveTo(0, 8, -12, 0);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1f9fc4';
  ctx.beginPath();
  ctx.arc(1, -1, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#071820';
  ctx.beginPath();
  ctx.arc(1, -1, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-13, -8);
  ctx.quadraticCurveTo(0, -15, 13, -8);
  ctx.moveTo(-5, 4);
  ctx.lineTo(-8, 12);
  ctx.quadraticCurveTo(-4, 14, -2, 10);
  ctx.stroke();
  ctx.restore();
};

const drawItems = (ctx) => {
  const { food, bonus } = s;
  const fc = cellCenter(food.c, food.r);
  const pop = clamp((clock - food.born) / 0.25, 0, 1);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(fc.x, fc.y + 10, 9, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const frame = Math.floor(clock * 8) % sprites.scarab.length;
  drawSprite(ctx, sprites.scarab[frame], fc.x, fc.y + Math.sin(clock * 4) * 1.5, { scale: pop });

  if (!bonus) return;
  const bc = cellCenter(bonus.c, bonus.r);
  const blink = bonus.life < 3 && Math.floor(clock * 8) % 2 === 0;
  if (blink) return;
  const bob = Math.sin(clock * 3) * 2.5;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(bc.x, bc.y + 12, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  if (bonus.kind === 'ankh') drawSprite(ctx, sprites.ankh, bc.x, bc.y + bob);
  else drawHorus(ctx, bc.x, bc.y + bob);
};

const snakePoints = () => {
  const t = clamp(s.timer / interval(), 0, 1);
  return s.snake.map((p, i) => {
    const from = s.prev[Math.min(i, s.prev.length - 1)];
    return cellCenter(lerp(from.c, p.c, t), lerp(from.r, p.r, t));
  });
};

const angleOf = (points) => {
  if (points.length < 2) return 0;
  return Math.atan2(points[0].y - points[1].y, points[0].x - points[1].x);
};

const drawTitleSnake = (ctx) => {
  const length = 18;
  const span = WIDTH + length * 26 + 120;
  const headX = ((clock * 95) % span) - 40;
  const points = Array.from({ length }, (_, i) => {
    const x = headX - i * 24;
    return { x, y: HEIGHT / 2 + 20 + Math.sin(x * 0.022 + clock * 0.8) * 80 };
  });
  drawSnake(ctx, points, { time: clock, angle: angleOf(points) });
  return points[0];
};

const drawHud = (ctx) => {
  ctx.save();
  ctx.font = `700 12px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e0a850';
  ctx.shadowColor = '#2e1a08';
  ctx.shadowOffsetY = 1;
  ctx.textAlign = 'left';
  ctx.fillText(`NIVEAU ${s.level}`, CELL + 6, 17);
  const done = s.eaten % SCARABS_PER_LEVEL;
  for (let i = 0; i < SCARABS_PER_LEVEL; i++) {
    ctx.fillStyle = i < done ? '#ffe08a' : 'rgba(46, 26, 8, 0.8)';
    const px = WIDTH / 2 + (i - 2) * 16;
    ctx.beginPath();
    ctx.moveTo(px, 10);
    ctx.lineTo(px + 5, 17);
    ctx.lineTo(px, 24);
    ctx.lineTo(px - 5, 17);
    ctx.fill();
  }
  const mult = Math.min(1 + s.combo, 5);
  if (s.comboTime > 0 && mult > 1) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffe08a';
    ctx.fillText(`COMBO x${mult}`, WIDTH - CELL - 6, 17);
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(WIDTH - CELL - 70, 24, 64 * (s.comboTime / COMBO_WINDOW), 2);
  }
  ctx.restore();
};

const drawBanner = (ctx) => {
  if (!s.banner) return;
  const k = s.banner.time;
  const alpha = clamp(Math.min(k, 2.2 - k) * 3, 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe08a';
  ctx.strokeStyle = '#2e1a08';
  ctx.lineWidth = 5;
  ctx.font = `900 40px ${FONT}`;
  ctx.strokeText(s.banner.text.toUpperCase(), WIDTH / 2, HEIGHT / 2 - 8);
  ctx.fillText(s.banner.text.toUpperCase(), WIDTH / 2, HEIGHT / 2 - 8);
  ctx.font = `600 14px ${FONT}`;
  ctx.fillStyle = '#f4e3b8';
  ctx.fillText(s.banner.sub, WIDTH / 2, HEIGHT / 2 + 20);
  ctx.restore();
};

const draw = (ctx, api, dt) => {
  clock += dt;
  const title = api.state === 'ready';
  ctx.drawImage(world.canvas, 0, 0, WIDTH, HEIGHT);

  const lights = world.torches.map(({ x, y }, i) => ({
    x,
    y,
    radius: 175 + Math.sin(clock * 9 + i * 2) * 8 + Math.sin(clock * 23 + i) * 4,
    glow: 0.12,
  }));

  if (!title) {
    s.obstacles.forEach((o) => ctx.drawImage(sprites.block, (o.c + 1) * CELL, (o.r + 1) * CELL - 2));
    s.traps.forEach((trap) => drawTrap(ctx, trap));
    drawItems(ctx);
    const points = snakePoints();
    const flicker = s.dying > 0 && Math.floor(clock * 14) % 2 === 0 ? 0.35 : 1;
    drawSnake(ctx, points, { time: clock, angle: angleOf(points), alpha: flicker });
    lights.push({ x: points[0].x, y: points[0].y, radius: Math.max(115, 190 - s.level * 8), glow: 0.14 });
    const fc = cellCenter(s.food.c, s.food.r);
    lights.push({ x: fc.x, y: fc.y, radius: 70, glow: 0.2, color: '255, 210, 90' });
    if (s.bonus) {
      const bc = cellCenter(s.bonus.c, s.bonus.r);
      lights.push({ x: bc.x, y: bc.y, radius: 120, glow: 0.22, color: '255, 230, 140' });
    }
  } else {
    const head = drawTitleSnake(ctx);
    lights.push({ x: head.x, y: head.y, radius: 200, glow: 0.14 });
  }

  dust.forEach((d) => {
    ctx.fillStyle = `rgba(255, 226, 170, ${0.25 + 0.2 * Math.sin(d.p * 2)})`;
    ctx.fillRect(d.x, d.y, d.r, d.r);
  });
  sand.draw(ctx);
  lighting.draw(ctx, lights, title ? 0.8 : 0.78 + Math.min(0.12, (s.level - 1) * 0.015));
  drawFlames(ctx, world.torches, clock);

  if (!title) {
    floaters.draw(ctx);
    drawHud(ctx);
    drawBanner(ctx);
  }
};

createGame({
  slug: 'snake',
  name: 'Snake',
  width: WIDTH,
  height: HEIGHT,
  swipe: true,
  pad: [
    { action: 'up', label: '▲' },
    { action: 'left', label: '◀' },
    { action: 'right', label: '▶' },
    { action: 'down', label: '▼' },
  ],
  padLayout: 'dpad',
  music: songs.calm,
  reset,
  update,
  idle,
  draw,
  onAction,
});
