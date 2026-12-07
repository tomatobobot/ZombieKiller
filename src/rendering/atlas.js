import { Assets } from '../assets/asset-store.js';
import { THREE } from '../engine/three.js';
import {FRONTIER_REGIONS} from '../data/frontier-regions.js';

const cells = new Map();
const themeOrder = ['harbor', 'sunset_canyon', 'arctic_glacier', 'desert_ruins', 'neon_cyber', 'lava_foundry', 'toxic_swamp', 'orbital_deck',...FRONTIER_REGIONS.map(r=>r.biome)];
const mountainHorizons = { sunset_canyon: 'canyon_horizon_v2', arctic_glacier: 'glacier_horizon_v2', desert_ruins: 'desert_horizon_v2', lava_foundry: 'volcanic_horizon_v2' };
const frontierHorizons=Object.fromEntries(FRONTIER_REGIONS.map(r=>[r.biome,r.horizon]));

function atlasCell(key, columns, rows, column, row, horizon) {
  const id = `${key}:${column}:${row}`;
  if (cells.has(id)) return cells.get(id);
  const canvas = document.createElement('canvas');
  canvas.width = key.includes('_horizon_v') ? 2172 : key === 'terrain_cliffs_v1' ? 1024 : horizon ? 384 : 288;
  canvas.height = key.includes('_horizon_v') ? 724 : key === 'terrain_cliffs_v1' ? 512 : horizon ? 512 : 384;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cells.set(id, tex);
  Assets.onTextureReady(key, (source) => {
    const ctx = canvas.getContext('2d');
    const image = source.image;
    const sw = image.width / columns;
    const sh = image.height / rows;
    if(key==='roadside_props_v1') {tex.dispose();canvas.width=Math.round(sw);canvas.height=Math.round(sh);}
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, column * sw + 1, row * sh + 1, sw - 2, sh - 2, 0, 0, canvas.width, canvas.height);
    if (horizon) {
      // Blend the top into the existing dome; keep the horizon landmarks opaque.
      const fade = ctx.createLinearGradient(0, 0, 0, canvas.height);
      fade.addColorStop(0, 'rgba(255,255,255,0)');
      fade.addColorStop(0.22, 'rgba(255,255,255,1)');
      fade.addColorStop(0.88, 'rgba(255,255,255,1)');
      fade.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (Object.values({...mountainHorizons,...frontierHorizons}).includes(key)) {
        const sides = ctx.createLinearGradient(0, 0, canvas.width, 0);
        sides.addColorStop(0, 'rgba(255,255,255,0)');
        sides.addColorStop(0.1, 'rgba(255,255,255,1)');
        sides.addColorStop(0.9, 'rgba(255,255,255,1)');
        sides.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sides;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    tex.needsUpdate = true;
  });
  return tex;
}

function horizonTexture(biome) {
  const index = Math.max(0, themeOrder.indexOf(biome));
  const panorama=mountainHorizons[biome] || frontierHorizons[biome];
  const texture = panorama ? atlasCell(panorama, 1, 1, 0, 0, true)
    : biome === 'harbor' ? atlasCell('harbor_horizon_v2', 1, 1, 0, 0, true)
    : atlasCell('biome_horizons_v1', 4, 2, index % 4, Math.floor(index / 4), true);
  texture.wrapS = panorama ? THREE.ClampToEdgeWrapping : THREE.MirroredRepeatWrapping;
  texture.repeat.set(panorama ? 1 : biome === 'harbor' ? 3 : 8, 1);
  return texture;
}

function propTexture(index) {
  return atlasCell('roadside_props_v1', 4, 2, index % 4, Math.floor(index / 4), false);
}

function cliffTexture(index) { return atlasCell('terrain_cliffs_v1', 2, 2, index % 2, Math.floor(index / 2), false); }

  // Dispose only resources owned by a level. Shared source / atlas / cached textures survive.

export { horizonTexture, propTexture, cliffTexture, mountainHorizons, themeOrder };
