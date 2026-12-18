import { THREE } from '../engine/three.js';
import { configureColorTex } from './canvas-utils.js';

const cache = {};

const blastDecalCache = {};
let reticleTexCache = null;

function createContactShadowTexture() {
  if (cache._contactShadowTex) return cache._contactShadowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(5, 10, 20, 0.62)');
  g.addColorStop(0.55, 'rgba(5, 10, 20, 0.28)');
  g.addColorStop(1, 'rgba(5, 10, 20, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  cache._contactShadowTex = new THREE.CanvasTexture(canvas);
  return cache._contactShadowTex;
}

function createGlowSpriteTexture() {
  if (cache._glowTex) return cache._glowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.28, 'rgba(255, 255, 255, 0.85)');
  g.addColorStop(0.6, 'rgba(255, 255, 255, 0.28)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  cache._glowTex = new THREE.CanvasTexture(canvas);
  return cache._glowTex;
}

function createBlastDecalTexture(mode) {
  const key = mode === 'frost' ? 'frost' : 'scorch';
  if (blastDecalCache[key]) return blastDecalCache[key];

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, 4, c, c, c - 6);
  if (key === 'frost') {
    grad.addColorStop(0, 'rgba(220, 252, 255, 0.92)');
    grad.addColorStop(0.28, 'rgba(92, 224, 255, 0.72)');
    grad.addColorStop(0.65, 'rgba(30, 145, 220, 0.34)');
    grad.addColorStop(1, 'rgba(20, 90, 170, 0)');
  } else {
    grad.addColorStop(0, 'rgba(14, 12, 16, 0.92)');
    grad.addColorStop(0.32, 'rgba(32, 20, 18, 0.78)');
    grad.addColorStop(0.55, 'rgba(255, 108, 28, 0.34)');
    grad.addColorStop(0.8, 'rgba(38, 28, 26, 0.25)');
    grad.addColorStop(1, 'rgba(18, 16, 20, 0)');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, c - 4, 0, Math.PI * 2);
  ctx.fill();

  // 放射状焦痕裂纹 / 冰晶射线
  ctx.save();
  ctx.translate(c, c);
  for (let i = 0; i < 14; i++) {
    ctx.rotate((Math.PI * 2) / 14 + ((i % 3) - 1) * 0.08);
    ctx.beginPath();
    ctx.moveTo(10, -2);
    ctx.lineTo(c * (0.68 + (i % 4) * 0.07), 0);
    ctx.lineTo(10, 2);
    ctx.closePath();
    ctx.fillStyle = key === 'frost' ? 'rgba(185, 248, 255, 0.58)' : 'rgba(12, 10, 12, 0.55)';
    ctx.fill();
  }
  ctx.restore();

  const tex = configureColorTex(new THREE.CanvasTexture(canvas), false);
  blastDecalCache[key] = tex;
  return tex;
}


export const TARGET_RING_RATIO=108/128;

function createTargetReticleTexture() {
  if (reticleTexCache) return reticleTexCache;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, 12, c, c, c - 8);
  grad.addColorStop(0, 'rgba(255, 68, 34, 0.36)');
  grad.addColorStop(0.7, 'rgba(255, 96, 24, 0.14)');
  grad.addColorStop(1, 'rgba(255, 50, 20, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, c - 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 86, 40, 0.95)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(c, c, c * TARGET_RING_RATIO, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 208, 64, 0.92)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.48, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 218, 80, 0.92)';
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate((i * Math.PI) / 2);
    ctx.fillRect(-4, -c + 6, 8, 28);
    ctx.restore();
  }

  reticleTexCache = configureColorTex(new THREE.CanvasTexture(canvas), false);
  return reticleTexCache;
}

export { createContactShadowTexture, createGlowSpriteTexture, createBlastDecalTexture, createTargetReticleTexture };
