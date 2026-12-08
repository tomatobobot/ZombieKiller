import { Assets } from '../assets/asset-store.js';
import { THREE } from '../engine/three.js';
import { bindTextureImage } from './texture-image.js';
import * as Textures from './textures.js';

const cache = {};

function getSharedGeos() {
  if (cache._sharedGeos) return cache._sharedGeos;

  const bulletCore = new THREE.CapsuleGeometry(0.042, 0.34, 4, 10);
  bulletCore.rotateX(Math.PI / 2);

  const bulletSheath = new THREE.CapsuleGeometry(0.082, 0.42, 4, 10);
  bulletSheath.rotateX(Math.PI / 2);

  const visorArc = new THREE.CylinderGeometry(0.185, 0.185, 0.085, 14, 1, false, -Math.PI * 0.38, Math.PI * 0.76);

  cache._sharedGeos = {
    headSphere: new THREE.SphereGeometry(0.175, 16, 12),
    helmetDome: new THREE.SphereGeometry(0.205, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    visorArc,
    torsoCapsule: new THREE.CapsuleGeometry(0.168, 0.25, 6, 12),
    chestArmor: new THREE.CylinderGeometry(0.195, 0.165, 0.25, 12),
    backpack: new THREE.CapsuleGeometry(0.11, 0.16, 4, 10),
    shoulderPad: new THREE.SphereGeometry(0.1, 10, 8),
    limbCapsule: new THREE.CapsuleGeometry(0.06, 0.22, 4, 10),
    bootSphere: new THREE.SphereGeometry(0.075, 10, 8),

    gunReceiver: new THREE.CapsuleGeometry(0.056, 0.35, 4, 10),
    gunBarrel: new THREE.CylinderGeometry(0.028, 0.032, 0.33, 10),
    gunCoil: new THREE.TorusGeometry(0.054, 0.016, 8, 14),
    gatlinBarrel: new THREE.CylinderGeometry(0.019, 0.019, 0.44, 8),

    zombieJaw: new THREE.SphereGeometry(0.132, 12, 10),
    zombieEye: new THREE.SphereGeometry(0.042, 10, 8),
    bossHorn: new THREE.ConeGeometry(0.068, 0.25, 10),

    bulletCore,
    bulletSheath,
    particleSphere: new THREE.IcosahedronGeometry(0.11, 1),
    orbSphere: new THREE.SphereGeometry(0.24, 12, 10),
    ringGeo: new THREE.RingGeometry(0.35, 0.58, 32),

    pillarCyl: new THREE.CylinderGeometry(0.13, 0.15, 3.0, 14),
    pillarCap: new THREE.SphereGeometry(0.17, 12, 10),
    screwShaft: new THREE.CylinderGeometry(0.13, 0.13, 0.88, 16),
    screwThread: new THREE.TorusGeometry(0.148, 0.024, 8, 18),
    screwHead: new THREE.CylinderGeometry(0.35, 0.29, 0.2, 6),

    barrelBody: new THREE.CylinderGeometry(0.45, 0.45, 1.15, 22),
    barrelRim: new THREE.TorusGeometry(0.455, 0.035, 10, 24),
    iceCrystalMain: new THREE.IcosahedronGeometry(0.76, 0),
    iceCrystalShard: new THREE.ConeGeometry(0.32, 1.05, 6),
    crateBody: new THREE.CylinderGeometry(0.58, 0.62, 0.96, 8),
    crateBand: new THREE.TorusGeometry(0.58, 0.05, 8, 16),
    bubbleSphere: new THREE.SphereGeometry(0.58, 22, 18),
    bubbleOrbit: new THREE.TorusGeometry(0.72, 0.025, 8, 28),
    spikeCone: new THREE.ConeGeometry(0.2, 0.84, 12),
    ammoPack: new THREE.CapsuleGeometry(0.18, 0.34, 6, 12),

    blastDomeGeo: new THREE.IcosahedronGeometry(1.0, 2),
    smokePuffGeo: new THREE.IcosahedronGeometry(0.38, 1),
    decalCircleGeo: new THREE.CircleGeometry(1.0, 24),
    missileGeo: (() => {
      const g = new THREE.ConeGeometry(0.24, 1.35, 10);
      g.rotateX(Math.PI);
      return g;
    })()
  };
  for (const geometry of Object.values(cache._sharedGeos)) geometry.userData.shared = true;
  return cache._sharedGeos;
}

function getTransparentFallbackTex() {
  if (cache._transparentFallbackTex) return cache._transparentFallbackTex;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const tex = new THREE.CanvasTexture(canvas);
  cache._transparentFallbackTex = tex;
  return tex;
}

function createSheetCloneTexture(sheetKey, frames, grid = { columns: frames, rows: 1, column: 0, row: 0 }) {
  const tex = new THREE.CanvasTexture(getTransparentFallbackTex().image);
  tex.userData.levelOwned = true;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  // Atlas views use linear sampling and never read mip levels.
  tex.generateMipmaps = false;
  tex.repeat.set(1 / grid.columns, 1 / grid.rows);
  tex.offset.set(grid.column / grid.columns, (grid.rows - 1 - grid.row) / grid.rows);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;

  tex.userData.cancelReady = Assets.onTextureReady(sheetKey, (baseTex) => {
    if (baseTex.image) {
      bindTextureImage(tex, baseTex);
    }
  });
  return tex;
}

function createContactShadow(radius) {
  const tex = Textures.createContactShadowTexture();
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2.2, radius * 2.2),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  return mesh;
}

export { getSharedGeos, getTransparentFallbackTex, createSheetCloneTexture, createContactShadow };
