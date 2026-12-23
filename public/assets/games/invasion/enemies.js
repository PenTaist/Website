import { W, H, SHIELD_Y } from './config.js';
import { rand, lerp, clamp, ease } from '../engine/fx.js';
import { S } from './state.js';
import { sizes } from './sprites.js';
import { sfx } from './sfx.js';
import { explode, shake, flash, popText, trail, aberrate } from './effects.js';
import { damageHull, hurtPlayer, killEnemy, award, endGame } from './combat.js';
import { dropBonus } from './bonus.js';
import { LAYOUTS, typeFor } from './layouts.js';

const TELEGRAPH = 0.7;
const BOSS_PATTERNS = [['fan', 'rain'], ['fan', 'spiral', 'rain'], ['spiral', 'fan', 'rain', 'spiral']];

const createEnemy = (type, slot) => ({
  type,
  sx: slot.x,
  sy: slot.y,
  x: W / 2 + slot.x,
  y: -100,
  ...sizes[type],
  hp: type === 'gunner' ? 3 + Math.floor(S.wave / 8) : 1,
  state: 'form',
  t: 0,
  phase: rand(0, 6.28),
  flash: 0,
  shootCd: rand(1.8, 5.5),
  diveCd: rand(5, 11),
  burst: 0,
  burstT: 0,
});

const difficulty = () => 1 + S.wave * 0.12;

const fire = (x, y, angle, speed, boss = false) => {
  if (S.eBullets.length > (boss ? 170 : 7 + S.wave)) return;
  S.eBullets.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, t: 0, boss });
};

const aimAt = (x, y) => Math.atan2(S.player.y - y, S.player.x - x);

export const spawnWave = (wave) => {
  S.wave = wave;
  S.phase = 'intro';
  S.phaseTime = 0;
  S.enemies = [];
  S.boss = null;
  S.eBullets = [];
  S.ufo = null;
  S.ufoTimer = rand(14, 24);
  const F = S.formation;
  Object.assign(F, { x: W / 2, y: -240, dir: Math.random() < 0.5 ? -1 : 1, t: 0, amp: 0 });
  if (wave % 5 === 0) {
    const max = 50 + wave * 8;
    S.boss = { x: W / 2, y: -70, targetY: 108, w: 84, h: 48, hp: max, max, flash: 0, t: 0, ph: 0, pat: 'rest', patT: 1.2, step: 0, tick: 0, a: 0, entered: false, dying: 0 };
    return;
  }
  const layout = LAYOUTS[(wave - 1) % LAYOUTS.length];
  F.mode = layout.mode;
  layout.build().forEach((slot) => S.enemies.push(createEnemy(typeFor(wave, slot), slot)));
  F.total = S.enemies.length;
};

const moveFormation = (dt) => {
  const F = S.formation;
  const members = S.enemies.filter((e) => e.state === 'form');
  if (!members.length) return;
  const minX = Math.min(...members.map((e) => e.sx)) - 18;
  const maxX = Math.max(...members.map((e) => e.sx)) + 18;
  const remaining = 1 - S.enemies.length / F.total;
  const speed = (26 + S.wave * 3.2) * (1 + remaining * 1.8);
  if (F.mode === 'march') {
    F.x += F.dir * speed * dt;
    if (F.x + maxX > W - 8 && F.dir > 0) {
      F.x = W - 8 - maxX;
      F.dir = -1;
      F.y += 14;
    } else if (F.x + minX < 8 && F.dir < 0) {
      F.x = 8 - minX;
      F.dir = 1;
      F.y += 14;
    }
  } else {
    F.amp = Math.max(0, W / 2 - 8 - Math.max(Math.abs(minX), Math.abs(maxX)));
    F.x = W / 2 + Math.sin(F.t * (0.7 + remaining * 0.8)) * F.amp;
    F.y += (5 + S.wave * 0.5) * (1 + remaining) * dt;
  }
};

const hasEnemyBelow = (e) => S.enemies.some((o) => o !== e && o.state === 'form' && Math.abs(o.x - e.x) < 24 && o.y > e.y);

const updateEnemy = (e, dt, playing) => {
  const F = S.formation;
  const p = S.player;
  e.t += dt;
  e.flash = Math.max(0, e.flash - dt);

  if (e.state === 'form') {
    e.x = F.x + e.sx;
    e.y = F.y + e.sy + Math.sin(F.t * 2 + e.phase) * 3;
    if (!playing) return;
    e.shootCd -= dt;
    if (e.type === 'scout' && e.shootCd <= 0) {
      e.shootCd = rand(2.5, 6.5) / difficulty();
      if (!hasEnemyBelow(e)) {
        fire(e.x, e.y + 12, Math.PI / 2, 170 + S.wave * 6);
        sfx.enemyShoot();
      }
    }
    if (e.type === 'gunner' && e.shootCd <= 0 && !e.burst) {
      e.burst = 3;
      e.burstT = 0;
    }
    if (e.burst) {
      e.burstT -= dt;
      if (e.burstT <= 0) {
        fire(e.x, e.y + 12, aimAt(e.x, e.y) + rand(-0.1, 0.1), 200 + S.wave * 5);
        sfx.burst();
        e.burst -= 1;
        e.burstT = 0.14;
        if (!e.burst) e.shootCd = rand(3.5, 7) / difficulty();
      }
    }
    if (e.type === 'diver') {
      e.diveCd -= dt;
      const diving = S.enemies.filter((o) => o.state === 'dive' || o.state === 'tele').length;
      if (e.diveCd <= 0 && diving < 1 + Math.floor(S.wave / 3)) {
        e.state = 'tele';
        e.t = 0;
      }
    }
    if (e.y + e.h / 2 > SHIELD_Y + 44) endGame('Invasion réussie', 'Les drones ont atteint la station');
    return;
  }

  if (e.state === 'tele') {
    e.x = F.x + e.sx + Math.sin(e.t * 80) * 2;
    e.y = F.y + e.sy;
    if (e.t >= TELEGRAPH) {
      Object.assign(e, { state: 'dive', t: 0, x0: e.x, y0: e.y, tx: clamp(p.x + rand(-50, 50), 30, W - 30), vy: 190 + S.wave * 7, shot: false });
      sfx.dive();
    }
    return;
  }

  if (e.state === 'dive') {
    e.y += e.vy * dt;
    const k = clamp((e.y - e.y0) / (H - e.y0), 0, 1);
    e.x = lerp(e.x0, e.tx, ease.inOut(k)) + Math.sin(e.t * 6) * 34 * (1 - k);
    trail(e.x, e.y - 8, '#ffb347');
    if (!e.shot && k > 0.3) {
      e.shot = true;
      fire(e.x, e.y + 10, aimAt(e.x, e.y), 210);
      sfx.enemyShoot();
    }
    if (e.y + e.h / 2 > SHIELD_Y) S.shields.erodeRect(e.x - e.w / 2, e.y - e.h / 2, e.w, e.h);
    if (Math.abs(e.x - p.x) < 22 && Math.abs(e.y - p.y) < 22) {
      if (p.shield <= 0) hurtPlayer();
      killEnemy(e);
    } else if (e.y > H + 10) {
      damageHull(10);
      Object.assign(e, { state: 'return', x: F.x + e.sx, y: -30 });
    }
    return;
  }

  if (e.state === 'return') {
    const tx = F.x + e.sx;
    const ty = F.y + e.sy;
    const dist = Math.hypot(tx - e.x, ty - e.y);
    if (dist < 8) Object.assign(e, { state: 'form', diveCd: rand(6, 12) });
    else {
      const step = Math.min(dist, 220 * dt);
      e.x += ((tx - e.x) / dist) * step;
      e.y += ((ty - e.y) / dist) * step;
    }
  }
};

export const updateEnemies = (dt) => {
  const F = S.formation;
  F.t += dt;
  if (S.phase === 'intro' && !S.boss) {
    const k = clamp(S.phaseTime / 1.8, 0, 1);
    F.y = lerp(-240, 66, ease.outCubic(k));
    if (k >= 1) S.phase = 'play';
  }
  const playing = S.phase === 'play';
  if (playing || S.phase === 'intro') {
    if (playing) moveFormation(dt);
    S.enemies.forEach((e) => updateEnemy(e, dt, playing));
  }
  S.enemies = S.enemies.filter((e) => !e.dead);
};

const bossPatterns = {
  fan(b) {
    b.tick = Math.max(0.55, 1.05 - b.ph * 0.2);
    const n = 5 + b.ph * 2;
    const base = aimAt(b.x, b.y + 24);
    for (let i = 0; i < n; i++) fire(b.x, b.y + 24, base + (i - (n - 1) / 2) * 0.17, 175 + b.ph * 15, true);
    sfx.burst();
  },
  spiral(b) {
    b.tick = 0.075;
    b.a += 0.38;
    const arms = b.ph === 2 ? 3 : 2;
    for (let i = 0; i < arms; i++) fire(b.x, b.y + 16, b.a + (i * Math.PI * 2) / arms, 140 + b.ph * 10, true);
    if (Math.round(b.a / 0.38) % 4 === 0) sfx.enemyShoot();
  },
  rain(b) {
    b.tick = 0.13 - b.ph * 0.02;
    fire(rand(16, W - 16), b.y + 30, Math.PI / 2, 210, true);
  },
};

export const updateBoss = (dt) => {
  const b = S.boss;
  if (!b) return;
  b.t += dt;
  b.flash = Math.max(0, b.flash - dt);
  if (!b.entered) {
    b.y += 70 * dt;
    if (b.y >= b.targetY) {
      b.y = b.targetY;
      b.entered = true;
      S.phase = 'play';
    }
    return;
  }
  if (b.dying > 0) {
    b.dying -= dt;
    if (Math.random() < dt * 14) {
      explode(b.x + rand(-42, 42), b.y + rand(-24, 24), 1.3);
      sfx.boom(false);
    }
    if (b.dying <= 0) {
      explode(b.x, b.y, 3.5, ['#fff27a', '#ff4d6d', '#a78bfa', '#ffffff']);
      aberrate(5);
      award(1500 + S.wave * 100, b.x, b.y);
      dropBonus(b.x - 20, b.y, 'life');
      dropBonus(b.x + 20, b.y, 'shield');
      S.boss = null;
    }
    return;
  }
  b.x = W / 2 + Math.sin(b.t * 0.8) * 130;
  const ratio = b.hp / b.max;
  const ph = ratio > 0.66 ? 0 : ratio > 0.33 ? 1 : 2;
  if (ph !== b.ph) {
    b.ph = ph;
    b.step = 0;
    b.pat = 'rest';
    b.patT = 1.2;
    S.eBullets = [];
    popText(`PHASE ${ph + 1}`, b.x, b.y + 50, '#ff4d6d', 18);
    shake(6, 0.4);
    flash('#ff4d6d', 0.2);
  }
  b.patT -= dt;
  if (b.patT <= 0) {
    if (b.pat === 'rest') {
      const seq = BOSS_PATTERNS[b.ph];
      b.pat = seq[b.step++ % seq.length];
      b.patT = 3.2;
      b.tick = 0;
    } else {
      b.pat = 'rest';
      b.patT = 0.9;
    }
  }
  if (b.pat !== 'rest') {
    b.tick -= dt;
    if (b.tick <= 0) bossPatterns[b.pat](b);
  }
};

export const updateUfo = (dt) => {
  if (!S.ufo && S.phase === 'play' && !S.boss) {
    S.ufoTimer -= dt;
    if (S.ufoTimer <= 0) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      S.ufo = { x: dir > 0 ? -40 : W + 40, y: 46, vx: 95 * dir, hp: 2, t: 0, snd: 0, n: 0, dead: false };
      S.ufoTimer = rand(18, 30);
    }
  }
  const u = S.ufo;
  if (!u) return;
  u.x += u.vx * dt;
  u.t += dt;
  u.snd -= dt;
  if (u.snd <= 0) {
    sfx.ufo(u.n++);
    u.snd = 0.22;
  }
  if (u.dead || u.x < -60 || u.x > W + 60) S.ufo = null;
};
