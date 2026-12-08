import { CONFIG } from '../data/config.js';
import { THREE } from '../engine/three.js';
import { roundRect, configureColorTex } from './canvas-utils.js';

const cache = {};

function createBossArenaTexture() {
  if (cache.bossArena) return cache.bossArena;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const bg = ctx.createRadialGradient(cx, cy, 20, cx, cy, 256);
  bg.addColorStop(0, '#3C284F');
  bg.addColorStop(0.7, '#2A1D3B');
  bg.addColorStop(1, '#1C1328');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // 黄黑警示外环
  ctx.lineWidth = 22;
  ctx.strokeStyle = '#FFB703';
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([28, 24]);
  ctx.lineWidth = 22;
  ctx.strokeStyle = '#181420';
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 红色战术警告环与十字准星
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(255, 42, 85, 0.78)';
  ctx.beginPath();
  ctx.arc(cx, cy, 162, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255, 78, 78, 0.45)';
  ctx.beginPath();
  ctx.arc(cx, cy, 96, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - 130, cy);
  ctx.lineTo(cx + 130, cy);
  ctx.moveTo(cx, cy - 130);
  ctx.lineTo(cx, cy + 130);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  return cache.bossArena = configureColorTex(tex, false);
}

function createRoadTexture(lanes, biomeId) {
  const key = `${biomeId || 'harbor'}_${lanes || 4}`;
  cache._roadTexCache = cache._roadTexCache || {};
  if (cache._roadTexCache[key]) return cache._roadTexCache[key];

  const biome = (CONFIG && CONFIG.BIOMES && CONFIG.BIOMES[biomeId]) || {
    id: 'harbor',
    roadBase: '#1D273B',
    roadMid: '#2E3B55',
    roadEdgeA: '#E63946',
    roadEdgeB: '#F1FAEE',
    roadStripe: '#F7C948',
    laneColor: 'rgba(235, 245, 255, 0.72)',
    chevronColor: 'rgba(135, 215, 255, 0.18)'
  };

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const laneCount = Math.max(2, lanes || 4);
  const laneW = size / laneCount;

  const baseGrad = ctx.createLinearGradient(0, 0, size, 0);
  baseGrad.addColorStop(0, biome.roadBase);
  baseGrad.addColorStop(0.5, biome.roadMid);
  baseGrad.addColorStop(1, biome.roadBase);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < laneCount; i++) {
    const lx = i * laneW;
    const lg = ctx.createLinearGradient(lx, 0, lx + laneW, 0);
    lg.addColorStop(0, 'rgba(0,0,0,0.16)');
    lg.addColorStop(0.5, 'rgba(255,255,255,0.06)');
    lg.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = lg;
    ctx.fillRect(lx, 0, laneW, size);

    // 车道地面前进方向箭头 (指向 +Z 远方，即 canvas y 增大方向)
    const cx = lx + laneW * 0.5;
    ctx.strokeStyle = biome.chevronColor;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let cy = 180; cy < size; cy += 340) {
      ctx.beginPath();
      ctx.moveTo(cx - laneW * 0.16, cy);
      ctx.lineTo(cx, cy + 38);
      ctx.lineTo(cx + laneW * 0.16, cy);
      ctx.stroke();
    }
  }

  // 主题细节纹理：熔岩/生化工业格栅，冰川裂纹，赛博/星穹面板接缝
  if (biomeId === 'lava_foundry' || biomeId === 'toxic_swamp') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let y = 0; y < size; y += 64) {
      ctx.fillRect(48, y, size - 96, 6);
    }
  } else if (biomeId === 'arctic_glacier') {
    ctx.strokeStyle = 'rgba(180, 248, 255, 0.18)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const sx = 60 + Math.random() * (size - 120);
      const sy = Math.random() * size;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (Math.random() - 0.5) * 90, sy + 40 + Math.random() * 80);
      ctx.stroke();
    }
  } else if (biomeId === 'neon_cyber' || biomeId === 'orbital_deck') {
    ctx.fillStyle = 'rgba(11, 248, 254, 0.12)';
    for (let y = 0; y < size; y += 128) {
      ctx.fillRect(44, y, size - 88, 3);
    }
  }

  // 横向桥面伸缩缝
  ctx.fillStyle = 'rgba(10, 16, 28, 0.36)';
  for (let y = 0; y < size; y += 256) {
    ctx.fillRect(0, y, size, 5);
  }

  // 柔和纵向公路纹理
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let i = 0; i < 120; i++) {
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 48 + Math.random() * 80);
  }

  // 交替边缘路肩
  for (let y = 0; y < size; y += 128) {
    ctx.fillStyle = (y / 128) % 2 === 0 ? biome.roadEdgeA : biome.roadEdgeB;
    ctx.fillRect(0, y, 22, 128);
    ctx.fillRect(size - 22, y, 22, 128);
  }

  ctx.fillStyle = biome.roadStripe;
  ctx.fillRect(26, 0, 12, size);
  ctx.fillRect(size - 38, 0, 12, size);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.fillRect(42, 0, 4, size);
  ctx.fillRect(size - 46, 0, 4, size);

  // 车道虚线
  ctx.fillStyle = biome.laneColor;
  for (let i = 1; i < laneCount; i++) {
    const dx = i * laneW - 5;
    for (let y = 24; y < size; y += 128) {
      roundRect(ctx, dx, y, 10, 72, 5);
      ctx.fill();
    }
  }

  const tex = configureColorTex(new THREE.CanvasTexture(canvas), true);
  cache._roadTexCache[key] = tex;
  return tex;
}

function createSkyTexture(topHex, midHex, bottomHex) {
  const key = `${topHex || '#102A54'}_${midHex || '#3B6FA8'}_${bottomHex || '#8EC8F2'}`;
  cache._skyTexCache = cache._skyTexCache || {};
  if (cache._skyTexCache[key]) return cache._skyTexCache[key];
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, topHex || '#102A54');
  grad.addColorStop(0.45, midHex || '#3B6FA8');
  grad.addColorStop(0.72, bottomHex || '#8EC8F2');
  grad.addColorStop(1, topHex || '#102A54');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 16; i++) {
    const cx = Math.random() * 512;
    const cy = 185 + Math.random() * 145;
    const rx = 70 + Math.random() * 110;
    const ry = 12 + Math.random() * 20;
    const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    cg.addColorStop(0, 'rgba(255, 255, 255, 0.2)');
    cg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  return cache._skyTexCache[key] = configureColorTex(tex, false);
}

// The virtual city intentionally uses a moving grid. Liquids have dedicated renderers.
function createCyberGridTexture() {
  if(cache.cyberGrid) return cache.cyberGrid;
  const size=512,canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle = '#09071A';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(11, 248, 254, 0.32)';
  ctx.lineWidth = 2;
  for (let p = 0; p < size; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 42, 133, 0.5)';
  ctx.lineWidth = 4;
  for (let p = 0; p < size; p += 256) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  return cache.cyberGrid=configureColorTex(new THREE.CanvasTexture(canvas),true);
}

export {createBossArenaTexture,createRoadTexture,createSkyTexture,createCyberGridTexture};
