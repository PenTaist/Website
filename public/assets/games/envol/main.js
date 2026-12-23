import { createGame } from '../engine/engine.js';
import { drawSprite } from '../engine/sprites.js';
import { createParticles, createFloaters, rand, clamp } from '../engine/fx.js';
import {
  WIDTH, HEIGHT, GROUND, FLAME_X, FLAME_RADIUS, PIPE_WIDTH, CAP_WIDTH, CAP_HEIGHT, PIPE_SPACING, PIPES_PER_LEVEL, GRAVITY, FLAP, medalFor,
} from './config.js';
import { sprites } from './sprites.js';
import { createWorld } from './world.js';
import { drawMedal } from './medal.js';
import { sfx } from './sfx.js';
import { songs } from './music.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const shake = (api, amount, time) => !reduced && api.shake(amount, time);
const flash = (api, color, time) => api.flash(color, reduced ? time / 4 : time);
const world = createWorld(reduced);
const embers = createParticles(260);
const smoke = createParticles(200);
const fx = createParticles(300);
const floaters = createFloaters();
const FONT = '"Fraunces", Georgia, serif';
document.fonts?.load('800 16px "Fraunces"');

const MEDAL_TITLES = { or: 'Médaille d’or', argent: 'Médaille d’argent', bronze: 'Médaille de bronze' };

let s = null;
let brick = null;
let clock = 0;

const level = () => 1 + Math.floor(s.passed / PIPES_PER_LEVEL);
const speed = () => Math.min(205, 125 + 9 * (level() - 1));
const gapSize = () => Math.max(138, 200 - 8 * (level() - 1));
const gapY = (pipe) => pipe.baseY + Math.sin(clock * pipe.freq + pipe.phase) * pipe.amp;

const reset = () => {
  s = {
    x: FLAME_X,
    y: HEIGHT * 0.4,
    vy: 0,
    flap: 0,
    pipes: [],
    items: [],
    passed: 0,
    lastLevel: 1,
    shield: false,
    invuln: 0,
    dead: 0,
    medal: null,
    nextX: WIDTH + 90,
    lastGap: HEIGHT * 0.4,
    gust: { state: null, dir: 1, time: 0, next: rand(10, 16), streaks: [] },
    trail: 0,
  };
  [embers, smoke, fx].forEach((p) => p.clear());
  floaters.clear();
};

const spawnPipe = () => {
  const gap = gapSize();
  const amp = level() >= 4 ? Math.min(46, 14 * (level() - 3)) : 0;
  const margin = gap / 2 + 70 + amp;
  const baseY = clamp(s.lastGap + rand(-150, 150), margin, GROUND - margin);
  s.pipes.push({ x: s.nextX, baseY, gap, amp, freq: rand(0.9, 1.5), phase: rand(0, 6.28), passed: false, smokeTimer: rand(0, 0.2) });
  const mid = { x: s.nextX - PIPE_SPACING / 2 + PIPE_WIDTH / 2, y: (s.lastGap + baseY) / 2 };
  const roll = Math.random();
  if (roll < 0.04 && !s.shield && s.passed >= 3) s.items.push({ ...mid, kind: 'shield' });
  else if (roll < 0.14) s.items.push({ ...mid, kind: 'log' });
  else if (roll < 0.62) s.items.push({ ...mid, kind: 'spark' });
  s.lastGap = baseY;
  s.nextX += PIPE_SPACING;
};

const flap = () => {
  if (s.dead) return;
  s.vy = FLAP;
  s.flap = 1;
  sfx.flap();
  fx.emit({ x: s.x - 6, y: s.y + 14, count: 5, angle: [Math.PI * 0.6, Math.PI * 0.9], speed: [40, 110], life: [0.25, 0.5], size: [2, 3], color: ['#ffd27a', '#ff9d3d'], shape: 'circle' });
};

const hit = (api, cause) => {
  if (s.invuln > 0) return false;
  if (s.shield) {
    s.shield = false;
    s.invuln = 1.3;
    s.vy = cause === 'ground' ? -420 : -240;
    fx.emit({ x: s.x, y: s.y, count: 26, speed: [60, 220], life: [0.4, 0.9], size: [2, 4], color: ['#bfe6ff', '#ffffff', '#7cc4ff'], gravity: 260 });
    shake(api, 5, 0.25);
    flash(api, '#9ad8ff', 0.15);
    sfx.shieldBreak();
    return true;
  }
  s.dead = 0.9;
  s.vy = -170;
  s.medal = medalFor(api.ui.score);
  fx.emit({ x: s.x, y: s.y, count: 36, speed: [60, 260], life: [0.5, 1.2], size: [2, 5], color: ['#ff9d3d', '#ffd27a', '#8a8fa8'], gravity: 300 });
  shake(api, 9, 0.4);
  flash(api, '#ffffff', 0.12);
  api.audio.stopMusic();
  sfx.hit();
  return true;
};

const overlapsRect = (cx, cy, x, y, w, h) => {
  const nx = clamp(cx, x, x + w);
  const ny = clamp(cy, y, y + h);
  return (cx - nx) ** 2 + (cy - ny) ** 2 < FLAME_RADIUS ** 2;
};

const pipeBounds = (pipe) => {
  const top = gapY(pipe) - pipe.gap / 2;
  const bottom = gapY(pipe) + pipe.gap / 2;
  return [
    [pipe.x, -40, PIPE_WIDTH, top + 40],
    [pipe.x - (CAP_WIDTH - PIPE_WIDTH) / 2, top - CAP_HEIGHT, CAP_WIDTH, CAP_HEIGHT],
    [pipe.x, bottom, PIPE_WIDTH, HEIGHT],
    [pipe.x - (CAP_WIDTH - PIPE_WIDTH) / 2, bottom, CAP_WIDTH, 26],
  ];
};

const updateGust = (dt) => {
  const g = s.gust;
  g.streaks.forEach((st) => {
    st.x -= 650 * dt;
    st.y += g.dir * 220 * dt;
  });
  g.streaks = g.streaks.filter((st) => st.x > -80);
  if (!g.state) {
    if (level() >= 2 && (g.next -= dt) <= 0) {
      g.state = 'warn';
      g.time = 1.3;
      g.dir = Math.random() > 0.5 ? 1 : -1;
      sfx.gust();
    }
    return 0;
  }
  g.time -= dt;
  if (g.state === 'warn' && g.time <= 0) {
    g.state = 'blow';
    g.time = 2.2;
  } else if (g.state === 'blow') {
    if (!reduced && Math.random() < dt * 30) g.streaks.push({ x: WIDTH + 20, y: rand(0, GROUND), len: rand(40, 100) });
    if (g.time <= 0) {
      g.state = null;
      g.next = rand(8, 14);
    }
    return g.dir * 300 * Math.sin((Math.PI * (2.2 - g.time)) / 2.2);
  }
  return 0;
};

const collect = (api, item) => {
  const labels = { spark: ['+2', 2, '#ffe08a'], log: ['+5', 5, '#ffb347'] };
  if (item.kind === 'shield') {
    s.shield = true;
    floaters.add('Bouclier', item.x, item.y - 10, { color: '#bfe6ff', size: 16, font: FONT });
    sfx.shield();
  } else {
    const [text, points, color] = labels[item.kind];
    api.ui.addScore(points);
    floaters.add(text, item.x, item.y - 10, { color, size: 16, font: FONT });
    if (item.kind === 'spark') sfx.spark();
    else sfx.log();
  }
  fx.emit({ x: item.x, y: item.y, count: 14, speed: [40, 150], life: [0.3, 0.7], size: [2, 4], color: item.kind === 'shield' ? ['#bfe6ff', '#fff'] : ['#ffe08a', '#fff3c4', '#ffb347'], shape: 'circle' });
};

const emitEmbers = (dt, v) => {
  s.trail -= dt;
  if (s.trail > 0) return;
  s.trail = 0.035;
  embers.emit({ x: s.x - 8, y: s.y + 12, count: 1, angle: [Math.PI * 0.8, Math.PI * 1.15], speed: [20, 70 + v * 0.2], life: [0.45, 0.95], size: [2, 4], color: ['#ffd27a', '#ff9d3d', '#ff6a1f'], gravity: -35, shape: 'circle' });
};

const update = (dt, api) => {
  clock += dt;
  s.flap = Math.max(0, s.flap - dt * 5);
  s.invuln = Math.max(0, s.invuln - dt);
  [embers, smoke, fx, floaters].forEach((p) => p.update(dt));

  if (s.dead) {
    s.dead -= dt;
    s.vy = Math.min(s.vy + GRAVITY * dt, 620);
    s.y = Math.min(s.y + s.vy * dt, GROUND - FLAME_RADIUS);
    world.update(dt, 20);
    if (s.dead <= 0) api.over(s.medal ? MEDAL_TITLES[s.medal.name] : 'La flamme s’éteint');
    return;
  }

  const v = speed();
  const wind = updateGust(dt);
  s.vy = Math.min(s.vy + (GRAVITY + wind) * dt, 560);
  s.y += s.vy * dt;
  if (s.y < FLAME_RADIUS + 4) {
    s.y = FLAME_RADIUS + 4;
    s.vy = Math.max(s.vy, 0);
  }

  s.nextX -= v * dt;
  s.pipes.forEach((p) => {
    p.x -= v * dt;
    if ((p.smokeTimer -= dt) <= 0) {
      p.smokeTimer = 0.16;
      const bottom = gapY(p) + p.gap / 2;
      smoke.emit({ x: p.x + PIPE_WIDTH / 2 + rand(-8, 8), y: bottom - 6, count: 1, angle: [Math.PI, Math.PI], speed: [v * 0.95, v * 1.05], life: [1.4, 2.2], size: [8, 16], color: 'rgba(205, 215, 240, 0.38)', gravity: -48, shape: 'circle' });
    }
    if (!p.passed && p.x + PIPE_WIDTH < s.x) {
      p.passed = true;
      s.passed += 1;
      api.ui.addScore(1);
      sfx.point();
    }
  });
  s.items.forEach((it) => {
    it.x -= v * dt;
  });
  s.pipes = s.pipes.filter((p) => p.x > -CAP_WIDTH);
  s.items = s.items.filter((it) => it.x > -30);
  while (s.nextX < WIDTH + 90) spawnPipe();

  if (level() > s.lastLevel) {
    s.lastLevel = level();
    floaters.add(`Niveau ${level()}`, WIDTH / 2, 190, { color: '#ffe08a', size: 24, life: 1.8, rise: 24, font: FONT });
    sfx.level();
    if (level() === 5) api.audio.playMusic(songs.lively);
  }

  s.items = s.items.filter((it) => {
    if (Math.hypot(it.x - s.x, it.y - s.y) > 24) return true;
    collect(api, it);
    return false;
  });

  emitEmbers(dt, v);

  if (s.y + FLAME_RADIUS >= GROUND) {
    s.y = GROUND - FLAME_RADIUS;
    if (!hit(api, 'ground')) s.vy = 0;
    return;
  }
  const crashed = s.pipes.some((p) => pipeBounds(p).some((rect) => overlapsRect(s.x, s.y, ...rect)));
  if (crashed) hit(api, 'pipe');
  world.update(dt, v, wind);
};

const idle = (dt, api) => {
  clock += dt;
  [embers, smoke, fx, floaters].forEach((p) => p.update(dt));
  world.update(dt, api.state === 'over' ? 30 : 38);
  if (api.state === 'paused') return;
  if (api.state === 'ready') {
    s.x = WIDTH / 2;
    s.y = 190 + Math.sin(clock * 1.8) * 12;
    s.vy = Math.cos(clock * 1.8) * 40;
    emitEmbers(dt, 0);
  }
};

const onAction = (action) => {
  if (action === 'action' || action === 'up' || action === 'tap') flap();
};

const drawPipe = (ctx, p) => {
  const top = gapY(p) - p.gap / 2;
  const bottom = gapY(p) + p.gap / 2;
  brick ??= ctx.createPattern(sprites.brick, 'repeat');
  const capX = -(CAP_WIDTH - PIPE_WIDTH) / 2;
  ctx.save();
  ctx.translate(p.x, top);
  ctx.fillStyle = brick;
  ctx.fillRect(0, -top - 40, PIPE_WIDTH, top + 40 - CAP_HEIGHT + 8);
  ctx.drawImage(sprites.capDown, capX, -CAP_HEIGHT);
  ctx.restore();
  ctx.save();
  ctx.translate(p.x, bottom);
  ctx.fillStyle = brick;
  ctx.fillRect(0, 26, PIPE_WIDTH, HEIGHT - bottom);
  ctx.drawImage(sprites.capUp, capX, -8);
  ctx.restore();
};

const drawItem = (ctx, it) => {
  const bob = Math.sin(clock * 3 + it.x * 0.05) * 4;
  const glow = ctx.createRadialGradient(it.x, it.y + bob, 1, it.x, it.y + bob, 30);
  const color = it.kind === 'shield' ? '150, 215, 255' : '255, 190, 80';
  glow.addColorStop(0, `rgba(${color}, 0.5)`);
  glow.addColorStop(1, `rgba(${color}, 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(it.x - 30, it.y + bob - 30, 60, 60);
  if (it.kind === 'spark') drawSprite(ctx, sprites.spark[Math.floor(clock * 6) % 2], it.x, it.y + bob, { rotation: Math.sin(clock * 2) * 0.3 });
  else if (it.kind === 'log') drawSprite(ctx, sprites.log, it.x, it.y + bob, { rotation: -0.25 });
  else {
    ctx.save();
    ctx.translate(it.x, it.y + bob);
    ctx.strokeStyle = 'rgba(190, 230, 255, 0.95)';
    ctx.fillStyle = 'rgba(150, 210, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillRect(-7, -8, 3, 3);
    ctx.restore();
  }
};

const drawFlame = (ctx, api) => {
  const x = s.x;
  const dead = s.dead > 0;
  const frame = [0, 1, 0, 2][Math.floor(clock * 12) % 4];
  const tilt = clamp(s.vy / 900, -0.4, 0.55);
  const stretch = 1 + s.flap * 0.22;
  const blink = s.invuln > 0 && Math.floor(clock * 14) % 2 === 0;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(x, s.y, 4, x, s.y, 110);
  halo.addColorStop(0, `rgba(255, 170, 70, ${dead ? 0.12 : 0.42})`);
  halo.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x - 110, s.y - 110, 220, 220);
  ctx.restore();

  ctx.save();
  ctx.translate(x, s.y);
  ctx.rotate(tilt);
  ctx.scale(1 / stretch, stretch);
  drawSprite(ctx, sprites.flame[frame], 0, -4, { alpha: blink ? 0.4 : dead ? 0.55 : 1 });
  ctx.restore();

  if (s.shield) {
    ctx.save();
    ctx.translate(x, s.y);
    const pulse = 1 + Math.sin(clock * 6) * 0.04;
    ctx.strokeStyle = 'rgba(190, 230, 255, 0.9)';
    ctx.fillStyle = 'rgba(150, 210, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 29 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.fillRect(-16, -18, 4, 4);
    ctx.restore();
  }
};

const drawGust = (ctx) => {
  const g = s.gust;
  ctx.save();
  ctx.strokeStyle = 'rgba(220, 235, 255, 0.4)';
  ctx.lineWidth = 2;
  g.streaks.forEach((st) => {
    ctx.beginPath();
    ctx.moveTo(st.x, st.y);
    ctx.lineTo(st.x + st.len, st.y - g.dir * st.len * 0.3);
    ctx.stroke();
  });
  if (g.state === 'warn' && Math.floor(clock * 6) % 2 === 0) {
    ctx.fillStyle = 'rgba(255, 224, 138, 0.9)';
    ctx.font = `800 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`BOURRASQUE ${g.dir > 0 ? '▼' : '▲'}`, WIDTH / 2, 150);
    ctx.font = `900 34px ${FONT}`;
    ctx.textAlign = 'right';
    const arrow = g.dir > 0 ? '▼' : '▲';
    [0, 1, 2].forEach((i) => {
      ctx.globalAlpha = 0.25 + i * 0.25;
      ctx.fillText(arrow, WIDTH - 12, HEIGHT / 2 + (g.dir > 0 ? i : -i) * 36);
    });
  }
  ctx.restore();
};

const drawScore = (ctx, api) => {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `900 64px ${FONT}`;
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(12, 16, 40, 0.8)';
  ctx.fillStyle = '#fff3d2';
  ctx.shadowColor = 'rgba(255, 150, 60, 0.7)';
  ctx.shadowBlur = 16;
  const text = String(Math.floor(api.ui.score));
  ctx.strokeText(text, WIDTH / 2, 100);
  ctx.fillText(text, WIDTH / 2, 100);
  ctx.restore();
};

const draw = (ctx, api, dt) => {
  world.drawBack(ctx);
  world.drawSnow(ctx, false);
  s.pipes.forEach((p) => drawPipe(ctx, p));
  smoke.draw(ctx);
  world.drawRoofs(ctx);
  s.items.forEach((it) => drawItem(ctx, it));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  embers.draw(ctx);
  ctx.restore();
  drawFlame(ctx, api);
  fx.draw(ctx);
  world.drawSnow(ctx, true);
  drawGust(ctx);
  floaters.draw(ctx);
  if (api.state !== 'ready') drawScore(ctx, api);
  if (api.state === 'over' && s.medal) drawMedal(ctx, WIDTH / 2, 190, s.medal, clock);
};

createGame({
  slug: 'envol',
  name: 'Envol',
  width: WIDTH,
  height: HEIGHT,
  tap: true,
  music: songs.calm,
  reset,
  update,
  idle,
  draw,
  onAction,
  onStart: () => flap(),
  onOver: () => sfx.gameOver(s.medal),
});
