import { W, H, HORIZON, CALM } from './config.js';
import { rgba } from './colors.js';
import { rand } from '../engine/fx.js';

const VARIANTS = [
  { sky: ['#12052b', '#3a0f5c', '#b2285f', '#ff7a45'], sunTop: '#ffe45c', sunBottom: '#ff2d8a', far: '#4a1a63', near: '#1d0933', rim: '#ff4fa8', grid: '#ff4fd8', glow: '#ff6a8a' },
  { sky: ['#07082a', '#1d1366', '#7a2c9e', '#ff5fa2'], sunTop: '#ffd0f0', sunBottom: '#a64bff', far: '#2d1b6e', near: '#120a3a', rim: '#7ab8ff', grid: '#6ab4ff', glow: '#b36bff' },
  { sky: ['#041428', '#0b3a52', '#1f8f94', '#ffb36b'], sunTop: '#fff1a8', sunBottom: '#ff7a59', far: '#0f4660', near: '#06202f', rim: '#5af2d6', grid: '#4af0e0', glow: '#5af2d6' },
];

const SUN = { x: W / 2, y: 330, r: 118 };

const canvasOf = (w, h) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
};

const ridge = (g, baseY, points, fill, rim) => {
  g.beginPath();
  g.moveTo(0, baseY);
  points.forEach(([x, y]) => g.lineTo(x, y));
  g.lineTo(W, baseY);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (rim) {
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = rgba(rim, 0.65);
    g.lineWidth = 1.5;
    g.stroke();
  }
};

const palm = (g, x, base, lean, scale, color) => {
  g.save();
  g.translate(x, base);
  g.scale(scale, scale);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(lean * 0.2, -80, lean, -150);
  g.stroke();
  g.translate(lean, -150);
  [-2.7, -2.2, -1.6, -1.0, -0.4, 0.15].forEach((angle, i) => {
    g.save();
    g.rotate(angle * 0.6 + (i % 2 ? 0.1 : -0.1));
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(28, -26, 62, 8);
    g.quadraticCurveTo(30, -10, 0, 4);
    g.fill();
    g.restore();
  });
  [-1, 1].forEach((side) => {
    g.save();
    g.scale(side, 1);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(34, -34, 70, -6);
    g.quadraticCurveTo(36, -22, 0, 4);
    g.fill();
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(30, 6, 54, 40);
    g.quadraticCurveTo(26, 20, 0, 6);
    g.fill();
    g.restore();
  });
  g.restore();
};

const buildStatic = (v) => {
  const canvas = canvasOf(W, H);
  const g = canvas.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, HORIZON);
  v.sky.forEach((color, i) => sky.addColorStop(i / (v.sky.length - 1), color));
  g.fillStyle = sky;
  g.fillRect(0, 0, W, HORIZON);
  const halo = g.createRadialGradient(SUN.x, SUN.y, SUN.r * 0.8, SUN.x, SUN.y, SUN.r * 2.4);
  halo.addColorStop(0, rgba(v.glow, 0.5));
  halo.addColorStop(1, rgba(v.glow, 0));
  g.fillStyle = halo;
  g.fillRect(0, 0, W, HORIZON);
  return canvas;
};

const buildForeground = (v) => {
  const canvas = canvasOf(W, H);
  const g = canvas.getContext('2d');
  ridge(g, HORIZON + 2, [[0, 360], [40, 330], [80, 352], [130, 300], [175, 345], [220, 372], [270, 348], [320, 296], [372, 350], [420, 322], [460, 346], [W, 332]], v.far, v.rim);
  ridge(g, HORIZON + 2, [[0, 384], [60, 366], [110, 388], [170, 372], [240, 392], [310, 376], [380, 394], [440, 370], [W, 386]], v.near, v.rim);
  const ground = g.createLinearGradient(0, HORIZON, 0, H);
  ground.addColorStop(0, '#0c0420');
  ground.addColorStop(1, '#050210');
  g.fillStyle = ground;
  g.fillRect(0, HORIZON, W, H - HORIZON);
  const line = g.createLinearGradient(0, HORIZON - 4, 0, HORIZON + 6);
  line.addColorStop(0, rgba(v.grid, 0));
  line.addColorStop(0.5, rgba(v.grid, 0.9));
  line.addColorStop(1, rgba(v.grid, 0));
  g.fillStyle = line;
  g.fillRect(0, HORIZON - 4, W, 10);
  g.strokeStyle = rgba(v.grid, 0.45);
  g.lineWidth = 1;
  for (let i = -14; i <= 14; i++) {
    g.beginPath();
    g.moveTo(W / 2 + i * 14, HORIZON);
    g.lineTo(W / 2 + i * 120, H);
    g.stroke();
  }
  palm(g, 34, HORIZON + 8, 22, 1.05, '#08020f');
  palm(g, 78, HORIZON + 12, -10, 0.6, '#0a0316');
  palm(g, W - 36, HORIZON + 8, -26, 1.1, '#08020f');
  palm(g, W - 86, HORIZON + 12, 12, 0.62, '#0a0316');
  return canvas;
};

export const createBackdrop = () => {
  const cache = new Map();
  const sunWork = canvasOf(SUN.r * 2, SUN.r * 2);
  const stars = Array.from({ length: 70 }, () => ({ x: rand(0, W), y: rand(0, HORIZON - 80), phase: rand(0, 6.28), size: Math.random() < 0.15 ? 2 : 1, appear: Math.random() }));
  const comets = [];
  let variant = 0;
  let time = 0;
  let scroll = 0;
  let age = 0;

  const parts = (index) => {
    if (!cache.has(index)) {
      const v = VARIANTS[index];
      const base = canvasOf(SUN.r * 2, SUN.r * 2);
      const g = base.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 0, SUN.r * 2);
      grad.addColorStop(0, v.sunTop);
      grad.addColorStop(1, v.sunBottom);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(SUN.r, SUN.r, SUN.r, 0, Math.PI * 2);
      g.fill();
      cache.set(index, { back: buildStatic(v), front: buildForeground(v), sun: base, v });
    }
    return cache.get(index);
  };

  const drawSun = (ctx, p) => {
    const g = sunWork.getContext('2d');
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, sunWork.width, sunWork.height);
    g.drawImage(p.sun, 0, 0);
    g.globalCompositeOperation = 'destination-out';
    const offset = (time * 6) % 22;
    for (let y = SUN.r - 16; y < SUN.r * 2; y += 22) {
      const at = y + offset;
      const thick = 2 + Math.max(0, (at - SUN.r) / SUN.r) * 10;
      g.fillRect(0, at - thick / 2, SUN.r * 2, thick);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, HORIZON);
    ctx.clip();
    ctx.drawImage(sunWork, SUN.x - SUN.r, SUN.y - SUN.r);
    ctx.restore();
  };

  const drawGridFloor = (ctx, v) => {
    ctx.strokeStyle = rgba(v.grid, 0.7);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const depth = H - HORIZON;
    for (let i = 0; i < 14; i++) {
      const t = ((i + scroll) % 14) / 14;
      const y = HORIZON + depth * t * t;
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();
  };

  return {
    setVariant(index) {
      variant = index % VARIANTS.length;
      age = 0;
    },
    update(dt, speed = 1) {
      time += dt;
      age += dt;
      scroll += dt * 1.6 * speed;
      if (!CALM && Math.random() < dt * 0.15) comets.push({ x: rand(60, W), y: rand(20, 160), life: 0.7 });
      comets.forEach((c) => {
        c.life -= dt;
        c.x -= 260 * dt;
        c.y += 90 * dt;
      });
      while (comets.length && comets[0].life <= 0) comets.shift();
    },
    draw(ctx) {
      const p = parts(variant);
      ctx.drawImage(p.back, 0, 0);
      const visible = Math.min(1, 0.25 + age / 25);
      stars.forEach((s) => {
        if (s.appear > visible) return;
        const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(time * 1.4 + s.phase));
        ctx.fillStyle = `rgba(255, 245, 230, ${twinkle * Math.min(1, (visible - s.appear) * 6 + 0.2)})`;
        ctx.fillRect(s.x, s.y, s.size, s.size);
      });
      comets.forEach((c) => {
        const grad = ctx.createLinearGradient(c.x, c.y, c.x + 46, c.y - 16);
        grad.addColorStop(0, `rgba(255, 255, 255, ${c.life})`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x + 46, c.y - 16);
        ctx.stroke();
      });
      drawSun(ctx, p);
      ctx.drawImage(p.front, 0, 0);
      drawGridFloor(ctx, p.v);
      return p.v;
    },
    get palette() {
      return VARIANTS[variant];
    },
  };
};

