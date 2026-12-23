import { W, H } from './config.js';

const make = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

export const createCrt = () => {
  const overlay = make(W, H);
  const g = overlay.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.13)';
  for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  const vignette = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.78);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.5)');
  g.fillStyle = vignette;
  g.fillRect(0, 0, W, H);

  let red = null;
  let cyan = null;

  const tinted = (target, source, color) => {
    const tg = target.getContext('2d');
    tg.globalCompositeOperation = 'copy';
    tg.drawImage(source, 0, 0);
    tg.globalCompositeOperation = 'multiply';
    tg.fillStyle = color;
    tg.fillRect(0, 0, target.width, target.height);
  };

  return {
    aberrate(ctx, canvas, amount) {
      if (!red || red.width !== canvas.width) {
        red = make(canvas.width, canvas.height);
        cyan = make(canvas.width, canvas.height);
      }
      tinted(red, canvas, '#ff0000');
      tinted(cyan, canvas, '#00ffff');
      const dx = Math.round(amount * (canvas.width / W));
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.55;
      ctx.drawImage(red, dx, 0);
      ctx.drawImage(cyan, -dx, 0);
      ctx.restore();
    },
    overlay(ctx) {
      ctx.drawImage(overlay, 0, 0, W, H);
    },
  };
};
