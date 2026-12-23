export const drawMedal = (ctx, x, y, medal, time) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.moveTo(-18, -44);
  ctx.lineTo(-4, -44);
  ctx.lineTo(8, 0);
  ctx.lineTo(-6, 0);
  ctx.fill();
  ctx.fillStyle = '#2b6cb0';
  ctx.beginPath();
  ctx.moveTo(18, -44);
  ctx.lineTo(4, -44);
  ctx.lineTo(-8, 0);
  ctx.lineTo(6, 0);
  ctx.fill();

  const grad = ctx.createRadialGradient(-8, -8, 2, 0, 0, 30);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.35, medal.color);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.6)');
  ctx.fillStyle = medal.color;
  ctx.beginPath();
  ctx.arc(0, 8, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = grad;
  ctx.globalAlpha = 0.6;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 8, 21, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 7 : 16;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * r, 8 + Math.sin(a) * r);
  }
  ctx.fill();

  const shine = ((time * 0.6) % 2) * 80 - 40;
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 8, 28, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.transform(1, 0, -0.5, 1, 0, 0);
  ctx.fillRect(shine, -30, 8, 80);
  ctx.restore();
  ctx.restore();
};
