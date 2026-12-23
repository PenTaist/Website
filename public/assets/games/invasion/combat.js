import { W, H, PLAYER_Y, PALETTE } from './config.js';
import { rand, randInt } from '../engine/fx.js';
import { S } from './state.js';
import { sfx } from './sfx.js';
import { dropBonus, maybeDrop } from './bonus.js';
import { explode, sparks, popText, shake, flash, aberrate } from './effects.js';

const POINTS = { scout: 10, diver: 30, gunner: 60 };
const BLASTS = {
  scout: ['#ff4fa3', '#ffc2e3', '#fff27a'],
  diver: ['#ff8a3d', '#fff27a', '#ffffff'],
  gunner: ['#a78bfa', '#7df9ff', '#ff3b6b'],
};

export const multiplier = () => 1 + Math.min(7, Math.floor(S.combo / 3));

export const award = (points, x, y) => {
  S.combo += 1;
  S.comboTime = 2.4;
  const mult = multiplier();
  const gain = points * mult;
  S.api.ui.addScore(gain);
  popText(mult > 1 ? `+${gain} ×${mult}` : `+${gain}`, x, y - 8, mult > 1 ? PALETTE.gold : '#ffffff', 12 + Math.min(mult, 4));
  if (S.combo % 3 === 0) sfx.combo(mult);
};

export const endGame = (title, reason) => {
  S.api.over(title, `${reason} · Vague ${S.wave} · Score : ${Math.floor(S.api.ui.score).toLocaleString('fr-FR')}`);
};

export const damageHull = (amount, loud = true) => {
  S.hull = Math.max(0, S.hull - amount);
  S.hullFlash = 0.4;
  if (loud) {
    shake(5, 0.3);
    flash(PALETTE.red, 0.2);
    sfx.hull();
  }
  if (S.hull <= 0) endGame('Station détruite', 'La station orbitale est tombée');
};

export const hurtPlayer = () => {
  const p = S.player;
  if (p.invuln > 0) return;
  p.lives -= 1;
  p.double = 0;
  p.rapid = 0;
  S.combo = 0;
  explode(p.x, p.y, 1.8, ['#7dd3fc', '#ffffff', '#ffb347', '#ff6a3d']);
  sfx.playerHit();
  shake(9, 0.5);
  flash('#ffffff', 0.25);
  aberrate(4);
  if (p.lives <= 0) {
    endGame('Vaisseau perdu', 'Plus aucune vie');
    return;
  }
  p.invuln = 2.4;
  p.x = W / 2;
  S.eBullets = [];
};

export const killEnemy = (e) => {
  if (e.dead) return;
  e.dead = true;
  explode(e.x, e.y, e.type === 'gunner' ? 1.3 : 1, BLASTS[e.type]);
  sfx.boom(false);
  shake(2, 0.12);
  aberrate(1.2);
  award(POINTS[e.type], e.x, e.y);
  maybeDrop(e.x, e.y, e.type === 'gunner' ? 0.16 : 0.08);
};

export const damageEnemy = (e, dmg = 1) => {
  e.hp -= dmg;
  if (e.hp <= 0) return killEnemy(e);
  e.flash = 0.08;
  sfx.hit();
  sparks(e.x, e.y + e.h / 2, '#ffffff', 5);
};

export const damageBoss = (dmg = 1) => {
  const b = S.boss;
  if (!b || b.dying) return;
  b.hp -= dmg;
  b.flash = 0.06;
  sfx.hit();
  sparks(b.x + rand(-30, 30), b.y + 20, '#ffffff', 4);
  if (b.hp > 0) return;
  b.dying = 2;
  S.eBullets = [];
  sfx.bossDown();
  shake(10, 1.8);
  flash('#ffffff', 0.4);
};

export const killUfo = () => {
  const u = S.ufo;
  u.dead = true;
  explode(u.x, u.y, 1.6, ['#d946ef', '#7df9ff', '#fff27a']);
  sfx.boom(true);
  shake(5, 0.3);
  aberrate(2);
  award([100, 150, 300][randInt(0, 2)] * 1, u.x, u.y);
  dropBonus(u.x, u.y);
};

const collideShots = () => {
  S.pBullets.forEach((b) => {
    const e = S.enemies.find((en) => !en.dead && Math.abs(b.x - en.x) < en.w / 2 + 2 && Math.abs(b.y - en.y) < en.h / 2 + 6);
    if (e) {
      b.dead = true;
      damageEnemy(e);
      return;
    }
    const boss = S.boss;
    if (boss && !boss.dying && boss.entered && Math.abs(b.x - boss.x) < 44 && Math.abs(b.y - boss.y) < 28) {
      b.dead = true;
      damageBoss();
      return;
    }
    const u = S.ufo;
    if (u && !u.dead && Math.abs(b.x - u.x) < 28 && Math.abs(b.y - u.y) < 14) {
      b.dead = true;
      u.hp -= 1;
      if (u.hp <= 0) killUfo();
      else sfx.hit();
    }
  });
};

export const updateBullets = (dt) => {
  const p = S.player;
  S.pBullets.forEach((b) => (b.y += b.vy * dt));
  collideShots();
  S.pBullets = S.pBullets.filter((b) => !b.dead && b.y > -20);

  let hit = false;
  S.eBullets.forEach((b) => {
    const prevY = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.t += dt;
    if (b.y > H + 10 || b.y < -30 || b.x < -20 || b.x > W + 20) {
      b.dead = true;
      return;
    }
    if (b.vy > 0 && S.shields.hitSegment(b.x, prevY, b.y)) {
      b.dead = true;
      sparks(b.x, b.y, '#ffb347', 4);
      sfx.shieldHit();
      return;
    }
    if (Math.abs(b.x - p.x) < 13 && Math.abs(b.y - p.y) < 15) {
      b.dead = true;
      if (p.shield > 0) {
        sparks(b.x, b.y, '#8ab4ff', 8);
        sfx.absorb();
      } else if (p.invuln <= 0) hit = true;
      return;
    }
    if (b.y > PLAYER_Y + 56) {
      b.dead = true;
      sparks(b.x, b.y, '#ff8a3d', 5);
      if (!b.boss) damageHull(1.2, false);
    }
  });
  S.eBullets = S.eBullets.filter((b) => !b.dead);
  if (hit) hurtPlayer();
  S.comboTime -= dt;
  if (S.comboTime <= 0) S.combo = 0;
  S.hullFlash = Math.max(0, S.hullFlash - dt);
  S.aberration = Math.max(0, S.aberration - dt * 9);
};
