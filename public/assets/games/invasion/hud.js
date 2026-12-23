import { W, H, PALETTE, mono } from './config.js';
import { drawSprite } from '../engine/sprites.js';
import { S } from './state.js';
import { art } from './sprites.js';
import { multiplier } from './combat.js';
import { BONUS } from './bonus.js';

const bar = (ctx, x, y, w, h, ratio, color) => {
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, w * ratio), h);
};

export const showBanner = (text, sub = '', color = '#ffffff', dur = 2.2) => {
  S.banner = { text, sub, color, t: 0, dur };
};

export const updateBanner = (dt) => {
  if (!S.banner) return;
  S.banner.t += dt;
  if (S.banner.t >= S.banner.dur) S.banner = null;
};

const drawBanner = (ctx) => {
  const b = S.banner;
  if (!b) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, b.t * 4, (b.dur - b.t) * 4);
  ctx.textAlign = 'center';
  ctx.shadowColor = b.color;
  ctx.shadowBlur = 18;
  ctx.fillStyle = b.color;
  ctx.font = mono(30, 800);
  ctx.fillText(b.text, W / 2 + (1 - Math.min(1, b.t * 3)) * 40, H * 0.36);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#e9dcff';
  ctx.font = mono(12);
  ctx.fillText(b.sub, W / 2, H * 0.36 + 24);
  ctx.restore();
};

export const drawHud = (ctx) => {
  const p = S.player;
  ctx.save();
  for (let i = 0; i < p.lives; i++) drawSprite(ctx, art.playerIcon, 22 + i * 20, 18);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#c7b8ff';
  ctx.font = mono(11);
  ctx.fillText(`VAGUE ${S.wave}`, W / 2, 21);

  ctx.textAlign = 'right';
  ctx.fillStyle = S.hullFlash > 0 ? PALETTE.red : '#c7b8ff';
  ctx.fillText('STATION', W - 12, 16);
  const hull = S.hull / 100;
  bar(ctx, W - 122, 21, 110, 6, hull, hull > 0.6 ? PALETTE.green : hull > 0.3 ? PALETTE.gold : PALETTE.red);

  const mult = multiplier();
  if (S.combo >= 3) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = mono(16, 800);
    ctx.fillText(`×${mult}`, W - 12, 48);
    bar(ctx, W - 62, 54, 50, 3, Math.min(1, S.comboTime / 2.4), PALETTE.gold);
  }

  let y = 34;
  ['double', 'rapid', 'shield'].forEach((key) => {
    if (p[key] <= 0) return;
    const info = BONUS[key];
    ctx.textAlign = 'left';
    ctx.fillStyle = info.color;
    ctx.font = mono(11, 800);
    ctx.fillText(info.label, 12, y + 7);
    bar(ctx, 26, y, 40, 4, p[key] / info.time, info.color);
    y += 12;
  });
  ctx.restore();
  drawBanner(ctx);
};
