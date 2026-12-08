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

function createIceTexture() {
  return cachedPropTex('ice', 512, 512, (ctx, size) => {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#CEF8FF'); g.addColorStop(0.45, '#5AD2F4'); g.addColorStop(1, '#2B8EFF');
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.moveTo(((i * 97 + 31) % size), ((i * 151 + 47) % size));
      ctx.lineTo(((i * 211 + 83) % size), ((i * 179 + 19) % size));
      ctx.stroke();
    }
  });
}

function makeBarrelTexture(key, edge, mid, band, stripe, textColor, label, fontSize) {
  return cachedPropTex(key, 512, 512, (ctx, size) => {
    const g = ctx.createLinearGradient(0, 0, size, 0);
    g.addColorStop(0, edge); g.addColorStop(0.5, mid); g.addColorStop(1, edge);
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = band; ctx.fillRect(0, 196, size, 120);
    ctx.fillStyle = stripe;
    for (let x = -64; x < size + 64; x += 96) {
      ctx.beginPath(); ctx.moveTo(x, 196); ctx.lineTo(x + 48, 196); ctx.lineTo(x + 96, 316); ctx.lineTo(x + 48, 316); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = textColor; ctx.font = `900 ${fontSize}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, size / 2, 108);
  });
}

function createBarrelTexture() {
  return makeBarrelTexture('barrel', '#A31B1B', '#E6392F', '#FFC82C', '#181C24', '#FFFFFF', 'BOOM', 66);
}

function createCryoBarrelTexture() {
  return makeBarrelTexture('cryoBarrel', '#0C4A78', '#199AD9', '#B8F3FF', '#0A2E4D', '#E8FCFF', 'ICE', 72);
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

export { createIceTexture, createBarrelTexture, createCrateLabelTexture, createCryoBarrelTexture };
