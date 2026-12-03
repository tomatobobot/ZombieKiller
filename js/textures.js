(function (global) {
  'use strict';

  const DLY = (global.DLY = global.DLY || {});

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function hexToRgba(hex, alpha) {
    const h = (hex || '#2D91FF').replace('#', '');
    const num = parseInt(h, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function configureColorTex(tex, repeat) {
    if (global.THREE && THREE.sRGBEncoding) {
      tex.encoding = THREE.sRGBEncoding;
    }
    if (repeat) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    } else {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
    }
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }

  function createContactShadowTexture() {
    if (DLY._contactShadowTex) return DLY._contactShadowTex;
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

    DLY._contactShadowTex = new THREE.CanvasTexture(canvas);
    return DLY._contactShadowTex;
  }

  function createBuildingTexture(biomeId) {
    const key = biomeId || 'harbor';
    DLY._buildingTexCache = DLY._buildingTexCache || {};
    if (DLY._buildingTexCache[key]) return DLY._buildingTexCache[key];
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
    DLY._buildingTexCache[key] = configureColorTex(tex, true);
    return DLY._buildingTexCache[key];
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
    DLY._roadTexCache = DLY._roadTexCache || {};
    if (DLY._roadTexCache[key]) return DLY._roadTexCache[key];

    const biome = (DLY.CONFIG && DLY.CONFIG.BIOMES && DLY.CONFIG.BIOMES[biomeId]) || {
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
    DLY._roadTexCache[key] = tex;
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
    DLY._surfaceTexCache = DLY._surfaceTexCache || {};
    if (DLY._surfaceTexCache[key]) return DLY._surfaceTexCache[key];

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
    DLY._surfaceTexCache[key] = tex;
    return tex;
  }

  function createWaterTexture() {
    return createSurfaceTexture('harbor');
  }

  function createGlowSpriteTexture() {
    if (DLY._glowTex) return DLY._glowTex;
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

    DLY._glowTex = new THREE.CanvasTexture(canvas);
    return DLY._glowTex;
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
    return configureColorTex(tex, false);
  }

  const blastDecalCache = {};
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

  let reticleTexCache = null;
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
    ctx.arc(c, c, c - 20, 0, Math.PI * 2);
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

  DLY.Assets = {
    textures: {},
    aspects: {
      zombie_boss: 346 / 456,
      prop_crate: 440 / 299,
      tank_support: 414 / 512,
      sky_apocalypse: 16 / 9
    },
    sheetMeta: {
      zombie_normal_sheet: { frames: 4, aspect: 320 / 384 },
      zombie_brute_sheet: { frames: 4, aspect: 360 / 400 },
      zombie_boss_sheet: { frames: 4, aspect: 360 / 420 },
      zombie_bomber_sheet_v1: { frames: 4, aspect: 0.75 }
    },
    loadedKeys: {},
    _listeners: {},
    onTextureReady(key, cb) {
      if (this.loadedKeys[key] && this.textures[key]) {
        cb(this.textures[key]);
        return () => {};
      }
      if (!this._listeners[key]) this._listeners[key] = [];
      this._listeners[key].push(cb);
      return () => {
        const list = this._listeners[key];
        if (!list) return;
        const index = list.indexOf(cb);
        if (index >= 0) list.splice(index, 1);
      };
    },
    bossImg: null,
    ready: false
  };

  function preloadGameAssets() {
    if (DLY.Assets._started || !global.THREE) return;
    DLY.Assets._started = true;

    const loader = new THREE.TextureLoader();
    const manifest = {
      zombie_boss: './assets/zombie_boss.png',
      zombie_normal_sheet: './assets/zombie_normal_sheet.png',
      zombie_brute_sheet: './assets/zombie_brute_sheet.png',
      zombie_boss_sheet: './assets/zombie_boss_sheet.png',
      prop_crate: './assets/prop_crate.png',
      tank_support: './assets/tank_support.png',
      sky_apocalypse: './assets/sky_apocalypse.png',
      biome_horizons_v1: './assets/biome_horizons_v1.png',
      roadside_props_v1: './assets/roadside_props_v1.png',
      survivors_sheet_v1: './assets/survivors_sheet_v1.png',
      zombie_bomber_sheet_v1: './assets/zombie_bomber_sheet_v1.png'
    };

    Object.entries(manifest).forEach(([key, url]) => {
      loader.load(url, (tex) => {
        if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        DLY.Assets.textures[key] = tex;
        DLY.Assets.loadedKeys[key] = true;
        if (tex.image && tex.image.width && tex.image.height) {
          DLY.Assets.aspects[key] = tex.image.width / tex.image.height;
          if (DLY.Assets.sheetMeta[key]) {
            const frames = DLY.Assets.sheetMeta[key].frames || 4;
            DLY.Assets.sheetMeta[key].aspect = (tex.image.width / frames) / tex.image.height;
          }
        }
        const cbs = DLY.Assets._listeners[key];
        if (cbs) {
          for (const cb of cbs) cb(tex);
          delete DLY.Assets._listeners[key];
        }
      });
    });

    const bossImg = new Image();
    bossImg.onload = () => {
      DLY.Assets.bossImg = bossImg;
    };
    bossImg.src = manifest.zombie_boss;
  }

  DLY.Textures = {
    preloadGameAssets,
    createContactShadowTexture,
    createBuildingTexture,
    createBossArenaTexture,
    createRoadTexture,
    createSkyTexture,
    createSurfaceTexture,
    createWaterTexture,
    createGlowSpriteTexture,
    drawGateTexture,
    createDoorTexture,
    createCrateTexture,
    createCrateLabelTexture,
    createIceTexture,
    createBarrelTexture,
    createCryoBarrelTexture,
    createBlastDecalTexture,
    createTargetReticleTexture
  };
})(window);
