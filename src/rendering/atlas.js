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
const panoramaSettings={
  harbor:{asset:'harbor_horizon_v2',arc:1.02,height:118,y:29,fade:[.52,.8]},
  neon_cyber:{asset:'neon_city_horizon_v2',arc:.88,height:146,y:23,fade:[.57,.9]},
  toxic_swamp:{asset:'toxic_lowlands_horizon_v2',arc:.9,height:130,y:-2,fade:[.36,.59],opacity:.67},
  orbital_deck:{asset:'orbital_station_horizon_v2',arc:.9,height:146,y:23,fade:[.9,1]}
};

function panoramaTexture(key,groundFade) {
  const canvas = document.createElement('canvas');
  canvas.width = 2172;
  canvas.height = 724;
  const tex = new THREE.CanvasTexture(canvas);
  tex.name=key;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const cancel=Assets.onTextureReady(key, (source) => {
    const ctx = canvas.getContext('2d');
    const image = source.image;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    // Blend the top into the existing dome; keep the horizon landmarks opaque.
    const fade = ctx.createLinearGradient(0, 0, 0, canvas.height);
    fade.addColorStop(0, 'rgba(255,255,255,0)');
    fade.addColorStop(0.22, 'rgba(255,255,255,1)');
    fade.addColorStop(groundFade[0], 'rgba(255,255,255,1)');
    fade.addColorStop(groundFade[1], 'rgba(255,255,255,0)');
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const sides = ctx.createLinearGradient(0, 0, canvas.width, 0);
    sides.addColorStop(0, 'rgba(255,255,255,0)');
    sides.addColorStop(0.1, 'rgba(255,255,255,1)');
    sides.addColorStop(0.9, 'rgba(255,255,255,1)');
    sides.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sides;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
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
  const settings=panoramaSettings[biome];
  const panorama=settings?.asset ?? mountainHorizons[biome] ?? frontierHorizons[biome] ?? panoramaSettings.harbor.asset;
  const groundFade=settings?.fade ?? (gradedHorizons.has(biome)?[.43,.7]:Object.hasOwn(TERRAIN_PROFILES,biome)?[.62,.91]:[.88,1]);
  const entry = panoramaTexture(panorama,groundFade);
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

export {acquireHorizon,horizonTexture,mountainHorizons,themeOrder,panoramaSettings};
