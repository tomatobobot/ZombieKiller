import { THREE } from '../engine/three.js';
import { roundRect, configureColorTex } from './canvas-utils.js';

function createCrateTexture(label, accentColor) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#304670');
  g.addColorStop(1, '#1C2944');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = accentColor || '#0BF8FE';
  ctx.lineWidth = 20;
  roundRect(ctx, 18, 18, size - 36, size - 36, 36);
  ctx.stroke();

  roundRect(ctx, 46, 152, size - 92, 208, 32);
  ctx.fillStyle = 'rgba(9, 16, 34, 0.92)';
  ctx.fill();
  ctx.strokeStyle = accentColor || '#0BF8FE';
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 72px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label || '武器箱', size / 2, size / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.userData.levelOwned = true;
  return configureColorTex(tex, false);
}

function createIceTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#CEF8FF');
  g.addColorStop(0.45, '#5AD2F4');
  g.addColorStop(1, '#2B8EFF');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(Math.random() * size, Math.random() * size);
    ctx.lineTo(Math.random() * size, Math.random() * size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.userData.levelOwned = true;
  return configureColorTex(tex, false);
}

function createBarrelTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, size, 0);
  g.addColorStop(0, '#A31B1B');
  g.addColorStop(0.5, '#E6392F');
  g.addColorStop(1, '#A31B1B');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#FFC82C';
  ctx.fillRect(0, 196, size, 120);

  ctx.fillStyle = '#181C24';
  for (let x = -64; x < size + 64; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 196);
    ctx.lineTo(x + 48, 196);
    ctx.lineTo(x + 96, 316);
    ctx.lineTo(x + 48, 316);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 66px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BOOM', size / 2, 108);

  const tex = new THREE.CanvasTexture(canvas);
  tex.userData.levelOwned = true;
  return configureColorTex(tex, false);
}

function createCrateLabelTexture(label, accentColor) {
  const w = 384;
  const h = 112;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  roundRect(ctx, 8, 8, w - 16, h - 16, 26);
  ctx.fillStyle = 'rgba(10, 18, 38, 0.92)';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = accentColor || '#0BF8FE';
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 46px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const labelWidth = ctx.measureText(label || '武器箱').width;
  if (labelWidth > w - 40) {
    ctx.font = `900 ${Math.floor(46 * (w - 40) / labelWidth)}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label || '武器箱', w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.userData.levelOwned = true;
  return configureColorTex(tex, false);
}

function createCryoBarrelTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, size, 0);
  g.addColorStop(0, '#0C4A78');
  g.addColorStop(0.5, '#199AD9');
  g.addColorStop(1, '#0C4A78');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#B8F3FF';
  ctx.fillRect(0, 196, size, 120);

  ctx.fillStyle = '#0A2E4D';
  for (let x = -64; x < size + 64; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 196);
    ctx.lineTo(x + 48, 196);
    ctx.lineTo(x + 96, 316);
    ctx.lineTo(x + 48, 316);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#E8FCFF';
  ctx.font = '900 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ICE', size / 2, 108);

  const tex = new THREE.CanvasTexture(canvas);
  tex.userData.levelOwned = true;
  return configureColorTex(tex, false);
}

export { createCrateTexture, createIceTexture, createBarrelTexture, createCrateLabelTexture, createCryoBarrelTexture };
