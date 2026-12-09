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
  const missileGeo = new THREE.ConeGeometry(0.24, 1.35, 10);
  missileGeo.rotateX(Math.PI);

  cache._sharedGeos = {
    bulletCore, bulletSheath, missileGeo,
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
    bubbleSphere: new THREE.SphereGeometry(0.58, 22, 18),
    bubbleOrbit: new THREE.TorusGeometry(0.72, 0.025, 8, 28),
    spikeCone: new THREE.ConeGeometry(0.2, 0.84, 12),
    ammoPack: new THREE.CapsuleGeometry(0.18, 0.34, 6, 12),
    blastDomeGeo: new THREE.IcosahedronGeometry(1.0, 2),
    smokePuffGeo: new THREE.IcosahedronGeometry(0.38, 1),
    decalCircleGeo: new THREE.CircleGeometry(1.0, 24)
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

function createCharacterSheetTexture(sheetKey,frames,grid) {
  const texture=createSheetCloneTexture(sheetKey,frames,grid);
  // Close actors sample their original frame. Trilinear minification keeps
  // the alpha silhouettes stable when the camera or squad moves.
  texture.generateMipmaps=true;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  return texture;
}

function createContactShadow(radius, sharedMat = true) {
  if (!cache._contactShadowGeo) {
    cache._contactShadowGeo = new THREE.PlaneGeometry(1, 1);
    cache._contactShadowGeo.userData.shared = true;
  }
  if (!cache._contactShadowMat) {
    cache._contactShadowMat = new THREE.MeshBasicMaterial({
      map: Textures.createContactShadowTexture(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    cache._contactShadowMat.userData.shared = true;
  }
  const mat = sharedMat ? cache._contactShadowMat : cache._contactShadowMat.clone();
  if (!sharedMat) mat.userData.shared = false;
  const mesh = new THREE.Mesh(cache._contactShadowGeo, mat);
  const size = radius * 2.2;
  mesh.scale.set(size, size, 1);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  return mesh;
}

export { getSharedGeos, getTransparentFallbackTex, createSheetCloneTexture, createCharacterSheetTexture, createContactShadow };
