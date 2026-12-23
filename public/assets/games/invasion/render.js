import { W } from './config.js';
import { drawSprite } from '../engine/sprites.js';
import { S } from './state.js';
import { art } from './sprites.js';

const pick = (set, flashing, index) => (flashing ? set.flash : set.frames)[index];

export const drawEnemies = (ctx) => {
  S.enemies.forEach((e) => {
    const rate = e.state === 'dive' ? 10 : 3;
    const frame = Math.floor(S.time * rate + e.phase) & 1;
    drawSprite(ctx, pick(art[e.type], e.flash > 0, frame), Math.round(e.x), Math.round(e.y));
    if (e.state === 'tele' && Math.floor(e.t * 14) % 2) {
      ctx.fillStyle = '#ff4d6d';
      ctx.font = '800 14px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('!', e.x, e.y - 18);
    }
  });
};

export const drawBoss = (ctx) => {
  const b = S.boss;
  if (!b) return;
  const jitter = b.dying > 0 ? (Math.random() - 0.5) * 6 : 0;
  const frame = Math.floor(b.t * 4) & 1;
  drawSprite(ctx, pick(art.boss, b.flash > 0 || (b.dying > 0 && Math.random() < 0.3), frame), Math.round(b.x + jitter), Math.round(b.y));
  if (!b.entered) return;
  const w = 280;
  const x = (W - w) / 2;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x, 38, w, 7);
  ctx.fillStyle = b.ph === 2 ? '#ff4d6d' : b.ph === 1 ? '#ff8a3d' : '#ffd36b';
  ctx.fillRect(x, 38, w * Math.max(0, b.hp / b.max), 7);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.strokeRect(x - 0.5, 37.5, w + 1, 8);
};

export const drawUfo = (ctx) => {
  const u = S.ufo;
  if (!u) return;
  const frame = Math.floor(u.t * 6) & 1;
  drawSprite(ctx, pick(art.ufo, false, frame), Math.round(u.x), Math.round(u.y));
  const beam = ctx.createLinearGradient(0, u.y + 10, 0, u.y + 40);
  beam.addColorStop(0, 'rgba(125,249,255,0.25)');
  beam.addColorStop(1, 'rgba(125,249,255,0)');
  ctx.fillStyle = beam;
  ctx.fillRect(u.x - 10, u.y + 10, 20, 30);
};

export const drawEnemyShots = (ctx) => {
  ctx.save();
  S.eBullets.forEach((b) => {
    const angle = Math.atan2(b.vy, b.vx) - Math.PI / 2;
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = b.boss ? '#ff4fa3' : '#ff8a3d';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    drawSprite(ctx, art.shot[Math.floor(b.t * 14) & 1], Math.round(b.x), Math.round(b.y), { rotation: angle });
  });
  ctx.restore();
};
