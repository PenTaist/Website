import { W, H, HORIZON } from './config.js';
import { art } from './sprites.js';

const R = 560;
const CX = W / 2;
const CY = HORIZON + R;
const TEX_W = W * 2;

const canvasOf = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

const seeded = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

const buildNebula = () => {
  const c = canvasOf(W, H);
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#06050f');
  sky.addColorStop(0.6, '#150a2e');
  sky.addColorStop(1, '#2a0f3f');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  const rnd = seeded(11);
  g.globalCompositeOperation = 'lighter';
  const tints = ['255,79,163', '124,58,237', '255,138,61', '34,211,238'];
  for (let i = 0; i < 9; i++) {
    const x = rnd() * W;
    const y = rnd() * H * 0.85;
    const r = 90 + rnd() * 140;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(${tints[i % tints.length]},0.2)`);
    rg.addColorStop(1, `rgba(${tints[i % tints.length]},0)`);
    g.fillStyle = rg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.globalCompositeOperation = 'source-over';
  const moon = g.createRadialGradient(404, 84, 2, 408, 88, 30);
  moon.addColorStop(0, '#f6e7ff');
  moon.addColorStop(1, '#6d4bb0');
  g.fillStyle = moon;
  g.beginPath();
  g.arc(408, 88, 24, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(60,30,110,0.45)';
  [[400, 80, 5], [415, 96, 4], [412, 76, 3]].forEach(([x, y, r]) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  });
  return c;
};

const wrapped = (g, x, draw) => [-TEX_W, 0, TEX_W].forEach((o) => draw(x + o));

const buildEarth = () => {
  const c = canvasOf(TEX_W, 160);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, '#34207a');
  grad.addColorStop(0.3, '#171355');
  grad.addColorStop(1, '#070a26');
  g.fillStyle = grad;
  g.fillRect(0, 0, TEX_W, 160);
  const rnd = seeded(7);
  for (let i = 0; i < 26; i++) {
    const x = rnd() * TEX_W;
    const y = rnd() * 150;
    const rx = 30 + rnd() * 70;
    const ry = 8 + rnd() * 26;
    g.fillStyle = 'rgba(86,52,150,0.5)';
    wrapped(g, x, (px) => {
      g.beginPath();
      g.ellipse(px, y, rx, ry, rnd() - 0.5, 0, Math.PI * 2);
      g.fill();
    });
    for (let k = 0; k < 8; k++) {
      g.fillStyle = k % 3 ? '#ffd27a' : '#ff9b54';
      const dx = (rnd() - 0.5) * rx * 1.4;
      const dy = (rnd() - 0.5) * ry * 1.2;
      wrapped(g, x + dx, (px) => g.fillRect(Math.round(px), Math.round(y + dy), k % 2 ? 2 : 1, 1));
    }
  }
  return c;
};

const buildClouds = () => {
  const c = canvasOf(TEX_W, 160);
  const g = c.getContext('2d');
  const rnd = seeded(23);
  for (let i = 0; i < 22; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,160,200,0.10)' : 'rgba(150,190,255,0.09)';
    const x = rnd() * TEX_W;
    const y = rnd() * 150;
    const rx = 40 + rnd() * 90;
    wrapped(g, x, (px) => {
      g.beginPath();
      g.ellipse(px, y, rx, 3 + rnd() * 5, 0, 0, Math.PI * 2);
      g.fill();
    });
  }
  return c;
};

const buildAtmosphere = () => {
  const c = canvasOf(W, H);
  const g = c.getContext('2d');
  g.save();
  g.beginPath();
  g.rect(0, 0, W, H);
  g.arc(CX, CY, R - 2, 0, Math.PI * 2);
  g.clip('evenodd');
  const halo = g.createRadialGradient(CX, CY, R - 6, CX, CY, R + 90);
  halo.addColorStop(0, 'rgba(125,249,255,0.38)');
  halo.addColorStop(0.18, 'rgba(255,90,150,0.2)');
  halo.addColorStop(1, 'rgba(255,90,150,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, W, H);
  g.restore();
  [[28, 'rgba(255,90,150,0.10)'], [14, 'rgba(255,150,90,0.16)'], [6, 'rgba(125,249,255,0.3)'], [2, '#b9fbff']].forEach(([width, color]) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.arc(CX, CY, R, 0, Math.PI * 2);
    g.stroke();
  });
  return c;
};

const buildStars = () => {
  const rnd = seeded(5);
  return [
    { count: 46, speed: 7, size: 1, alpha: 0.5 },
    { count: 30, speed: 18, size: 1, alpha: 0.75 },
    { count: 14, speed: 40, size: 2, alpha: 1 },
  ].map((layer) => ({
    ...layer,
    stars: Array.from({ length: layer.count }, () => ({ x: Math.round(rnd() * W), y: rnd() * H, phase: rnd() * 6.28, warm: rnd() > 0.7 })),
  }));
};

export const createWorld = () => {
  const nebula = buildNebula();
  const earth = buildEarth();
  const clouds = buildClouds();
  const atmosphere = buildAtmosphere();
  const layers = buildStars();
  let t = 0;
  let speedMul = 1;

  const drawEarth = (ctx) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, R, 0, Math.PI * 2);
    ctx.clip();
    const o1 = -((t * 8) % TEX_W);
    const o2 = -((t * 22) % TEX_W);
    ctx.drawImage(earth, Math.round(o1), HORIZON);
    ctx.drawImage(earth, Math.round(o1 + TEX_W), HORIZON);
    ctx.drawImage(clouds, Math.round(o2), HORIZON + 6);
    ctx.drawImage(clouds, Math.round(o2 + TEX_W), HORIZON + 6);
    ctx.restore();
  };

  const drawStation = (ctx, hull) => {
    const x = Math.round(CX + Math.sin(t * 0.12) * 150);
    const y = H - 40;
    ctx.drawImage(art.station, x - art.station.width / 2, y - art.station.height / 2);
    const low = hull < 35;
    const on = Math.floor(t * (low ? 6 : 1.5)) % 2 === 0;
    ctx.fillStyle = low ? '#ff4d6d' : '#7df9ff';
    if (on) ctx.fillRect(x - 1, y - art.station.height / 2 - 2, 3, 3);
  };

  return {
    update(dt, warp = 1) {
      t += dt;
      speedMul += (warp - speedMul) * Math.min(1, dt * 3);
      layers.forEach((layer) =>
        layer.stars.forEach((s) => {
          s.y += layer.speed * speedMul * dt;
          if (s.y > H) {
            s.y -= H;
            s.x = Math.round(Math.random() * W);
          }
        }),
      );
    },
    draw(ctx, hull = 100) {
      ctx.drawImage(nebula, 0, 0);
      layers.forEach((layer) =>
        layer.stars.forEach((s) => {
          ctx.globalAlpha = layer.alpha * (0.55 + 0.45 * Math.sin(t * 2 + s.phase));
          ctx.fillStyle = s.warm ? '#ffd9a8' : '#e8e4ff';
          const len = layer.size === 2 && speedMul > 1.5 ? Math.min(14, speedMul * 4) : layer.size;
          ctx.fillRect(s.x, Math.round(s.y), layer.size, len);
        }),
      );
      ctx.globalAlpha = 1;
      drawEarth(ctx);
      ctx.drawImage(atmosphere, 0, 0);
      drawStation(ctx, hull);
    },
  };
};
