import { H } from './config.js';
import { rand } from '../engine/fx.js';
import { S } from './state.js';
import { sfx } from './sfx.js';
import { popText, sparks } from './effects.js';

export const BONUS = {
  double: { label: '2', color: '#7df9ff', text: 'TIR DOUBLE', time: 12 },
  rapid: { label: 'R', color: '#fff27a', text: 'TIR RAPIDE', time: 12 },
  shield: { label: 'S', color: '#8ab4ff', text: 'BOUCLIER', time: 7 },
  life: { label: '+', color: '#ff6b9a', text: 'VIE +1' },
};

const WEIGHTS = [['double', 3], ['rapid', 3], ['shield', 2], ['life', 0.7]];

const roll = () => {
  const total = WEIGHTS.reduce((sum, [, w]) => sum + w, 0);
  let n = Math.random() * total;
  for (const [type, weight] of WEIGHTS) {
    n -= weight;
    if (n <= 0) return type;
  }
  return 'double';
};

export const dropBonus = (x, y, type = roll()) => {
  if (type === 'life' && S.player.lives >= 5) type = 'shield';
  S.bonuses.push({ type, x, y, t: rand(0, 6) });
};

export const maybeDrop = (x, y, chance = 0.1) => Math.random() < chance && dropBonus(x, y);

const apply = (type) => {
  const p = S.player;
  const info = BONUS[type];
  if (type === 'life') {
    p.lives = Math.min(5, p.lives + 1);
    sfx.life();
  } else {
    p[type] = info.time;
    if (type === 'shield') sfx.shieldUp();
    else sfx.bonus();
  }
  popText(info.text, p.x, p.y - 34, info.color, 14);
};

export const updateBonuses = (dt) => {
  const p = S.player;
  S.bonuses.forEach((b) => {
    b.y += 74 * dt;
    b.t += dt;
    if (Math.abs(b.x - p.x) < 22 && Math.abs(b.y - p.y) < 24) {
      b.dead = true;
      sparks(b.x, b.y, BONUS[b.type].color, 12);
      apply(b.type);
    } else if (b.y > H + 20) b.dead = true;
  });
  S.bonuses = S.bonuses.filter((b) => !b.dead);
  ['double', 'rapid', 'shield'].forEach((k) => (p[k] = Math.max(0, p[k] - dt)));
};

export const drawBonuses = (ctx) => {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  S.bonuses.forEach((b) => {
    const info = BONUS[b.type];
    const x = Math.round(b.x + Math.sin(b.t * 3) * 3);
    const y = Math.round(b.y);
    ctx.shadowColor = info.color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#12091f';
    ctx.strokeStyle = info.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 12, y - 9, 24, 18, 6);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = info.color;
    ctx.font = '800 13px ui-monospace, monospace';
    ctx.fillText(info.label, x, y + 1);
  });
  ctx.restore();
};

