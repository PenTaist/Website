import { createParticles, createFloaters, rand, randInt, clamp } from '../engine/fx.js';
import { buildBackdrop, W, H, COUNTER_Y, LAMP, SIGN, STARS } from './backdrop.js';
import { icon, beanSprite, CUP } from './sprites.js';

const CUP_X = 320;
const CUP_BASE = 470;
export const CUP_HIT = { x1: 236, y1: 340, x2: 404, y2: 490 };
const FONT = '"Caveat", "Palatino Linotype", Palatino, Georgia, serif';
const IDS = ['barista', 'moulin', 'percolateur', 'expresso', 'terrasse', 'torrefacteur', 'camion', 'chaine', 'plantation', 'satellite'];
const VITRINE = [
  [0, 160, 100],
  [1, 224, 100],
  [2, 416, 100],
  [3, 480, 100],
];
const GOLD_LIFE = 13;

export const createScene = (canvas, { calm = false } = {}) => {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const layers = buildBackdrop(dpr);
  const sparks = createParticles(260);
  const floaters = createFloaters();
  const drops = Array.from({ length: calm ? 28 : 90 }, () => ({ x: rand(0, W), y: rand(0, COUNTER_Y), speed: rand(420, 640), len: rand(6, 12) }));
  const puffs = [];
  const beans = [];
  const bean = beanSprite(5);
  let t = 0;
  let squash = 0;
  let gold = null;
  let view = { counts: IDS.map(() => 0), bonus: 0, cps: 0 };

  const puff = (x, y, { size = 7, grow = 14, rise = 26, life = 1.6, alpha = 0.3, tone = '255 255 255', drift = 4 } = {}) => {
    if (puffs.length < 90) puffs.push({ x, y, size, grow, rise, life, max: life, alpha, tone, drift, phase: rand(0, 6.28) });
  };

  const count = (id) => view.counts[IDS.indexOf(id)];
  const copies = (id, steps) => steps.filter((n) => count(id) >= n).length;

  const drawIcon = (id, x, bottom, scale, { rotate = 0, stretch = 1, alpha = 1 } = {}) => {
    const img = icon(id, scale);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, bottom);
    ctx.rotate(rotate);
    ctx.scale(1, stretch);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, -img.width / 2, -img.height + scale);
    ctx.restore();
  };

  const glow = (x, y, r, color, alpha) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgb(${color} / ${alpha})`);
    g.addColorStop(1, `rgb(${color} / 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };

  const drawStars = () => {
    STARS.forEach((s) => {
      ctx.fillStyle = `rgb(255 240 220 / ${0.35 + 0.35 * Math.sin(t * 1.5 + s.phase)})`;
      ctx.fillRect(s.x, s.y, s.size, s.size);
    });
  };

  const drawFarLayer = () => {
    if (count('satellite') > 0) {
      const n = 1 + copies('satellite', [10]);
      for (let i = 0; i < n; i++) {
        const x = ((t * 16 + i * 330) % (W + 120)) - 60;
        drawIcon('satellite', x, 70 + Math.sin(x * 0.02 + i) * 18 + 24, 3, { rotate: Math.sin(t + i) * 0.1 });
        if (Math.sin(t * 5 + i) > 0.6) {
          ctx.fillStyle = '#ff9a3c';
          ctx.fillRect(x - 1, 70 + Math.sin(x * 0.02 + i) * 18 - 22, 3, 3);
        }
      }
    }
    [[6, 3, 1], [586, 3, 10], [52, 2, 30], [556, 2, 60]].forEach(([x, scale, need]) => {
      if (count('chaine') < need) return;
      ctx.drawImage(icon('chaine', scale), x, 340 - 14 * scale);
      glow(x + 8 * scale, 340 - 9 * scale, 26, '255 200 110', 0.22);
    });
    if (count('camion') > 0) {
      const n = 1 + copies('camion', [25]);
      for (let i = 0; i < n; i++) {
        const x = ((t * 58 + i * 400) % (W + 260)) - 130;
        drawIcon('camion', x, 398, 4);
        ctx.fillStyle = 'rgb(255 230 160 / 0.5)';
        ctx.fillRect(x + 42, 372, 18, 3);
      }
    }
  };

  const drawRoaster = () => {
    if (count('torrefacteur') < 1) return;
    const n = 1 + copies('torrefacteur', [10]);
    for (let i = 0; i < n; i++) {
      const x = 330 - i * 120;
      drawIcon('torrefacteur', x, 118, 4, { stretch: 1 + Math.sin(t * 3 + i) * 0.01 });
      glow(x - 2, 112, 26, '255 130 40', 0.3 + 0.1 * Math.sin(t * 9 + i));
      if (Math.random() < 0.05) puff(x + 18, 58, { size: 6, grow: 20, rise: 34, life: 2.4, alpha: 0.28, tone: '170 170 180', drift: 16 });
    }
  };

  const drawVitrineItems = () => {
    VITRINE.forEach(([i, x]) => {
      const id = IDS[i];
      const n = count(id);
      if (!n) return;
      const side = x < 320 ? -1 : 1;
      for (let k = copies(id, [25, 10]); k > 0; k--) drawIcon(id, x + side * 26 * k, 366 - k * 3, 3, { alpha: 0.75 });
      const phase = t * (i === 0 ? 5 : 3) + i;
      drawIcon(id, x, 438, 4, { rotate: i === 1 ? Math.sin(phase) * 0.05 : 0, stretch: 1 + Math.sin(phase) * (i === 2 ? 0.015 : 0.02) });
      if (i === 3 && Math.random() < 0.06) puff(x + 14, 380, { size: 4, grow: 10, rise: 30, life: 1.2, alpha: 0.35 });
      if (i === 2 && Math.random() < 0.03) puff(x - 8, 384, { size: 3, grow: 8, rise: 24, life: 1, alpha: 0.3 });
    });
  };

  const drawStreetItems = () => {
    if (count('terrasse') > 0) {
      ctx.strokeStyle = 'rgb(20 10 10 / 0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(530, 150);
      ctx.quadraticCurveTo(580, 190, 636, 170);
      ctx.stroke();
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        const x = (1 - u) ** 2 * 530 + 2 * u * (1 - u) * 580 + u * u * 636;
        const y = (1 - u) ** 2 * 150 + 2 * u * (1 - u) * 190 + u * u * 170;
        ctx.fillStyle = ['#ffd27a', '#ff8a5c', '#fff0c0'][i % 3];
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(t * 3 + i);
        ctx.fillRect(x - 1.5, y + 1, 3, 3);
        ctx.globalAlpha = 1;
      }
      drawIcon('terrasse', 574, 438, 4);
      if (count('terrasse') >= 10) drawIcon('terrasse', 620, 436, 3);
    }
    if (count('plantation') > 0) {
      drawIcon('plantation', 34, 438, 4, { rotate: Math.sin(t * 1.4) * 0.015 });
      if (count('plantation') >= 10) drawIcon('plantation', 66, 438, 3);
    }
  };

  const drawSign = () => {
    const blink = Math.sin(t * 1.3) > 0.985 || Math.sin(t * 0.37 + 2) > 0.995 ? 0.35 : 1;
    ctx.save();
    ctx.font = `700 27px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '3px';
    ctx.shadowColor = '#ff8a3c';
    ctx.shadowBlur = calm ? 6 : 14;
    ctx.fillStyle = `rgb(255 214 160 / ${blink})`;
    ctx.fillText(SIGN.text, SIGN.x, SIGN.y);
    ctx.restore();
  };

  const drawLight = () => {
    ctx.globalCompositeOperation = 'lighter';
    const flick = calm ? 0 : Math.sin(t * 13) * 0.02 + Math.sin(t * 5) * 0.02;
    glow(320, 370, 230, '255 170 80', 0.16 + flick);
    [240, 320, 400].forEach((x) => glow(x, 306, 40, '255 210 120', 0.45));
    glow(LAMP.x, LAMP.y, 200, '255 190 100', 0.3 + flick * 2);
    glow(LAMP.x, 420, 90, '255 190 100', 0.18);
    if (count('chaine') > 0) glow(320, 400, 330, '255 120 60', 0.04);
    if (view.bonus > 0) glow(320, 300, 360, '255 210 70', 0.1 + 0.05 * Math.sin(t * 6));
    ctx.globalCompositeOperation = 'source-over';
  };

  const drawRain = () => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, COUNTER_Y);
    ctx.clip();
    ctx.strokeStyle = 'rgb(190 210 255 / 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    drops.forEach((d) => {
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 2, d.y + d.len);
    });
    ctx.stroke();
    ctx.restore();
  };

  const drawGold = () => {
    if (!gold) return;
    const fade = clamp((GOLD_LIFE - gold.age) / 1.5, 0, 1);
    const x = gold.x + Math.sin(gold.age * 1.3) * 26;
    const y = gold.y + Math.sin(gold.age * 2.1) * 12;
    gold.cx = x;
    gold.cy = y;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.globalCompositeOperation = 'lighter';
    glow(x, y, 70, '255 200 60', 0.55 + 0.2 * Math.sin(gold.age * 8));
    ctx.globalCompositeOperation = 'source-over';
    ctx.translate(x, y);
    ctx.rotate(Math.sin(gold.age * 2) * 0.35);
    ctx.drawImage(bean, -bean.width / 2, -bean.height / 2);
    ctx.restore();
  };

  const drawCup = () => {
    const s = squash;
    const sx = 1 + 0.08 * s;
    const sy = 1 - 0.1 * s;
    ctx.save();
    if (view.bonus > 0) {
      ctx.globalCompositeOperation = 'lighter';
      glow(CUP_X, 420, 130, '255 200 70', 0.4);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.translate(CUP_X, CUP_BASE);
    ctx.scale(sx, sy);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(CUP, -58, -100);
    ctx.restore();
    ctx.fillStyle = 'rgb(0 0 0 / 0.25)';
    ctx.beginPath();
    ctx.ellipse(CUP_X, CUP_BASE + 4, 74 * sx, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  const drawPuffs = () =>
    puffs.forEach((p) => {
      const k = 1 - p.life / p.max;
      const r = p.size + p.grow * k;
      ctx.fillStyle = `rgb(${p.tone} / ${p.alpha * Math.sin(Math.min(1, k * 1.2) * Math.PI)})`;
      ctx.beginPath();
      ctx.arc(p.x + Math.sin(p.phase + k * 5) * p.drift, p.y - p.rise * k * p.max, r, 0, Math.PI * 2);
      ctx.fill();
    });

  const drawBeans = () =>
    beans.forEach((b) => {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      ctx.fillStyle = '#5b3319';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2a1408';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.quadraticCurveTo(0, -1.5, 4, 0.5);
      ctx.stroke();
      ctx.restore();
    });

  return {
    canvas,
    set view(value) {
      view = value;
    },
    get gold() {
      return gold;
    },

    serve(text) {
      squash = 1;
      const x = CUP_X + rand(-50, 50);
      floaters.add(text, x, 350, { color: '#ffe3b0', size: 27, font: FONT, life: 1, rise: 60 });
      for (let i = 0; i < randInt(3, 5); i++) {
        beans.push({ x: CUP_X + rand(-20, 20), y: 372, vx: rand(-110, 110), vy: rand(-300, -190), rot: rand(0, 6), vr: rand(-9, 9) });
      }
      for (let i = 0; i < 3; i++) puff(318 + rand(-12, 12), 392, { size: 8, grow: 18, rise: 40, life: 1.4, alpha: 0.4 });
    },

    note(text, color = '#ffd98a') {
      floaters.add(text, rand(250, 390), rand(330, 360), { color, size: 19, font: FONT, life: 1.4, rise: 30 });
    },

    spawnGold() {
      gold = { x: rand(70, W - 70), y: rand(100, 300), age: 0, cx: 0, cy: 0 };
    },

    catchGold() {
      if (!gold) return;
      sparks.emit({ x: gold.cx, y: gold.cy, count: 36, speed: [60, 260], life: [0.5, 1.1], size: [3, 6], color: ['#ffd24a', '#fff3b8', '#ff9a3c'], gravity: 200, shape: 'circle' });
      gold = null;
    },

    goldHit(x, y) {
      return Boolean(gold) && Math.hypot(x - gold.cx, y - gold.cy) < 44;
    },

    celebrate() {
      sparks.emit({ x: 320, y: 300, count: 40, speed: [80, 240], life: [0.6, 1.2], size: [2, 5], color: ['#ffd98a', '#fff3b8', '#ff9a3c'], gravity: 160 });
    },

    update(dt) {
      t += dt;
      squash = Math.max(0, squash - dt * 6);
      drops.forEach((d) => {
        d.y += d.speed * dt;
        d.x -= 40 * dt;
        if (d.y > COUNTER_Y) Object.assign(d, { y: -10, x: rand(0, W + 40) });
      });
      if (Math.random() < dt * 5) puff(318, 394, { size: 6, grow: 16, rise: 34, life: 2.2, alpha: 0.22, drift: 5 });
      puffs.forEach((p) => (p.life -= dt));
      for (let i = puffs.length - 1; i >= 0; i--) if (puffs[i].life <= 0) puffs.splice(i, 1);
      beans.forEach((b) => {
        b.vy += 900 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.vr * dt;
      });
      for (let i = beans.length - 1; i >= 0; i--) if (beans[i].y > 470) beans.splice(i, 1);
      if (gold) {
        gold.age += dt;
        if (gold.age > GOLD_LIFE) gold = null;
        else if (Math.random() < dt * 14) sparks.emit({ x: gold.cx, y: gold.cy, count: 1, speed: [10, 40], life: [0.4, 0.8], size: [2, 3], color: '#ffe38a', shape: 'circle' });
      }
      sparks.update(dt);
      floaters.update(dt);
    },

    draw() {
      ctx.drawImage(layers.sky, 0, 0, W, H);
      drawStars();
      drawFarLayer();
      ctx.drawImage(layers.facade, 0, 0, W, H);
      drawRoaster();
      drawVitrineItems();
      drawStreetItems();
      drawSign();
      drawLight();
      drawRain();
      drawPuffs();
      drawGold();
      drawCup();
      drawBeans();
      sparks.draw(ctx);
      floaters.draw(ctx);
      ctx.drawImage(layers.vignette, 0, 0, W, H);
    },

    toCanvas(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return { x: ((clientX - rect.left) / rect.width) * W, y: ((clientY - rect.top) / rect.height) * H };
    },
  };
};


