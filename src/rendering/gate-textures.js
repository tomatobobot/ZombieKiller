import { roundRect } from './canvas-utils.js';
import { Assets } from '../assets/asset-store.js';

function paintPanel(ctx, cell, w, h) {
  const image = Assets.textures.barrier_props_v1?.image;
  if (!image) return;
  const sw = image.width/2, sh = image.height/2;
  ctx.drawImage(image, cell%2*sw+2, Math.floor(cell/2)*sh+2, sw-4, sh-4, 0, 0, w, h);
}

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

  ctx.save();
  roundRect(ctx, 8, 8, w-16, h-16, 20);
  ctx.clip();
  paintPanel(ctx, opts.negative ? 3 : 2, w, h);
  if (!opts.negative) {
    // The neutral metal panel takes the existing reward color on every flip.
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
  }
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

  paintPanel(ctx, kind === 'LaserDoor' ? 1 : 0, w, h);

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
