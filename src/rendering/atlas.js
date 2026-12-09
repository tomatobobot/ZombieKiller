import { Assets } from '../assets/asset-store.js';
import { THREE } from '../engine/three.js';
import {FRONTIER_MAPS} from '../data/frontier-regions.js';
import {TERRAIN_PROFILES} from '../data/terrain-profiles.js';

const horizons=new Map();
const IDLE_HORIZONS=2;
const themeOrder = ['harbor', 'sunset_canyon', 'arctic_glacier', 'desert_ruins', 'neon_cyber', 'lava_foundry', 'toxic_swamp', 'orbital_deck',...FRONTIER_MAPS.map(r=>r.biome)];
const mountainHorizons = { sunset_canyon: 'canyon_horizon_v2', arctic_glacier: 'glacier_horizon_v2', desert_ruins: 'desert_horizon_v2', lava_foundry: 'volcanic_horizon_v2' };
const frontierHorizons=Object.fromEntries(FRONTIER_MAPS.map(r=>[r.biome,r.horizon]));
const gradedHorizons=new Set(['mirror_reservoir','blacksand_shipyard','rainforest_citadel','overgrown_city']);

function atlasCell(key,columns,rows,column,row,groundFade=[.88,1]) {
  const canvas = document.createElement('canvas');
  canvas.width = key.includes('_horizon_v') ? 2172 : 384;
  canvas.height = key.includes('_horizon_v') ? 724 : 512;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const cancel=Assets.onTextureReady(key, (source) => {
    const ctx = canvas.getContext('2d');
    const image = source.image;
    const sw = image.width / columns;
    const sh = image.height / rows;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, column * sw + 1, row * sh + 1, sw - 2, sh - 2, 0, 0, canvas.width, canvas.height);
    // Blend the top into the existing dome; keep the horizon landmarks opaque.
    const fade = ctx.createLinearGradient(0, 0, 0, canvas.height);
    fade.addColorStop(0, 'rgba(255,255,255,0)');
    fade.addColorStop(0.22, 'rgba(255,255,255,1)');
    fade.addColorStop(groundFade[0], 'rgba(255,255,255,1)');
    fade.addColorStop(groundFade[1], 'rgba(255,255,255,0)');
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if(Object.values({...mountainHorizons,...frontierHorizons}).includes(key)) {
      const sides = ctx.createLinearGradient(0, 0, canvas.width, 0);
      sides.addColorStop(0, 'rgba(255,255,255,0)');
      sides.addColorStop(0.1, 'rgba(255,255,255,1)');
      sides.addColorStop(0.9, 'rgba(255,255,255,1)');
      sides.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sides;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.globalCompositeOperation = 'source-over';
    tex.needsUpdate = true;
  });
  return {texture:tex,canvas,cancel,users:0};
}

function pruneHorizons() {
  let idle=0;
  for(const entry of horizons.values()) if(entry.users===0) idle++;
  for(const [biome,entry] of horizons) {
    if(idle<=IDLE_HORIZONS) break;
    if(entry.users>0) continue;
    horizons.delete(biome);
    entry.cancel();
    entry.texture.dispose();
    entry.canvas.width=entry.canvas.height=1;
    idle--;
  }
}

function horizonEntry(biome) {
  const existing=horizons.get(biome);
  if(existing) {
    horizons.delete(biome);
    horizons.set(biome,existing);
    return existing;
  }
  const index = Math.max(0, themeOrder.indexOf(biome));
  const panorama=mountainHorizons[biome] || frontierHorizons[biome];
  const groundFade=gradedHorizons.has(biome)?[.43,.7]:Object.hasOwn(TERRAIN_PROFILES,biome)?[.62,.91]:undefined;
  const entry = panorama ? atlasCell(panorama,1,1,0,0,groundFade)
    : biome === 'harbor' ? atlasCell('harbor_horizon_v2',1,1,0,0)
    : atlasCell('biome_horizons_v1',4,2,index%4,Math.floor(index/4));
  const {texture}=entry;
  texture.wrapS = panorama ? THREE.ClampToEdgeWrapping : THREE.MirroredRepeatWrapping;
  texture.repeat.set(panorama ? 1 : biome === 'harbor' ? 3 : 8, 1);
  horizons.set(biome,entry);
  return entry;
}

function horizonTexture(biome) {
  const {texture}=horizonEntry(biome);
  pruneHorizons();
  return texture;
}

function acquireHorizon(biome) {
  const entry=horizonEntry(biome);
  entry.users++;
  pruneHorizons();
  let released=false;
  return {texture:entry.texture,release(){
    if(released) return;
    released=true;
    entry.users--;
    pruneHorizons();
  }};
}

export {acquireHorizon,horizonTexture,mountainHorizons,themeOrder};
