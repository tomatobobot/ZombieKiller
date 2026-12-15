import { THREE } from '../engine/three.js';
import { roundRect, configureColorTex } from './canvas-utils.js';

const propCache = new Map();
function cachedPropTex(key, w, h, draw) {
  let tex = propCache.get(key);
  if (tex) return tex;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  tex = configureColorTex(new THREE.CanvasTexture(canvas), false);
  propCache.set(key, tex);
  return tex;
}

function createCrateLabelTexture(label, accentColor) {
  const text = label || '武器箱', accent = accentColor || '#0BF8FE';
  return cachedPropTex(`label:${text}:${accent}`, 384, 112, (ctx, w, h) => {
    roundRect(ctx, 8, 8, w - 16, h - 16, 26);
    ctx.fillStyle = 'rgba(10, 18, 38, 0.92)'; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = accent; ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 46px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    const labelWidth = ctx.measureText(text).width;
    if (labelWidth > w - 40) {
      ctx.font = `900 ${Math.floor(46 * (w - 40) / labelWidth)}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
}

export { createCrateLabelTexture };
