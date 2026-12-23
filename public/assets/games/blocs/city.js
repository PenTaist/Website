import { W, H, GROUND_Y, CALM } from './config.js';
import { glyph, WORDS } from './glyphs.js';
import { rgba } from './cells.js';
import { createParticles, rand, lerp, clamp } from '../engine/fx.js';

export const THEMES = [
  { top: '#0a0620', mid: '#2a0f4a', low: '#8a2a8a', glow: '#ff3fa4', far: '#1d1040', near: '#0d0723', neon: ['#ff3fa4', '#35e6ff', '#ffd23f'] },
  { top: '#04101f', mid: '#0b2a4a', low: '#1a7a9a', glow: '#35e6ff', far: '#0d2442', near: '#061325', neon: ['#35e6ff', '#ff3fa4', '#7dffb2'] },
  { top: '#150a1e', mid: '#4a1530', low: '#d0602a', glow: '#ff9a3c', far: '#2e1236', near: '#150a1b', neon: ['#ff9a3c', '#ff4d6d', '#ffe27a'] },
  { top: '#03140f', mid: '#0a3a2e', low: '#228a6a', glow: '#4dff9a', far: '#0c2c2c', near: '#051719', neon: ['#4dff9a', '#35e6ff', '#ff3fa4'] },
  { top: '#1a0508', mid: '#4a0f1f', low: '#b0283e', glow: '#ff4d6d', far: '#2c0d1e', near: '#15060e', neon: ['#ff4d6d', '#ffd23f', '#d65bff'] },
  { top: '#070722', mid: '#1a1a5a', low: '#5a4ad0', glow: '#9b7bff', far: '#16164c', near: '#09092a', neon: ['#9b7bff', '#ff3fa4', '#35e6ff'] },
];

const LAYER_W = W + 70;
const PX = 3;

const seeded = (seed) => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const makeCanvas = (w, h) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
};

const buildSky = (theme) => {
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, theme.top);
  sky.addColorStop(0.55, theme.mid);
  sky.addColorStop(1, theme.low);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  const rng = seeded(7);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = rgba('#ffffff', rng() * 0.5 + 0.1);
    g.fillRect(Math.floor(rng() * W), Math.floor(rng() * 300), 1, 1);
  }
  const moon = g.createRadialGradient(350, 150, 4, 350, 150, 120);
  moon.addColorStop(0, rgba(theme.glow, 0.55));
  moon.addColorStop(0.2, rgba(theme.glow, 0.2));
  moon.addColorStop(1, rgba(theme.glow, 0));
  g.fillStyle = moon;
  g.fillRect(200, 0, 280, 300);
  g.fillStyle = rgba('#ffffff', 0.8);
  g.beginPath();
  g.arc(350, 150, 15, 0, Math.PI * 2);
  g.fill();
  return canvas;
};

const buildSkyline = (theme, { seed, minW, maxW, minH, maxH, color, windowChance, scale }) => {
  const canvas = makeCanvas(LAYER_W, GROUND_Y + 2);
  const g = canvas.getContext('2d');
  const rng = seeded(seed);
  const buildings = [];
  let x = -10;
  while (x < LAYER_W) {
    const w = Math.floor(lerp(minW, maxW, rng()));
    const h = Math.floor(lerp(minH, maxH, rng()));
    const top = GROUND_Y - h;
    const body = g.createLinearGradient(0, top, 0, GROUND_Y);
    body.addColorStop(0, color);
    body.addColorStop(1, rgba(theme.low, scale > 1 ? 0.35 : 0.5));
    g.fillStyle = body;
    g.fillRect(x, top, w, h + 2);
    g.fillStyle = rgba(theme.glow, scale > 1 ? 0.28 : 0.15);
    g.fillRect(x + w - 2, top, 2, h);
    g.fillRect(x, top, w, 1);
    if (rng() > 0.55) {
      g.fillStyle = color;
      g.fillRect(x + w / 2 - 1, top - 14, 2, 14);
    }
    const size = scale > 1 ? 4 : 2;
    for (let wy = top + 8; wy < GROUND_Y - 10; wy += size * 2.4) {
      for (let wx = x + 5; wx < x + w - 6; wx += size * 2.2) {
        if (rng() > windowChance) continue;
        const hue = rng();
        g.fillStyle = rgba(hue > 0.8 ? theme.neon[1] : hue > 0.4 ? '#ffe9a8' : theme.neon[0], 0.35 + rng() * 0.5);
        g.fillRect(Math.floor(wx), Math.floor(wy), size, size);
      }
    }
    buildings.push({ x, w, top });
    x += w + Math.floor(rng() * 6);
  }
  return { canvas, buildings };
};

const makeSign = (word, color, vertical) => {
  const chars = [...word];
  const gw = 5 * PX;
  const gh = 7 * PX;
  const gap = PX * 2;
  const w = (vertical ? gw : chars.length * gw + (chars.length - 1) * gap) + 12;
  const h = (vertical ? chars.length * gh + (chars.length - 1) * gap : gh) + 12;
  const make = (on) => {
    const canvas = makeCanvas(w + 24, h + 24);
    const g = canvas.getContext('2d');
    g.translate(12, 12);
    g.fillStyle = 'rgba(5, 3, 14, 0.8)';
    g.beginPath();
    g.roundRect(0, 0, w, h, 4);
    g.fill();
    g.save();
    g.shadowColor = color;
    g.shadowBlur = on ? 10 : 0;
    g.strokeStyle = on ? color : rgba(color, 0.18);
    g.lineWidth = 1.5;
    g.stroke();
    g.fillStyle = on ? color : rgba(color, 0.14);
    chars.forEach((char, i) => {
      const ox = 6 + (vertical ? 0 : i * (gw + gap));
      const oy = 6 + (vertical ? i * (gh + gap) : 0);
      glyph(char).forEach((row, y) =>
        [...row].forEach((cell, x) => cell === '#' && g.fillRect(ox + x * PX, oy + y * PX, PX - 0.5, PX - 0.5)),
      );
    });
    g.restore();
    return canvas;
  };
  return { on: make(true), off: make(false), w: w + 24, h: h + 24 };
};

const SIGN_SLOTS = [
  { x: 4, y: 360, vertical: true },
  { x: 40, y: 470, vertical: true },
  { x: 428, y: 330, vertical: true },
  { x: 388, y: 470, vertical: true },
  { x: 8, y: 6, vertical: false },
  { x: 410, y: 8, vertical: false },
  { x: 150, y: 150, vertical: false, title: true },
  { x: 260, y: 250, vertical: false, title: true },
];

const buildLayers = (theme) => ({
  sky: buildSky(theme),
  far: buildSkyline(theme, { seed: 11, minW: 24, maxW: 52, minH: 150, maxH: 330, color: theme.far, windowChance: 0.12, scale: 1 }).canvas,
  near: buildSkyline(theme, { seed: 29, minW: 44, maxW: 90, minH: 220, maxH: 470, color: theme.near, windowChance: 0.3, scale: 2 }).canvas,
});

const buildFog = (theme) => {
  const canvas = makeCanvas(W * 2, 120);
  const g = canvas.getContext('2d');
  const rng = seeded(3);
  for (let i = 0; i < 9; i++) {
    const x = rng() * W * 2;
    const grad = g.createRadialGradient(x, 80, 0, x, 80, 110);
    grad.addColorStop(0, rgba(theme.glow, 0.13));
    grad.addColorStop(1, rgba(theme.glow, 0));
    g.fillStyle = grad;
    g.fillRect(x - 110, 0, 220, 120);
  }
  return canvas;
};

export const createCity = () => {
  const layerCache = new Map();
  const fogCache = new Map();
  const particles = createParticles(160);
  let theme = 0;
  let previous = null;
  let fade = 0;
  let time = 0;
  let parallax = 0;
  const layersFor = (index) => {
    if (!layerCache.has(index)) {
      layerCache.set(index, buildLayers(THEMES[index]));
      fogCache.set(index, buildFog(THEMES[index]));
    }
    return layerCache.get(index);
  };

  const signs = SIGN_SLOTS.map((slot, i) => ({ ...slot, word: WORDS[i % WORDS.length], seed: i * 1.7, mode: ['steady', 'flicker', 'pulse'][i % 3], sprites: new Map() }));
  const signSprite = (sign, index) => {
    if (!sign.sprites.has(index)) sign.sprites.set(index, makeSign(sign.word, THEMES[index].neon[signs.indexOf(sign) % 3], sign.vertical));
    return sign.sprites.get(index);
  };
  const intensity = (sign) => {
    if (sign.mode === 'pulse') return 0.65 + 0.35 * Math.sin(time * 2.2 + sign.seed);
    if (sign.mode === 'flicker') {
      const phase = (time * 0.3 + sign.seed) % 1;
      if (phase < 0.07) return Math.floor(time * 22) % 2 ? 0.15 : 1;
      return 1;
    }
    return Math.sin(time * 0.9 + sign.seed) > -0.85 ? 1 : 0.2;
  };

  const drops = Array.from({ length: CALM ? 50 : 130 }, () => ({
    x: rand(-40, W + 40),
    y: rand(-H, GROUND_Y),
    speed: rand(520, 820),
    len: rand(8, 18),
    end: rand(GROUND_Y + 4, H - 4),
    front: Math.random() < 0.2,
  }));
  const ripples = [];

  const drawLayer = (ctx, layers, alpha, dx) => {
    ctx.globalAlpha = alpha;
    ctx.drawImage(layers.sky, 0, 0);
    ctx.drawImage(layers.far, -35 + dx * 0.4, 0);
    ctx.drawImage(layers.near, -35 + dx, 0);
    ctx.globalAlpha = 1;
  };

  const drawSigns = (ctx, index, title) => {
    signs.forEach((sign) => {
      if (sign.title && !title) return;
      const sprite = signSprite(sign, index);
      const k = intensity(sign);
      const x = sign.x - 12 + parallax * 12;
      ctx.drawImage(sprite.off, x, sign.y - 12);
      ctx.globalAlpha = k;
      ctx.drawImage(sprite.on, x, sign.y - 12);
      ctx.globalAlpha = 1;
    });
  };

  const drawGround = (ctx, layers, index, title) => {
    const theme_ = THEMES[index];
    const ground = ctx.createLinearGradient(0, GROUND_Y, 0, H);
    ground.addColorStop(0, rgba(theme_.near, 1));
    ground.addColorStop(1, '#05030c');
    ctx.fillStyle = ground;
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    const depth = H - GROUND_Y;
    const sx = 35 - parallax * 22;
    for (let y = 0; y < depth; y += 3) {
      ctx.globalAlpha = 0.42 * (1 - y / depth);
      const wobble = Math.sin(time * 2 + y * 0.9) * 2;
      ctx.drawImage(layers.near, sx, GROUND_Y - y - 3, W, 3, wobble, GROUND_Y + y, W, 3);
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    signs.forEach((sign) => {
      if (sign.title && !title) return;
      const color = THEMES[index].neon[signs.indexOf(sign) % 3];
      const k = intensity(sign) * 0.22;
      const grad = ctx.createLinearGradient(0, GROUND_Y, 0, H);
      grad.addColorStop(0, rgba(color, k));
      grad.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(sign.x + parallax * 12, GROUND_Y, sign.vertical ? 24 : 50, depth);
    });
    ctx.restore();
    const edge = ctx.createLinearGradient(0, GROUND_Y - 3, 0, GROUND_Y + 10);
    edge.addColorStop(0, rgba(THEMES[index].glow, 0));
    edge.addColorStop(0.3, rgba(THEMES[index].glow, 0.45));
    edge.addColorStop(1, rgba(THEMES[index].glow, 0));
    ctx.fillStyle = edge;
    ctx.fillRect(0, GROUND_Y - 3, W, 13);
    const fog = fogCache.get(index);
    ctx.globalAlpha = 0.9;
    const fx = -((time * 8) % W);
    ctx.drawImage(fog, fx, GROUND_Y - 100);
    ctx.drawImage(fog, fx + W * 2 - 1, GROUND_Y - 100);
    ctx.globalAlpha = 1;
  };

  return {
    get theme() {
      return theme;
    },
    setTheme(index) {
      const next = index % THEMES.length;
      if (next === theme) return;
      previous = theme;
      theme = next;
      fade = 1;
      layersFor(next);
    },
    setParallax(value) {
      parallax = lerp(parallax, clamp(value, -1, 1), 0.06);
    },
    update(dt) {
      time += dt;
      if (fade > 0) fade = Math.max(0, fade - dt / 1.6);
      drops.forEach((d) => {
        d.y += d.speed * dt;
        d.x -= d.speed * 0.1 * dt;
        if (d.y < d.end) return;
        if (!d.front) {
          ripples.push({ x: d.x, y: d.end, life: 0.6, max: 0.6 });
          if (ripples.length > 40) ripples.shift();
          if (Math.random() < 0.5 && !CALM) particles.emit({ x: d.x, y: d.end, count: 2, speed: [25, 70], angle: [-Math.PI * 0.85, -Math.PI * 0.15], life: [0.15, 0.3], size: [1, 2], color: '#bcd4ff', gravity: 260 });
        }
        d.y = rand(-60, -4);
        d.x = rand(-20, W + 60);
        d.end = rand(GROUND_Y + 4, H - 4);
      });
      ripples.forEach((r) => (r.life -= dt));
      while (ripples.length && ripples[0].life <= 0) ripples.shift();
      particles.update(dt);
    },
    draw(ctx, { title = false } = {}) {
      const layers = layersFor(theme);
      const dx = parallax * 22;
      if (fade > 0 && previous !== null) drawLayer(ctx, layersFor(previous), 1, dx);
      drawLayer(ctx, layers, fade > 0 ? 1 - fade : 1, dx);
      drawSigns(ctx, theme, title);
      drawGround(ctx, layers, theme, title);
      this.drawRain(ctx, false);
    },
    drawRain(ctx, front) {
      ctx.lineCap = 'round';
      ctx.lineWidth = front ? 1.6 : 1;
      ctx.strokeStyle = front ? 'rgba(190, 210, 255, 0.22)' : 'rgba(170, 195, 255, 0.34)';
      ctx.beginPath();
      drops.forEach((d) => {
        if (d.front !== front || d.y > d.end) return;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + d.len * 0.1, d.y + d.len * (front ? 1.8 : 1));
      });
      ctx.stroke();
      if (front) return;
      ctx.strokeStyle = 'rgba(200, 220, 255, 0.5)';
      ctx.lineWidth = 1;
      ripples.forEach((r) => {
        const p = 1 - r.life / r.max;
        ctx.globalAlpha = (1 - p) * 0.7;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, 2 + p * 11, 1 + p * 3, 0, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
      particles.draw(ctx);
    },
  };
};
