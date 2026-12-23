const cache = new Map();

export const sprite = (rows, palette, scale = 1) => {
  const key = `${rows.join('|')}::${JSON.stringify(palette)}::${scale}`;
  if (cache.has(key)) return cache.get(key);
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const g = canvas.getContext('2d');
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const color = palette[ch];
      if (!color) return;
      g.fillStyle = color;
      g.fillRect(x * scale, y * scale, scale, scale);
    }),
  );
  cache.set(key, canvas);
  return canvas;
};

export const frames = (list, palette, scale = 1) => list.map((rows) => sprite(rows, palette, scale));

export const drawSprite = (ctx, img, x, y, { scale = 1, flipX = false, rotation = 0, alpha = 1, center = true } = {}) => {
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  if (rotation) ctx.rotate(rotation);
  if (flipX) ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, center ? -w / 2 : 0, center ? -h / 2 : 0, w, h);
  ctx.restore();
};

export const tint = (img, color) => {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const g = canvas.getContext('2d');
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = color;
  g.fillRect(0, 0, img.width, img.height);
  return canvas;
};
