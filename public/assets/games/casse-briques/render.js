import { W, H, WALL_L, WALL_R, WALL_T, PADDLE_Y, PADDLE_H, BALL_R, FONT, FONT_DISPLAY } from './config.js';
import { brickImage, capsuleImage, paddleParts, heartImage, ballImage, CAPSULES } from './sprites.js';
import { rgba } from './colors.js';
import { ease } from '../engine/fx.js';

const parts = paddleParts();
const heartOn = heartImage(true);
const heartOff = heartImage(false);
const ballSprite = ballImage();

const text = (ctx, value, x, y, { size = 14, color = '#fff', align = 'center', font = FONT, weight = 400, glow } = {}) => {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 14;
  }
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
  ctx.shadowBlur = 0;
};

const drawWalls = (ctx, palette) => {
  ctx.save();
  ctx.shadowColor = palette.rim;
  ctx.shadowBlur = 12;
  ctx.strokeStyle = rgba(palette.rim, 0.9);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(WALL_L - 2, H);
  ctx.lineTo(WALL_L - 2, WALL_T - 1);
  ctx.lineTo(WALL_R + 2, WALL_T - 1);
  ctx.lineTo(WALL_R + 2, H);
  ctx.stroke();
  ctx.restore();
};

const drawBricks = (ctx, world) => {
  world.bricks.forEach((b) => {
    if (!b.alive || b.appear <= 0) return;
    const e = ease.outCubic(b.appear);
    const y = b.y - (1 - e) * 36;
    ctx.globalAlpha = e;
    const solid = b.hp === Infinity;
    ctx.drawImage(brickImage(b.type, solid ? 1 : b.hp, solid ? 1 : b.maxHp), b.x, y);
    if (b.type === '*') {
      ctx.fillStyle = `rgba(255, 220, 120, ${0.1 + 0.12 * (0.5 + 0.5 * Math.sin(world.time * 6 + b.x))})`;
      ctx.fillRect(b.x, y, b.w, b.h);
    }
    if (b.flash > 0 || b.fuse > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${b.fuse > 0 ? 0.7 : b.flash / 0.14})`;
      ctx.fillRect(b.x, y, b.w, b.h);
    }
    ctx.globalAlpha = 1;
  });
};

const drawBalls = (ctx, world) => {
  const fire = world.timers.fire > 0;
  const slow = world.timers.slow > 0;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  world.balls.forEach((ball) => {
    ball.trail.forEach((pt, i) => {
      const k = (i + 1) / ball.trail.length;
      ctx.globalAlpha = k * 0.5;
      ctx.fillStyle = fire ? (i % 2 ? '#ff4630' : '#ffb02b') : slow ? '#6a8cff' : '#ff6ac8';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, BALL_R * k * 0.95, 0, Math.PI * 2);
      ctx.fill();
    });
  });
  ctx.restore();
  world.balls.forEach((ball) => {
    if (fire) {
      ctx.fillStyle = 'rgba(255, 120, 30, 0.35)';
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, BALL_R * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(ballSprite, ball.x - 16, ball.y - 16);
  });
};

const drawPaddle = (ctx, world) => {
  const p = world.paddle;
  const x = p.x - p.w / 2;
  const capW = parts.left.width;
  const h = parts.left.height;
  const y = PADDLE_Y + (PADDLE_H - h) / 2;
  ctx.save();
  const glow = ctx.createRadialGradient(p.x, y + h + 4, 4, p.x, y + h + 4, p.w * 0.8);
  glow.addColorStop(0, 'rgba(255, 79, 168, 0.55)');
  glow.addColorStop(1, 'rgba(255, 79, 168, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(p.x - p.w, y, p.w * 2, h + 40);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(parts.mid, x + capW, y, p.w - capW * 2, h);
  ctx.drawImage(parts.left, x, y);
  ctx.drawImage(parts.right, x + p.w - capW, y);
  const pulse = 0.5 + 0.5 * Math.sin(world.time * 5);
  ctx.fillStyle = `rgba(53, 214, 255, ${0.5 + pulse * 0.4})`;
  ctx.fillRect(x + capW + 2, y + h / 2 - 1, p.w - capW * 2 - 4, 2);
  if (world.timers.laser > 0) {
    ctx.drawImage(parts.cannon, x + 6, y - parts.cannon.height + 4);
    ctx.drawImage(parts.cannon, x + p.w - 6 - parts.cannon.width, y - parts.cannon.height + 4);
  }
  ctx.restore();
};

const drawBullets = (ctx, world) => {
  ctx.save();
  ctx.shadowColor = '#ff4fd8';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#ffd0f4';
  world.bullets.forEach((b) => ctx.fillRect(b.x - 1.5, b.y - 9, 3, 14));
  ctx.restore();
};

const drawCapsules = (ctx, world) => {
  world.capsules.forEach((c) => {
    const img = capsuleImage(c.kind);
    const wobble = Math.sin(world.time * 6 + c.x) * 2;
    ctx.drawImage(img, c.x - 24 + wobble, c.y - 14);
  });
};

const drawTimers = (ctx, world) => {
  const items = [
    ['wide', 'wide', 14],
    ['short', 'short', 10],
    ['laser', 'laser', 14],
    ['slow', 'slow', 10],
    ['fire', 'fire', 8],
  ].filter(([key]) => world.timers[key] > 0);
  items.forEach(([key, kind, max], i) => {
    const x = 10 + i * 62;
    const y = H - 20;
    ctx.globalAlpha = 0.9;
    ctx.drawImage(capsuleImage(kind), x - 6, y - 16, 36, 21);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fillRect(x, y + 8, 30, 3);
    ctx.fillStyle = CAPSULES[kind].color === '#7a1f2e' ? '#ff6a7a' : CAPSULES[kind].color;
    ctx.fillRect(x, y + 8, 30 * (world.timers[key] / max), 3);
    ctx.globalAlpha = 1;
  });
};

const drawHud = (ctx, world) => {
  ctx.fillStyle = 'rgba(8, 2, 24, 0.55)';
  ctx.fillRect(0, 0, W, WALL_T - 1);
  for (let i = 0; i < 5; i++) {
    if (i >= Math.max(3, world.lives)) break;
    ctx.drawImage(i < world.lives ? heartOn : heartOff, 12 + i * 20, 14);
  }
  text(ctx, `NIVEAU ${world.level + 1} · ${world.levelName}`, W / 2, 22, { size: 13, color: '#ffe7f5', glow: '#ff4fa8' });
  if (world.combo >= 3) text(ctx, `COMBO ×${world.combo}`, W - 12, 22, { size: 13, color: '#ffd23f', align: 'right', glow: '#ff9a3c' });
  drawTimers(ctx, world);
};

const drawBanners = (ctx, world, state) => {
  if (world.phase === 'clear') {
    const k = Math.min(1, world.phaseTime / 0.4);
    ctx.globalAlpha = k;
    text(ctx, 'NIVEAU TERMINÉ', W / 2, 330, { size: 36, font: FONT_DISPLAY, color: '#fff', glow: '#ff4fa8', weight: 400 });
    text(ctx, 'Prépare-toi pour la suite…', W / 2, 368, { size: 14, color: '#ffd7ee' });
    ctx.globalAlpha = 1;
    return;
  }
  if (world.banner > 0 && state === 'running') {
    const p = world.banner / 2.4;
    const intro = ease.outBack(Math.min(1, (1 - p) * 4));
    ctx.save();
    ctx.globalAlpha = Math.min(1, p * 3);
    ctx.translate(W / 2, 420);
    ctx.scale(0.6 + intro * 0.4, 0.6 + intro * 0.4);
    text(ctx, `NIVEAU ${world.level + 1}`, 0, 0, { size: 44, font: FONT_DISPLAY, color: '#fff', glow: '#ff4fa8', weight: 400 });
    text(ctx, world.levelName, 0, 36, { size: 18, color: '#ffd23f', glow: '#ff9a3c' });
    ctx.restore();
  }
  if (world.balls.some((b) => b.stuck) && state === 'running' && !world.demo && world.banner < 1.6) {
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(world.time * 5);
    text(ctx, 'ESPACE · TAP · CLIC : LANCER', W / 2, PADDLE_Y - 40, { size: 12, color: '#ffe7f5' });
    ctx.globalAlpha = 1;
  }
};

export const drawWorld = (ctx, world, fx, palette, { hud, state }) => {
  drawWalls(ctx, palette);
  drawBricks(ctx, world);
  drawCapsules(ctx, world);
  drawBullets(ctx, world);
  drawBalls(ctx, world);
  drawPaddle(ctx, world);
  fx.particles.draw(ctx);
  fx.floaters.draw(ctx);
  if (hud) {
    drawHud(ctx, world);
    drawBanners(ctx, world, state);
  }
};
