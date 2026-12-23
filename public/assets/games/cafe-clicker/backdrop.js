export const W = 640;
export const H = 520;
export const COUNTER_Y = 440;
export const LAMP = { x: 78, y: 150 };
export const SIGN = { x: 320, y: 242, text: 'CAFÉ DU RÉVERBÈRE' };

const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const surface = (dpr) => {
  const canvas = document.createElement('canvas');
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  return [canvas, g];
};

const gradient = (g, y0, y1, stops) => {
  const grad = g.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([at, color]) => grad.addColorStop(at, color));
  return grad;
};

export const STARS = (() => {
  const rand = rng(11);
  return Array.from({ length: 46 }, () => ({ x: rand() * W, y: rand() * 250, phase: rand() * 6.28, size: rand() > 0.85 ? 2 : 1 }));
})();

const drawSky = (g) => {
  const rand = rng(3);
  g.fillStyle = gradient(g, 0, 400, [[0, '#060513'], [0.55, '#1d1233'], [1, '#55263a']]);
  g.fillRect(0, 0, W, 440);
  g.fillStyle = '#ffe9b8';
  g.beginPath();
  g.arc(560, 52, 17, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#060513';
  g.beginPath();
  g.arc(568, 47, 15, 0, Math.PI * 2);
  g.fill();
  for (let x = -10; x < W; ) {
    const w = 24 + rand() * 30;
    const h = 30 + rand() * 60;
    g.fillStyle = '#150c1f';
    g.fillRect(x, 340 - h, w, h);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = `rgb(255 207 128 / ${0.25 + rand() * 0.4})`;
      g.fillRect(x + 4 + rand() * (w - 10), 340 - h + 6 + rand() * (h - 14), 3, 4);
    }
    x += w + 2;
  }
  g.fillStyle = '#100818';
  g.beginPath();
  [[500, 340], [512, 292], [524, 252], [530, 190], [534, 120], [538, 190], [544, 252], [556, 292], [568, 340], [556, 340], [540, 306], [534, 306], [528, 306], [512, 340]].forEach(([x, y], i) =>
    i ? g.lineTo(x, y) : g.moveTo(x, y),
  );
  g.closePath();
  g.fill();
  g.fillStyle = '#1c1229';
  g.fillRect(522, 188, 24, 4);
  g.fillRect(516, 250, 36, 5);
  g.fillStyle = '#17121c';
  g.fillRect(0, 340, W, 60);
  g.fillStyle = 'rgb(255 214 160 / 0.35)';
  for (let x = 6; x < W; x += 48) g.fillRect(x, 371, 24, 2);
  g.fillStyle = '#2e2431';
  g.fillRect(0, 400, W, 40);
  g.fillStyle = '#4b3c45';
  g.fillRect(0, 400, W, 3);
  g.strokeStyle = 'rgb(255 255 255 / 0.05)';
  g.lineWidth = 1;
  for (let x = 0; x < W; x += 22) {
    g.beginPath();
    g.moveTo(x, 403);
    g.lineTo(x - 6, 440);
    g.stroke();
  }
  for (let y = 414; y < 440; y += 13) g.fillRect(0, y, W, 1);
};

const drawRoof = (g) => {
  g.fillStyle = gradient(g, 66, 120, [[0, '#516074'], [1, '#2a323e']]);
  g.beginPath();
  g.moveTo(100, 122);
  g.lineTo(122, 66);
  g.lineTo(518, 66);
  g.lineTo(540, 122);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgb(0 0 0 / 0.25)';
  for (let y = 74; y < 122; y += 8) {
    g.beginPath();
    g.moveTo(100, y);
    g.lineTo(540, y);
    g.stroke();
  }
  g.fillStyle = 'rgb(255 255 255 / 0.18)';
  g.fillRect(122, 66, 396, 3);
  [[140, 44], [480, 44]].forEach(([x, y]) => {
    g.fillStyle = '#6b3a2a';
    g.fillRect(x, y, 20, 40);
    g.fillStyle = '#2a1c1a';
    g.fillRect(x - 3, y - 4, 26, 6);
    g.fillStyle = 'rgb(0 0 0 / 0.3)';
    for (let r = y + 8; r < y + 40; r += 8) g.fillRect(x, r, 20, 1);
  });
  [175, 440].forEach((x) => {
    g.fillStyle = '#2a323e';
    g.fillRect(x - 2, 76, 34, 36);
    g.fillStyle = '#ffd48a';
    g.fillRect(x + 3, 84, 24, 28);
    g.fillStyle = '#1a2028';
    g.fillRect(x + 14, 84, 2, 28);
    g.fillStyle = '#2a323e';
    g.beginPath();
    g.moveTo(x - 4, 80);
    g.lineTo(x + 15, 66);
    g.lineTo(x + 34, 80);
    g.closePath();
    g.fill();
  });
};

const drawUpperFloor = (g) => {
  g.fillStyle = gradient(g, 120, 218, [[0, '#7d6c5c'], [1, '#54463c']]);
  g.fillRect(110, 120, 420, 98);
  g.fillStyle = 'rgb(0 0 0 / 0.22)';
  g.fillRect(110, 120, 420, 4);
  g.fillStyle = 'rgb(255 235 200 / 0.12)';
  g.fillRect(110, 124, 420, 2);
  [170, 270, 370, 470].forEach((cx) => {
    g.fillStyle = '#12302b';
    g.fillRect(cx - 24, 132, 48, 74);
    g.fillStyle = gradient(g, 138, 204, [[0, '#ffd890'], [1, '#e0903f']]);
    g.fillRect(cx - 18, 138, 36, 66);
    g.fillStyle = '#12302b';
    g.fillRect(cx - 1, 138, 2, 66);
    g.fillRect(cx - 18, 168, 36, 2);
    g.fillStyle = '#1b3a34';
    g.fillRect(cx - 32, 138, 8, 66);
    g.fillRect(cx + 24, 138, 8, 66);
    g.fillStyle = '#10100f';
    g.fillRect(cx - 30, 200, 60, 3);
    for (let x = cx - 28; x <= cx + 28; x += 6) g.fillRect(x, 190, 1.5, 12);
  });
};

const drawFascia = (g) => {
  g.fillStyle = '#0f332c';
  g.fillRect(110, 218, 420, 34);
  g.strokeStyle = '#c9a14a';
  g.lineWidth = 2;
  g.strokeRect(116, 223, 408, 24);
  g.fillStyle = 'rgb(0 0 0 / 0.35)';
  g.fillRect(110, 248, 420, 4);
};

const drawAwning = (g) => {
  for (let i = 0, x = 106; x < 534; i++, x += 24) {
    g.fillStyle = i % 2 ? '#f2e4cb' : '#c4403a';
    g.fillRect(x, 252, 24, 26);
    g.beginPath();
    g.arc(x + 12, 278, 12, 0, Math.PI);
    g.fill();
  }
  g.fillStyle = gradient(g, 252, 292, [[0, 'rgb(0 0 0 / 0.15)'], [1, 'rgb(0 0 0 / 0)']]);
  g.fillRect(106, 252, 428, 40);
  g.fillStyle = gradient(g, 290, 340, [[0, 'rgb(0 0 0 / 0.5)'], [1, 'rgb(0 0 0 / 0)']]);
  g.fillRect(122, 290, 396, 50);
};

const drawVitrine = (g) => {
  g.fillStyle = gradient(g, 284, 440, [[0, '#ffd89a'], [0.5, '#d68a45'], [1, '#7c4020']]);
  g.fillRect(122, 284, 396, 156);
  [[330, 5], [372, 4]].forEach(([y]) => {
    g.fillStyle = '#4a2a16';
    g.fillRect(130, y, 380, 4);
  });
  const rand = rng(5);
  [320, 362].forEach((y, row) => {
    for (let x = 136; x < 500; x += 16 + rand() * 10) {
      const kind = rand();
      g.fillStyle = kind > 0.66 ? '#f4e6cf' : kind > 0.33 ? '#c4403a' : '#6b3d20';
      g.fillRect(x, y - (row ? 8 : 10), 8, row ? 8 : 10);
    }
  });
  [[240], [320], [400]].forEach(([x]) => {
    g.fillStyle = '#2a1c14';
    g.fillRect(x, 284, 1.5, 18);
    g.fillStyle = '#d9a441';
    g.beginPath();
    g.moveTo(x - 12, 312);
    g.lineTo(x + 13, 312);
    g.lineTo(x + 7, 298);
    g.lineTo(x - 6, 298);
    g.closePath();
    g.fill();
  });
  g.strokeStyle = '#0e2a24';
  g.lineWidth = 10;
  g.strokeRect(122, 284, 396, 160);
  [110, 518].forEach((x) => {
    g.fillStyle = gradient(g, 218, 440, [[0, '#8a7868'], [1, '#4b3f36']]);
    g.fillRect(x, 252, 12, 188);
  });
  g.fillStyle = '#3a2f2a';
  g.fillRect(110, 432, 420, 8);
};

const drawLamp = (g) => {
  const { x, y } = LAMP;
  g.fillStyle = '#1d1a22';
  g.fillRect(x - 4, y + 20, 8, 280);
  g.fillRect(x - 9, 420, 18, 20);
  g.fillRect(x - 6, 400, 12, 6);
  g.fillRect(x - 6, y + 14, 12, 6);
  g.fillStyle = '#2a2330';
  g.beginPath();
  g.moveTo(x - 14, y - 12);
  g.lineTo(x + 14, y - 12);
  g.lineTo(x + 18, y - 22);
  g.lineTo(x - 18, y - 22);
  g.closePath();
  g.fill();
  g.fillStyle = '#ffcf7a';
  g.fillRect(x - 12, y - 11, 24, 24);
  g.fillStyle = '#1d1a22';
  g.fillRect(x - 13, y - 11, 2, 24);
  g.fillRect(x + 11, y - 11, 2, 24);
  g.fillRect(x - 1, y - 11, 2, 24);
  g.fillRect(x - 14, y + 13, 28, 4);
};

const drawCounter = (g) => {
  g.fillStyle = gradient(g, 440, 472, [[0, '#d99a58'], [1, '#8a5428']]);
  g.fillRect(0, 440, W, 32);
  g.fillStyle = 'rgb(255 240 210 / 0.45)';
  g.fillRect(0, 440, W, 2);
  g.fillStyle = 'rgb(0 0 0 / 0.25)';
  g.fillRect(0, 470, W, 4);
  g.fillStyle = gradient(g, 472, 520, [[0, '#4a2a17'], [1, '#2a150b']]);
  g.fillRect(0, 472, W, 48);
  g.fillStyle = '#c9a14a';
  g.fillRect(0, 474, W, 3);
  g.strokeStyle = 'rgb(0 0 0 / 0.35)';
  g.lineWidth = 2;
  for (let x = 0; x < W; x += 80) g.strokeRect(x + 8, 486, 64, 28);
};

export const buildBackdrop = (dpr) => {
  const [sky, s] = surface(dpr);
  drawSky(s);
  const [facade, f] = surface(dpr);
  drawRoof(f);
  drawUpperFloor(f);
  drawFascia(f);
  drawVitrine(f);
  drawAwning(f);
  drawLamp(f);
  drawCounter(f);
  const [vignette, v] = surface(dpr);
  const shade = v.createRadialGradient(W / 2, H * 0.55, 160, W / 2, H * 0.55, 440);
  shade.addColorStop(0, 'rgb(0 0 0 / 0)');
  shade.addColorStop(1, 'rgb(5 2 12 / 0.55)');
  v.fillStyle = shade;
  v.fillRect(0, 0, W, H);
  return { sky, facade, vignette };
};
