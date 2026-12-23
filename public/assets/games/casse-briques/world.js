import { W, H, WALL_L, WALL_R, WALL_T, BRICK_W, BRICK_H, BRICK_STEP_X, BRICK_STEP_Y, BRICK_X0, BRICK_Y0, PADDLE_Y, PADDLE_H, BALL_R, CALM } from './config.js';
import { levelAt } from './levels.js';
import { BRICK_COLORS, CAPSULES } from './sprites.js';
import { lighten, darken } from './colors.js';
import { rand, clamp } from '../engine/fx.js';

const PADDLE_WIDTHS = { normal: 84, wide: 132, short: 54 };
const DROPS = [['multi', 3], ['wide', 3], ['laser', 2], ['slow', 2], ['fire', 1.5], ['life', 0.6], ['short', 2]];
const BASE_POINTS = { 2: 20, 3: 30, '*': 25 };
const MAX_LIVES = 5;

const pickDrop = () => {
  const total = DROPS.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = Math.random() * total;
  for (const [kind, weight] of DROPS) {
    roll -= weight;
    if (roll <= 0) return kind;
  }
  return 'multi';
};

export const createWorld = (events, fx) => {
  const world = {
    demo: false,
    level: 0,
    lives: 3,
    bricks: [],
    balls: [],
    capsules: [],
    bullets: [],
    paddle: { x: W / 2, target: W / 2, w: PADDLE_WIDTHS.normal },
    timers: { wide: 0, short: 0, laser: 0, slow: 0, fire: 0 },
    combo: 0,
    boost: 0,
    phase: 'play',
    phaseTime: 0,
    banner: 0,
    time: 0,
    levelName: '',
    fireCooldown: 0,
    wallCooldown: 0,
    gameOver: false,
  };
  let demoWait = 0;

  const baseSpeed = () => 300 + 12 * Math.min(world.level, 8);
  const speed = () => baseSpeed() * (1 + world.boost) * (world.timers.slow > 0 ? 0.72 : 1);
  const remaining = () => world.bricks.filter((b) => b.alive && b.type !== '#').length;
  const stuck = () => world.balls.filter((b) => b.stuck);

  const newBall = (extra = {}) => ({ x: world.paddle.x, y: PADDLE_Y - BALL_R - 1, vx: 0, vy: 0, stuck: true, offset: 0, trail: [], ...extra });

  const spawnStuck = () => {
    world.balls = [newBall()];
    world.combo = 0;
  };

  const loadLevel = (index) => {
    const { name, rows } = levelAt(index);
    world.level = index;
    world.levelName = name;
    world.bricks = [];
    rows.forEach((row, r) =>
      [...row].forEach((char, c) => {
        if (char === '.') return;
        const hp = char === '2' ? 2 : char === '3' ? 3 : char === '#' ? Infinity : 1;
        world.bricks.push({
          x: BRICK_X0 + c * BRICK_STEP_X,
          y: BRICK_Y0 + r * BRICK_STEP_Y,
          w: BRICK_W,
          h: BRICK_H,
          type: char,
          hp,
          maxHp: hp,
          alive: true,
          row: rows.length - 1 - r,
          delay: r * 0.07 + c * 0.012,
          appear: 0,
          flash: 0,
          fuse: 0,
        });
      }),
    );
    world.capsules = [];
    world.bullets = [];
    Object.keys(world.timers).forEach((key) => (world.timers[key] = 0));
    world.boost = 0;
    world.phase = 'play';
    world.phaseTime = 0;
    world.banner = 2.4;
    world.paddle.w = PADDLE_WIDTHS.normal;
    spawnStuck();
    events.level(index);
  };

  const launch = () => {
    const balls = stuck();
    if (!balls.length) return false;
    balls.forEach((ball) => {
      const angle = clamp(ball.offset / 60, -0.5, 0.5) + rand(-0.18, 0.18);
      const sp = speed();
      ball.vx = Math.sin(angle) * sp;
      ball.vy = -Math.cos(angle) * sp;
      ball.stuck = false;
    });
    events.launch();
    return true;
  };

  const fire = () => {
    if (world.timers.laser <= 0 || world.fireCooldown > 0 || stuck().length) return false;
    world.fireCooldown = 0.22;
    const p = world.paddle;
    [-1, 1].forEach((side) => world.bullets.push({ x: p.x + side * (p.w / 2 - 8), y: PADDLE_Y - 8 }));
    events.laser();
    return true;
  };

  const brickCenter = (b) => [b.x + b.w / 2, b.y + b.h / 2];

  const burst = (b, count = 14, power = 1) => {
    const [cx, cy] = brickCenter(b);
    const base = BRICK_COLORS[b.type];
    fx.particles.emit({
      x: cx,
      y: cy,
      count: CALM ? Math.ceil(count / 3) : count,
      speed: [50, 220 * power],
      life: [0.4, 0.9],
      size: [2, 5],
      color: [base, lighten(base, 0.5), darken(base, 0.3)],
      gravity: 520,
      drag: 0.4,
    });
  };

  const destroy = (b, { drop = true } = {}) => {
    if (!b.alive) return;
    b.alive = false;
    const [cx, cy] = brickCenter(b);
    world.combo += 1;
    world.boost = Math.min(0.45, world.boost + 0.008);
    const base = BASE_POINTS[b.type] ?? 10;
    const points = Math.round(base * (1 + Math.floor(world.combo / 3) * 0.5));
    events.score(points);
    fx.floaters.add(`+${points}`, cx, cy, { color: lighten(BRICK_COLORS[b.type], 0.4), size: 13 });
    if (world.combo >= 5 && world.combo % 5 === 0) {
      fx.floaters.add(`COMBO ×${world.combo}`, clamp(cx, 70, W - 70), cy - 18, { color: '#ffd23f', size: 17, life: 1.2, rise: 50 });
      events.combo(world.combo);
    }
    if (b.type === '*') {
      burst(b, 40, 1.8);
      fx.particles.emit({ x: cx, y: cy, count: CALM ? 6 : 24, speed: [30, 160], life: [0.3, 0.7], size: [4, 9], color: ['#fff3a0', '#ff9a3c', '#ff4630'], drag: 2, shape: 'circle' });
      events.explode();
      world.bricks.forEach((n) => {
        if (!n.alive || n.type === '#' || n.fuse > 0) return;
        const [nx, ny] = brickCenter(n);
        if (Math.abs(nx - cx) <= BRICK_STEP_X * 1.1 && Math.abs(ny - cy) <= BRICK_STEP_Y * 1.1) n.fuse = 0.09;
      });
    } else {
      burst(b);
      events.brick(b.row);
    }
    if (drop && !world.demo && world.capsules.length < 4 && Math.random() < 0.14) world.capsules.push({ x: cx, y: cy, kind: pickDrop() });
  };

  const damage = (b, amount = 1) => {
    if (b.type === '#') {
      events.metal();
      return false;
    }
    b.hp -= amount;
    b.flash = 0.14;
    if (b.hp <= 0) destroy(b);
    else {
      burst(b, 5, 0.6);
      events.crack(b.row);
    }
    return true;
  };

  const speedFix = (ball) => {
    const sp = Math.hypot(ball.vx, ball.vy) || 1;
    const minY = sp * 0.26;
    if (Math.abs(ball.vy) < minY) {
      ball.vy = (ball.vy < 0 ? -1 : 1) * minY;
      const vx = Math.sqrt(Math.max(0, sp * sp - minY * minY));
      ball.vx = (ball.vx < 0 ? -1 : 1) * vx;
    }
  };

  const hitPaddle = (ball, py) => {
    const p = world.paddle;
    const half = p.w / 2;
    if (ball.vy <= 0 || ball.y + BALL_R < PADDLE_Y || py + BALL_R > PADDLE_Y + 8) return;
    if (ball.y - BALL_R > PADDLE_Y + PADDLE_H || Math.abs(ball.x - p.x) > half + BALL_R) return;
    const rel = clamp((ball.x - p.x) / (half + BALL_R), -1, 1);
    const angle = rel * 1.12;
    const sp = Math.hypot(ball.vx, ball.vy);
    ball.vx = Math.sin(angle) * sp;
    ball.vy = -Math.cos(angle) * sp;
    ball.y = PADDLE_Y - BALL_R;
    world.combo = 0;
    events.paddle();
    fx.particles.emit({ x: ball.x, y: PADDLE_Y, count: CALM ? 2 : 6, speed: [30, 120], angle: [-Math.PI, 0], life: [0.2, 0.45], size: [1.5, 3], color: ['#ffffff', '#ff9ae0'], gravity: 300 });
  };

  const hitBricks = (ball, px, py) => {
    const fire = world.timers.fire > 0;
    for (const b of world.bricks) {
      if (!b.alive || b.appear < 0.7) continue;
      const cx = clamp(ball.x, b.x, b.x + b.w);
      const cy = clamp(ball.y, b.y, b.y + b.h);
      const dx = ball.x - cx;
      const dy = ball.y - cy;
      if (dx * dx + dy * dy > BALL_R * BALL_R) continue;
      const solid = b.type === '#';
      damage(b, fire ? 3 : 1);
      if (fire && !solid) continue;
      let flipX;
      if (dx !== 0 && dy !== 0) flipX = Math.abs(dx) > Math.abs(dy);
      else if (dx !== 0) flipX = true;
      else if (dy !== 0) flipX = false;
      else flipX = px < b.x || px > b.x + b.w;
      if (flipX) {
        ball.vx = Math.abs(ball.vx) * (ball.x < b.x + b.w / 2 ? -1 : 1);
        ball.x = ball.x < b.x + b.w / 2 ? b.x - BALL_R - 0.1 : b.x + b.w + BALL_R + 0.1;
      } else {
        ball.vy = Math.abs(ball.vy) * (ball.y < b.y + b.h / 2 ? -1 : 1);
        ball.y = ball.y < b.y + b.h / 2 ? b.y - BALL_R - 0.1 : b.y + b.h + BALL_R + 0.1;
      }
      speedFix(ball);
      return;
    }
  };

  const advance = (ball, h) => {
    const px = ball.x;
    const py = ball.y;
    ball.x += ball.vx * h;
    ball.y += ball.vy * h;
    if (ball.x < WALL_L + BALL_R) {
      ball.x = WALL_L + BALL_R;
      ball.vx = Math.abs(ball.vx);
      wallSound();
    } else if (ball.x > WALL_R - BALL_R) {
      ball.x = WALL_R - BALL_R;
      ball.vx = -Math.abs(ball.vx);
      wallSound();
    }
    if (ball.y < WALL_T + BALL_R) {
      ball.y = WALL_T + BALL_R;
      ball.vy = Math.abs(ball.vy);
      wallSound();
    }
    hitPaddle(ball, py);
    hitBricks(ball, px, py);
  };

  const wallSound = () => {
    if (world.wallCooldown > 0) return;
    world.wallCooldown = 0.05;
    events.wall();
  };

  const updateBall = (ball, dt) => {
    if (ball.stuck) {
      ball.offset = clamp(ball.offset, -world.paddle.w / 2 + 8, world.paddle.w / 2 - 8);
      ball.x = world.paddle.x + ball.offset;
      ball.y = PADDLE_Y - BALL_R - 1;
      return;
    }
    const target = speed();
    const current = Math.hypot(ball.vx, ball.vy) || target;
    const k = 1 + (target / current - 1) * Math.min(1, dt * 5);
    ball.vx *= k;
    ball.vy *= k;
    const steps = Math.max(1, Math.ceil((target * dt) / 3));
    for (let i = 0; i < steps; i++) advance(ball, dt / steps);
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 16) ball.trail.shift();
    if (ball.y > H + 20) ball.dead = true;
  };

  const applyCapsule = (kind) => {
    const t = world.timers;
    const { x, y } = { x: world.paddle.x, y: PADDLE_Y - 24 };
    fx.floaters.add(CAPSULES[kind].name, clamp(x, 80, W - 80), y, { color: CAPSULES[kind].color === '#7a1f2e' ? '#ff6a7a' : CAPSULES[kind].color, size: 14, life: 1.3, rise: 40 });
    if (kind === 'short') events.malus();
    else if (kind === 'life') events.life();
    else events.powerup();
    if (kind === 'multi') {
      if (stuck().length) launch();
      const sources = world.balls.filter((b) => !b.stuck).slice(0, 2);
      sources.forEach((src) =>
        [-0.4, 0.4].forEach((turn) => {
          const sp = Math.hypot(src.vx, src.vy);
          const angle = Math.atan2(src.vy, src.vx) + turn;
          world.balls.push(newBall({ x: src.x, y: src.y, vx: Math.cos(angle) * sp, vy: Math.sin(angle) * sp, stuck: false }));
        }),
      );
    } else if (kind === 'wide') {
      t.wide = 14;
      t.short = 0;
    } else if (kind === 'short') {
      t.short = 10;
      t.wide = 0;
    } else if (kind === 'laser') t.laser = 14;
    else if (kind === 'slow') t.slow = 10;
    else if (kind === 'fire') t.fire = 8;
    else if (kind === 'life') world.lives = Math.min(MAX_LIVES, world.lives + 1);
  };

  const loseLife = () => {
    if (world.demo) {
      spawnStuck();
      demoWait = 0.5;
      return;
    }
    world.lives -= 1;
    world.boost *= 0.4;
    world.capsules = [];
    world.bullets = [];
    Object.keys(world.timers).forEach((key) => (world.timers[key] = 0));
    events.lifeLost();
    if (world.lives <= 0) {
      world.gameOver = true;
      events.over();
      return;
    }
    spawnStuck();
  };

  const updateBricks = (dt) => {
    world.bricks.forEach((b) => {
      b.delay -= dt;
      if (b.delay <= 0 && b.appear < 1) b.appear = Math.min(1, b.appear + dt / 0.35);
      if (b.flash > 0) b.flash -= dt;
      if (b.fuse > 0) {
        b.fuse -= dt;
        if (b.fuse <= 0 && b.alive) destroy(b, { drop: false });
      }
    });
  };

  const updateBullets = (dt) => {
    world.bullets.forEach((bullet) => {
      bullet.y -= 660 * dt;
      const hit = world.bricks.find((b) => b.alive && b.appear >= 0.7 && bullet.x >= b.x && bullet.x <= b.x + b.w && bullet.y >= b.y && bullet.y <= b.y + b.h);
      if (hit) {
        damage(hit, 1);
        fx.particles.emit({ x: bullet.x, y: bullet.y, count: 4, speed: [30, 120], life: [0.15, 0.3], size: [1.5, 3], color: ['#ff9ae0', '#fff'] });
        bullet.dead = true;
      }
      if (bullet.y < WALL_T) bullet.dead = true;
    });
    world.bullets = world.bullets.filter((b) => !b.dead);
  };

  const updateCapsules = (dt) => {
    const p = world.paddle;
    world.capsules.forEach((c) => {
      c.y += 120 * dt;
      if (c.y + 8 >= PADDLE_Y && c.y - 8 <= PADDLE_Y + PADDLE_H && Math.abs(c.x - p.x) <= p.w / 2 + 16) {
        c.dead = true;
        applyCapsule(c.kind);
      } else if (c.y > H + 20) c.dead = true;
    });
    world.capsules = world.capsules.filter((c) => !c.dead);
  };

  const updatePaddle = (dt) => {
    const p = world.paddle;
    const t = world.timers;
    const targetW = t.wide > 0 ? PADDLE_WIDTHS.wide : t.short > 0 ? PADDLE_WIDTHS.short : PADDLE_WIDTHS.normal;
    p.w += (targetW - p.w) * Math.min(1, dt * 10);
    const min = WALL_L + p.w / 2;
    const max = WALL_R - p.w / 2;
    p.target = clamp(p.target, min, max);
    p.x += (p.target - p.x) * Math.min(1, dt * 28);
    p.x = clamp(p.x, min, max);
  };

  return {
    world,
    launchOrFire: () => launch() || fire(),
    fire,
    launch,
    nudge(dx) {
      world.paddle.target += dx;
    },
    moveTo(x) {
      world.paddle.target = x;
    },
    newGame() {
      world.demo = false;
      world.gameOver = false;
      world.lives = 3;
      world.combo = 0;
      world.paddle.x = world.paddle.target = W / 2;
      loadLevel(0);
    },
    startDemo() {
      world.demo = true;
      world.gameOver = false;
      world.paddle.x = world.paddle.target = W / 2;
      loadLevel(1);
      world.banner = 0;
      demoWait = 0.8;
    },
    update(dt) {
      world.time += dt;
      world.wallCooldown -= dt;
      world.fireCooldown -= dt;
      world.banner = Math.max(0, world.banner - dt);
      Object.keys(world.timers).forEach((key) => (world.timers[key] = Math.max(0, world.timers[key] - dt)));
      if (world.demo) {
        const ball = world.balls.find((b) => !b.stuck) ?? world.balls[0];
        if (ball) world.paddle.target = ball.x + Math.sin(world.time * 1.1) * world.paddle.w * 0.3;
        if (ball?.stuck && (demoWait -= dt) <= 0) launch();
        if (!remaining()) loadLevel(world.level === 1 ? 3 : 1);
      }
      updatePaddle(dt);
      updateBricks(dt);
      if (world.phase === 'clear') {
        world.phaseTime += dt;
        if (world.phaseTime > 2.6) loadLevel(world.level + 1);
        return;
      }
      world.balls.forEach((ball) => updateBall(ball, dt));
      world.balls = world.balls.filter((b) => !b.dead);
      updateBullets(dt);
      updateCapsules(dt);
      if (!world.balls.length) loseLife();
      if (!world.demo && world.phase === 'play' && !remaining() && !world.gameOver) {
        world.phase = 'clear';
        world.phaseTime = 0;
        world.balls = [];
        world.bullets = [];
        world.capsules = [];
        const bonus = 200 + world.lives * 100 + world.level * 50;
        events.score(bonus);
        events.levelClear(bonus);
      }
    },
  };
};
