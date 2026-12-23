import { W } from './config.js';
import { S } from './state.js';
import { art } from './sprites.js';
import { sfx } from './sfx.js';
import { particles } from './effects.js';
import { drawSprite } from '../engine/sprites.js';

const SPEED = 280;

export const updatePlayer = (dt, api) => {
  const p = S.player;
  const dir = (api.held('right') ? 1 : 0) - (api.held('left') ? 1 : 0);
  p.x = Math.max(24, Math.min(W - 24, p.x + dir * SPEED * dt));
  p.thrust += (Math.abs(dir) - p.thrust) * Math.min(1, dt * 8);
  p.invuln = Math.max(0, p.invuln - dt);
  p.cool -= dt;
  if (api.held('action') && p.cool <= 0) {
    p.cool = p.rapid > 0 ? 0.14 : 0.3;
    const offsets = p.double > 0 ? [-9, 9] : [0];
    offsets.forEach((dx) => S.pBullets.push({ x: p.x + dx, y: p.y - 22, vy: -640 }));
    sfx.shoot();
  }
  particles.emit({ x: p.x, y: p.y + 20, count: 1, speed: [30, 90], angle: [Math.PI * 0.45, Math.PI * 0.55], life: [0.12, 0.28], size: [2, 4], color: ['#ffb347', '#ff6a3d', '#fff27a'] });
};

export const drawFlame = (ctx, x, y, time, boost = 0) => {
  const len = 8 + Math.sin(time * 60) * 3 + boost * 5;
  ctx.fillStyle = '#ff6a3d';
  ctx.fillRect(x - 5, y + 18, 4, len);
  ctx.fillRect(x + 1, y + 18, 4, len);
  ctx.fillStyle = '#fff27a';
  ctx.fillRect(x - 4, y + 18, 2, len * 0.55);
  ctx.fillRect(x + 2, y + 18, 2, len * 0.55);
};

export const drawShip = (ctx, x, y, time, thrust = 0) => {
  drawFlame(ctx, x, y, time, thrust);
  drawSprite(ctx, art.player, Math.round(x), Math.round(y));
};

export const drawPlayer = (ctx) => {
  const p = S.player;
  if (p.invuln > 0 && Math.floor(p.invuln * 12) % 2) return;
  drawShip(ctx, p.x, p.y, S.time, p.thrust);
  if (p.shield > 0) {
    const fading = p.shield < 1.5 && Math.floor(p.shield * 8) % 2;
    ctx.save();
    ctx.globalAlpha = fading ? 0.25 : 0.55 + Math.sin(S.time * 8) * 0.15;
    ctx.strokeStyle = '#8ab4ff';
    ctx.fillStyle = 'rgba(138,180,255,0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
};

export const drawPlayerShots = (ctx) => {
  ctx.save();
  ctx.shadowColor = '#7df9ff';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#d9fdff';
  S.pBullets.forEach((b) => ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 8, 3, 16));
  ctx.restore();
};
