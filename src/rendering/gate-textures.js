import { roundRect, hexToRgba } from './canvas-utils.js';

function drawGateTexture(canvas, ctx, opts) {
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const color = opts.color || '#2D91FF';
  const badge = opts.badge || '增益门';
  const label = opts.label || '+1';
  const sub = opts.sub || '';
  const hasScrew = !!opts.hasScrew;
  const screwRatio = Math.max(0, Math.min(1, opts.screwRatio || 0));

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, hexToRgba(color, 0.88));
  grad.addColorStop(0.48, hexToRgba(color, 0.48));
  grad.addColorStop(1, hexToRgba(color, 0.92));

  roundRect(ctx, 14, 14, w - 28, h - 28, 34);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.stroke();

  ctx.save();
  roundRect(ctx, 18, 18, w - 36, h - 36, 30);
  ctx.clip();
  const shine = ctx.createLinearGradient(0, 0, w, h * 0.7);
  shine.addColorStop(0, 'rgba(255,255,255,0.3)');
  shine.addColorStop(0.4, 'rgba(255,255,255,0.06)');
  shine.addColorStop(0.7, 'rgba(255,255,255,0)');
  ctx.fillStyle = shine;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  roundRect(ctx, w * 0.16, 30, w * 0.68, 54, 27);
  ctx.fillStyle = 'rgba(8, 16, 36, 0.85)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge, w / 2, 57);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#FFFFFF';
  const fontSize = label.length >= 5 ? 72 : label.length >= 3 ? 98 : 132;
  ctx.font = `900 ${fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
  ctx.fillText(label, w / 2, hasScrew ? h * 0.49 : h * 0.54);
  ctx.restore();

  if (sub) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(sub, w / 2, hasScrew ? h * 0.71 : h * 0.79);
  }

  if (hasScrew) {
    const barX = 52;
    const barY = h - 64;
    const barW = w - 104;
    const barH = 22;
    roundRect(ctx, barX, barY, barW, barH, 11);
    ctx.fillStyle = 'rgba(6, 12, 26, 0.85)';
    ctx.fill();
    if (screwRatio > 0.01) {
      roundRect(ctx, barX + 3, barY + 3, Math.max(12, (barW - 6) * screwRatio), barH - 6, 8);
      ctx.fillStyle = '#6CFD0F';
      ctx.fill();
    }
  }
}

function createDoorTexture(canvas, ctx, kind, hp, maxHp) {
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (kind === 'LaserDoor') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255, 50, 88, 0.65)');
    g.addColorStop(0.5, 'rgba(255, 20, 60, 0.34)');
    g.addColorStop(1, 'rgba(255, 50, 88, 0.65)');
    ctx.fillStyle = g;
    roundRect(ctx, 12, 12, w - 24, h - 24, 24);
    ctx.fill();

    ctx.strokeStyle = '#FF6685';
    ctx.lineWidth = 10;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 190, 205, 0.85)';
    ctx.lineWidth = 7;
    for (let y = 64; y < h - 52; y += 64) {
      ctx.beginPath();
      ctx.moveTo(28, y);
      ctx.lineTo(w - 28, y);
      ctx.stroke();
    }
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#B0723B');
    g.addColorStop(0.5, '#8F5829');
    g.addColorStop(1, '#6E4019');
    ctx.fillStyle = g;
    roundRect(ctx, 12, 12, w - 24, h - 24, 22);
    ctx.fill();

    ctx.strokeStyle = '#532E10';
    ctx.lineWidth = 12;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(54, 28, 8, 0.65)';
    ctx.lineWidth = 6;
    for (let y = 84; y < h - 32; y += 84) {
      ctx.beginPath();
      ctx.moveTo(24, y);
      ctx.lineTo(w - 24, y);
      ctx.stroke();
    }
  }

  roundRect(ctx, w * 0.22, h * 0.34, w * 0.56, h * 0.32, 24);
  ctx.fillStyle = 'rgba(10, 16, 30, 0.88)';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 76px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(Math.max(0, Math.ceil(hp)).toString(), w / 2, h * 0.5);

  const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  roundRect(ctx, 48, h - 68, w - 96, 22, 11);
  ctx.fillStyle = 'rgba(0,0,0,0.68)';
  ctx.fill();
  roundRect(ctx, 52, h - 64, Math.max(12, (w - 104) * ratio), 14, 7);
  ctx.fillStyle = kind === 'LaserDoor' ? '#FF4E4E' : '#FFD23F';
  ctx.fill();
}

export { drawGateTexture, createDoorTexture };
