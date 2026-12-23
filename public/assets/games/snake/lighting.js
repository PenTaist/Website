export const createLighting = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');

  return {
    draw(ctx, lights, darkness = 0.84) {
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, width, height);
      g.fillStyle = `rgba(6, 3, 2, ${darkness})`;
      g.fillRect(0, 0, width, height);
      g.globalCompositeOperation = 'destination-out';
      lights.forEach(({ x, y, radius }) => {
        const grad = g.createRadialGradient(x, y, radius * 0.08, x, y, radius);
        grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
        grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.55)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        g.fillStyle = grad;
        g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      });
      ctx.drawImage(canvas, 0, 0, width, height);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      lights.forEach(({ x, y, radius, glow = 0.1, color = '255, 150, 60' }) => {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, radius * 0.7);
        grad.addColorStop(0, `rgba(${color}, ${glow})`);
        grad.addColorStop(1, `rgba(${color}, 0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      });
      ctx.restore();
    },
  };
};
