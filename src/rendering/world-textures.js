import { CONFIG } from '../data/config.js';
import { THREE } from '../engine/three.js';
import { roundRect, configureColorTex } from './canvas-utils.js';

const cache = {};

function createBuildingTexture(biomeId) {
  const key = biomeId || 'harbor';
  cache._buildingTexCache = cache._buildingTexCache || {};
  if (cache._buildingTexCache[key]) return cache._buildingTexCache[key];
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const palettes = {
    neon_cyber: ['#141038', '#09061C', 'rgba(255, 42, 133, 0.72)', 'rgba(11, 248, 254, 0.78)'],
    lava_foundry: ['#2D1B1C', '#180E10', 'rgba(255, 110, 28, 0.75)', 'rgba(255, 200, 60, 0.65)'],
    toxic_swamp: ['#1B2D22', '#0E1912', 'rgba(108, 253, 15, 0.65)', 'rgba(170, 255, 90, 0.55)'],
    orbital_deck: ['#182644', '#0B1326', 'rgba(0, 255, 204, 0.68)', 'rgba(115, 205, 255, 0.7)'],
    arctic_glacier: ['#4A799C', '#244A68', 'rgba(195, 248, 255, 0.65)', 'rgba(110, 231, 255, 0.6)'],
    sunset_canyon: ['#6B3E2E', '#3D2119', 'rgba(255, 180, 90, 0.45)', 'rgba(255, 130, 60, 0.35)'],
    desert_ruins: ['#7E6544', '#4A3924', 'rgba(255, 224, 150, 0.45)', 'rgba(215, 175, 100, 0.35)'],
    harbor: ['#223354', '#131E33', 'rgba(11, 248, 254, 0.55)', 'rgba(255, 214, 130, 0.52)']
  };
  const pal = palettes[key] || palettes.harbor;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, pal[0]);
  bg.addColorStop(1, pal[1]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  for (let y = 24; y < h - 24; y += 26) {
    for (let x = 18; x < w - 18; x += 28) {
      const lit = Math.random();
      if (lit > 0.48) {
        ctx.fillStyle = lit > 0.82 ? pal[2] : pal[3];
      } else {
        ctx.fillStyle = 'rgba(12, 18, 30, 0.65)';
      }
      roundRect(ctx, x, y, 16, 14, 3);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  cache._buildingTexCache[key] = configureColorTex(tex, true);
  return cache._buildingTexCache[key];
}

function createBossArenaTexture() {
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
  return configureColorTex(tex, false);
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
  return configureColorTex(tex, false);
}

function createSurfaceTexture(biomeId) {
  const key = biomeId || 'harbor';
  cache._surfaceTexCache = cache._surfaceTexCache || {};
  if (cache._surfaceTexCache[key]) return cache._surfaceTexCache[key];

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const tileBlobs = (count, minR, maxR, colorFn) => {
    for (let i = 0; i < count; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = minR + Math.random() * (maxR - minR);
      const col = colorFn(i);
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const px = x + ox;
          const py = y + oy;
          if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
          const g = ctx.createRadialGradient(px, py, 2, px, py, r);
          g.addColorStop(0, col[0]);
          g.addColorStop(0.55, col[1] || col[0]);
          g.addColorStop(1, col[2] || 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  };

  if (key === 'sunset_canyon') {
    ctx.fillStyle = '#733522';
    ctx.fillRect(0, 0, size, size);
    tileBlobs(36, 40, 95, (i) =>
      i % 2 === 0
        ? ['rgba(224, 134, 75, 0.24)', 'rgba(180, 90, 48, 0.14)', 'rgba(115, 53, 34, 0)']
        : ['rgba(58, 26, 18, 0.28)', 'rgba(72, 32, 22, 0.14)', 'rgba(58, 26, 18, 0)']
    );
  } else if (key === 'arctic_glacier') {
    ctx.fillStyle = '#9FE3F7';
    ctx.fillRect(0, 0, size, size);
    tileBlobs(34, 42, 96, () => ['rgba(240, 252, 255, 0.38)', 'rgba(145, 225, 250, 0.2)', 'rgba(145, 225, 250, 0)']);
    ctx.strokeStyle = 'rgba(24, 118, 168, 0.42)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 18; i++) {
      const sx = Math.random() * size;
      const sy = Math.random() * size;
      const ex = sx + (Math.random() - 0.5) * 140;
      const ey = sy + (Math.random() - 0.5) * 140;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
  } else if (key === 'neon_cyber') {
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
  } else if (key === 'lava_foundry') {
    ctx.fillStyle = '#240E0C';
    ctx.fillRect(0, 0, size, size);
    tileBlobs(28, 36, 88, (i) =>
      i % 3 === 0
        ? ['rgba(255, 225, 95, 0.72)', 'rgba(255, 94, 24, 0.5)', 'rgba(255, 50, 10, 0)']
        : ['rgba(255, 86, 20, 0.55)', 'rgba(190, 35, 12, 0.35)', 'rgba(80, 15, 10, 0)']
    );
    tileBlobs(20, 28, 64, () => ['rgba(24, 14, 16, 0.75)', 'rgba(32, 18, 20, 0.45)', 'rgba(24, 14, 16, 0)']);
  } else if (key === 'desert_ruins') {
    ctx.fillStyle = '#C79B52';
    ctx.fillRect(0, 0, size, size);
    tileBlobs(36, 44, 105, (i) =>
      i % 2 === 0
        ? ['rgba(245, 212, 145, 0.3)', 'rgba(220, 180, 105, 0.16)', 'rgba(199, 155, 82, 0)']
        : ['rgba(155, 112, 48, 0.24)', 'rgba(175, 132, 68, 0.12)', 'rgba(155, 112, 48, 0)']
    );
  } else if (key === 'toxic_swamp') {
    ctx.fillStyle = '#11291A';
    ctx.fillRect(0, 0, size, size);
    tileBlobs(32, 34, 84, (i) =>
      i % 2 === 0
        ? ['rgba(145, 255, 65, 0.55)', 'rgba(52, 214, 72, 0.32)', 'rgba(17, 41, 26, 0)']
        : ['rgba(25, 165, 95, 0.35)', 'rgba(15, 95, 55, 0.2)', 'rgba(17, 41, 26, 0)']
    );
  } else if (key === 'orbital_deck') {
    ctx.fillStyle = '#040714';
    ctx.fillRect(0, 0, size, size);
    tileBlobs(10, 60, 140, (i) =>
      i % 2 === 0
        ? ['rgba(45, 145, 255, 0.22)', 'rgba(28, 65, 150, 0.12)', 'rgba(4, 7, 20, 0)']
        : ['rgba(140, 70, 235, 0.2)', 'rgba(70, 35, 140, 0.1)', 'rgba(4, 7, 20, 0)']
    );
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = i % 7 === 0 ? '#78F5FF' : i % 11 === 0 ? '#FFE8A3' : 'rgba(255,255,255,0.85)';
      const r = i % 9 === 0 ? 2.4 : 1.3;
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#124D78';
    ctx.fillRect(0, 0, size, size);
    tileBlobs(48, 36, 100, () => ['rgba(145, 232, 255, 0.14)', 'rgba(145, 232, 255, 0.06)', 'rgba(145, 232, 255, 0)']);
  }

  const tex = configureColorTex(new THREE.CanvasTexture(canvas), true);
  cache._surfaceTexCache[key] = tex;
  return tex;
}

function createWaterTexture() {
  return createSurfaceTexture('harbor');
}

export { createBuildingTexture, createBossArenaTexture, createRoadTexture, createSkyTexture, createSurfaceTexture, createWaterTexture };
