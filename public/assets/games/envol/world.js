import { rand, randInt } from '../engine/fx.js';
import { WIDTH, HEIGHT, GROUND } from './config.js';

const TILE = 840;
const TAU = Math.PI * 2;

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

const ridge = (x, base, parts) => parts.reduce((sum, [amp, k, phase]) => sum + amp * Math.sin((TAU * k * x) / TILE + phase), base);

const skyLayer = () => {
  const c = canvas(WIDTH, HEIGHT);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, HEIGHT);
  grad.addColorStop(0, '#060a1d');
  grad.addColorStop(0.5, '#14224d');
  grad.addColorStop(0.85, '#2c3566');
  grad.addColorStop(1, '#4a3a5e');
  g.fillStyle = grad;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  const glow = g.createRadialGradient(WIDTH * 0.72, 105, 4, WIDTH * 0.72, 105, 150);
  glow.addColorStop(0, 'rgba(210, 225, 255, 0.4)');
  glow.addColorStop(1, 'rgba(210, 225, 255, 0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, WIDTH, 300);
  g.fillStyle = '#f2f5ff';
  g.beginPath();
  g.arc(WIDTH * 0.72, 105, 28, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(150, 165, 205, 0.55)';
  [[-9, -6, 6], [8, 4, 8], [-4, 12, 4], [10, -10, 3]].forEach(([dx, dy, r]) => {
    g.beginPath();
    g.arc(WIDTH * 0.72 + dx, 105 + dy, r, 0, TAU);
    g.fill();
  });
  g.fillStyle = '#14224d';
  g.beginPath();
  g.arc(WIDTH * 0.72 + 14, 105 - 4, 24, 0, TAU);
  g.globalAlpha = 0.18;
  g.fill();
  return c;
};

const mountainLayer = () => {
  const h = 280;
  const c = canvas(TILE, h);
  const g = c.getContext('2d');
  const parts = [[48, 2, 1], [32, 5, 2], [14, 11, 0.5]];
  g.fillStyle = '#1d2a5a';
  g.beginPath();
  g.moveTo(0, h);
  for (let x = 0; x <= TILE; x += 4) g.lineTo(x, h - ridge(x, 120, parts));
  g.lineTo(TILE, h);
  g.fill();
  g.fillStyle = '#b4c4f0';
  for (let x = 0; x < TILE; x += 4) {
    const peak = ridge(x, 120, parts);
    if (peak > 135) g.fillRect(x, h - peak, 4, (peak - 135) * 0.55 + 2);
  }
  return c;
};

const pine = (g, x, base, size) => {
  g.fillStyle = '#0d1636';
  for (let i = 0; i < 3; i++) {
    const w = size * (1 - i * 0.22);
    const y = base - size * 0.7 * i * 0.8;
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.lineTo(x + w / 2, y);
    g.lineTo(x, y - size * 0.7);
    g.fill();
  }
  g.fillStyle = '#c8d6f5';
  g.fillRect(x - 1, base - size * 1.9, 2, 2);
};

const hillLayer = () => {
  const h = 200;
  const c = canvas(TILE, h);
  const g = c.getContext('2d');
  const parts = [[22, 3, 0.4], [12, 7, 2.2]];
  g.fillStyle = '#121b43';
  g.beginPath();
  g.moveTo(0, h);
  for (let x = 0; x <= TILE; x += 4) g.lineTo(x, h - ridge(x, 70, parts));
  g.lineTo(TILE, h);
  g.fill();
  g.fillStyle = '#dbe6ff';
  for (let x = 0; x < TILE; x += 4) g.fillRect(x, h - ridge(x, 70, parts), 4, 3);
  for (let x = 20; x < TILE; x += 38 + ((x * 13) % 22)) {
    const base = h - ridge(x, 70, parts) + 6;
    const size = 20 + ((x * 7) % 14);
    [-TILE, 0, TILE].forEach((off) => pine(g, x + off, base, size));
  }
  return c;
};

const house = (g, x, base, w, h, lit) => {
  g.fillStyle = '#1b1f45';
  g.fillRect(x, base - h, w, h);
  g.fillStyle = '#232857';
  g.fillRect(x + w - 4, base - h, 4, h);
  g.fillStyle = '#1b1f45';
  g.beginPath();
  g.moveTo(x - 6, base - h);
  g.lineTo(x + w / 2, base - h - w * 0.45);
  g.lineTo(x + w + 6, base - h);
  g.fill();
  g.fillStyle = '#e8f0ff';
  g.beginPath();
  g.moveTo(x - 7, base - h + 2);
  g.lineTo(x + w / 2, base - h - w * 0.45 - 2);
  g.lineTo(x + w + 7, base - h + 2);
  g.lineTo(x + w + 7, base - h - 3);
  g.lineTo(x + w / 2, base - h - w * 0.45 - 6);
  g.lineTo(x - 7, base - h - 3);
  g.fill();
  g.fillStyle = '#10142f';
  g.fillRect(x + w * 0.7, base - h - w * 0.5, 7, 16);
  g.fillStyle = '#e8f0ff';
  g.fillRect(x + w * 0.7 - 1, base - h - w * 0.5 - 2, 9, 3);
  const cols = Math.max(1, Math.floor(w / 18));
  for (let i = 0; i < cols; i++) {
    const wx = x + 6 + i * ((w - 12) / cols) + 2;
    const wy = base - h + 8;
    if (!lit[i % lit.length]) {
      g.fillStyle = '#2b3166';
      g.fillRect(wx, wy, 8, 10);
      continue;
    }
    const glow = g.createRadialGradient(wx + 4, wy + 5, 1, wx + 4, wy + 5, 18);
    glow.addColorStop(0, 'rgba(255, 190, 90, 0.5)');
    glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
    g.fillStyle = glow;
    g.fillRect(wx - 14, wy - 13, 36, 36);
    g.fillStyle = '#ffc468';
    g.fillRect(wx, wy, 8, 10);
    g.fillStyle = '#7a4318';
    g.fillRect(wx + 3, wy, 2, 10);
    g.fillRect(wx, wy + 4, 8, 1);
  }
};

const houseLayer = () => {
  const h = 160;
  const c = canvas(TILE, h);
  const g = c.getContext('2d');
  g.fillStyle = '#10142f';
  g.fillRect(0, h - 22, TILE, 22);
  g.fillStyle = '#e8f0ff';
  g.fillRect(0, h - 24, TILE, 3);
  const count = 7;
  for (let i = 0; i < count; i++) {
    const w = randInt(40, 62);
    const x = 12 + i * (TILE / count) + randInt(0, 22);
    house(g, x, h - 20, w, randInt(30, 52), [Math.random() > 0.3, Math.random() > 0.5, Math.random() > 0.4]);
  }
  return c;
};

const roofLayer = () => {
  const c = canvas(TILE, 120);
  const g = c.getContext('2d');
  const w = 105;
  for (let i = 0; i < TILE / w; i++) {
  [-TILE, 0, TILE].forEach((off) => {
    const x = i * w + off;
    const apex = 120 - 64 + ((i * 11) % 10);
    g.fillStyle = '#0b1029';
    g.beginPath();
    g.moveTo(x - 20, 120);
    g.lineTo(x + w / 2, apex);
    g.lineTo(x + w + 20, 120);
    g.fill();
    g.fillStyle = '#eaf1ff';
    g.beginPath();
    g.moveTo(x - 20, 120);
    g.lineTo(x + w / 2, apex);
    g.lineTo(x + w + 20, 120);
    g.lineTo(x + w + 20, 120 - 8);
    g.lineTo(x + w / 2, apex + 12);
    g.lineTo(x - 20, 120 - 8);
    g.fill();
    g.fillStyle = '#c3d3f4';
    g.beginPath();
    g.moveTo(x - 20, 120);
    g.lineTo(x + w / 2, apex + 10);
    g.lineTo(x + w / 2, apex + 18);
    g.lineTo(x - 14, 120);
    g.fill();
    g.fillStyle = '#ffc468';
    g.fillRect(x + w / 2 - 6, 120 - 38, 12, 14);
    g.fillStyle = '#7a4318';
    g.fillRect(x + w / 2 - 1, 120 - 38, 2, 14);
  });
  }
  return c;
};

const stripImage = (top, mid) => {
  const c = canvas(8, 220);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 220);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(0.25, mid);
  grad.addColorStop(0.6, top);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 8, 220);
  return c;
};

export const createWorld = (reduced) => {
  const sky = skyLayer();
  const layers = [
    { img: mountainLayer(), factor: 0.04, y: GROUND - 250 },
    { img: hillLayer(), factor: 0.1, y: GROUND - 150 },
    { img: houseLayer(), factor: 0.28, y: GROUND - 120 },
  ];
  const roofs = roofLayer();
  const stars = Array.from({ length: 90 }, () => ({ x: rand(0, WIDTH), y: rand(0, GROUND - 200), r: rand(0.6, 1.6), p: rand(0, TAU), s: rand(1, 3) }));
  const flakes = Array.from({ length: reduced ? 50 : 110 }, () => ({
    x: rand(0, WIDTH),
    y: rand(0, HEIGHT),
    r: rand(0.8, 2.6),
    vy: rand(18, 55),
    p: rand(0, TAU),
  }));
  const auroraStrips = [stripImage('rgba(90, 255, 170, 0.9)', 'rgba(60, 200, 160, 0.5)'), stripImage('rgba(170, 120, 255, 0.8)', 'rgba(110, 90, 220, 0.4)')];
  const aurora = { time: 0, next: rand(8, 16), life: 0 };
  let shooting = null;
  let nextShoot = rand(4, 9);
  let offset = 0;
  let clock = 0;

  const drawTile = (ctx, img, off, y) => {
    const x = -(off % TILE);
    ctx.drawImage(img, x, y);
    ctx.drawImage(img, x + TILE, y);
  };

  return {
    update(dt, speed, wind = 0) {
      clock += dt;
      offset += speed * dt;
      flakes.forEach((f) => {
        f.p += dt;
        f.y += (f.vy + wind * 0.4) * dt * (0.6 + f.r * 0.3);
        f.x += (Math.sin(f.p * 1.3) * 12 - speed * 0.25) * dt * (0.5 + f.r * 0.3);
        if (f.y > HEIGHT) {
          f.y = -4;
          f.x = rand(0, WIDTH);
        }
        if (f.y < -10) f.y = HEIGHT;
        if (f.x < -4) f.x = WIDTH + 4;
        if (f.x > WIDTH + 4) f.x = -4;
      });
      if (aurora.life > 0) aurora.life -= dt;
      else if ((aurora.next -= dt) <= 0) {
        aurora.life = rand(9, 14);
        aurora.total = aurora.life;
        aurora.next = rand(26, 42);
      }
      aurora.time += dt;
      if (shooting) {
        shooting.x += shooting.vx * dt;
        shooting.y += shooting.vy * dt;
        shooting.life -= dt;
        if (shooting.life <= 0) shooting = null;
      } else if ((nextShoot -= dt) <= 0) {
        shooting = { x: rand(WIDTH * 0.3, WIDTH), y: rand(10, 160), vx: -rand(260, 380), vy: rand(80, 140), life: 0.9 };
        nextShoot = rand(7, 16);
      }
    },
    drawBack(ctx) {
      ctx.drawImage(sky, 0, 0);
      stars.forEach((s) => {
        ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(clock * s.s * 0.6 + s.p));
        ctx.fillStyle = '#fff';
        ctx.fillRect(s.x, s.y, s.r, s.r);
      });
      ctx.globalAlpha = 1;
      if (aurora.life > 0) {
        const env = Math.min(1, aurora.life, aurora.total - aurora.life) * 0.3;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, env) * 0.55;
        const n = 42;
        for (let k = 0; k < n; k++) {
          const x = (k * WIDTH) / n;
          const y = 70 + Math.sin(k * 0.35 + aurora.time * 0.5) * 34 + Math.sin(k * 0.13 - aurora.time * 0.3) * 24;
          const tall = 150 + Math.sin(k * 0.5 + aurora.time * 0.8) * 40;
          ctx.drawImage(auroraStrips[k % 7 < 5 ? 0 : 1], x, y, WIDTH / n + 1, tall);
        }
        ctx.restore();
      }
      if (shooting) {
        const { x, y, vx, vy, life } = shooting;
        const grad = ctx.createLinearGradient(x, y, x - vx * 0.18, y - vy * 0.18);
        grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, life * 2)})`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - vx * 0.18, y - vy * 0.18);
        ctx.stroke();
      }
      layers.forEach(({ img, factor, y }) => drawTile(ctx, img, offset * factor, y));
    },
    drawRoofs(ctx) {
      drawTile(ctx, roofs, offset, GROUND - 56);
      ctx.fillStyle = '#0b1029';
      ctx.fillRect(0, GROUND + 60, WIDTH, HEIGHT - GROUND - 60);
    },
    drawSnow(ctx, front) {
      ctx.fillStyle = '#fff';
      flakes.forEach((f) => {
        if (f.r >= 1.6 !== front) return;
        ctx.globalAlpha = front ? 0.85 : 0.55;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, TAU);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    },
  };
};
