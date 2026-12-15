import { THREE } from '../engine/three.js';
import { Assets } from '../assets/asset-store.js';
import { getTransparentFallbackTex } from './entity-resources.js';

// Pixel bounds in the original art, followed by world width, height and base elevation.
// The frames have different transparent margins, even within a single row.
const road = 'road_props_v1', loot = 'loot_props_v1', support = 'support_props_v1';
const PROP_ART = {
  oilBarrel: [road, 99, 25, 349, 403, 1, 1.43],
  cryoBarrel: [road, 494, 25, 759, 401, 1.03, 1.43],
  iceWall: [road, 850, 47, 1234, 374, 1.84, 1.56],
  spike: [road, 8, 538, 425, 717, 1.9, .85],
  sawBlade: [road, 436, 434, 814, 812, 2.02, 2.02, .62],
  sawRail: [road, 841, 555, 1247, 702, 1, .41, .064],
  speedPad: [road, 32, 860, 390, 1217, 2.1, 2.5, .085],
  jumpRamp: [road, 420, 849, 834, 1219, 2.1, 2.24, .39],
  roadBullet: [road, 873, 839, 1212, 1226, .72, .81, .16],
  weaponCrate: ['prop_crate', 0, 0, 440, 299, 1.64, 1.11],
  overdriveBox: [loot, 39, 53, 390, 376, 1.36, 1.19],
  rewardBubble: [loot, 440, 45, 815, 374, 1.54, 1.36, .78],
  shieldPickup: [loot, 865, 9, 1209, 403, 1.14, 1.32, .46],
  airstrikeBeacon: [loot, 42, 440, 387, 798, 1.23, 1.31],
  empBomb: [loot, 444, 429, 785, 806, 1.14, 1.25, .18],
  medKit: [loot, 850, 438, 1232, 796, 1.12, 1.01, .22],
  magnetCore: [loot, 36, 839, 376, 1245, 1.04, 1.2, .24],
  goldChest: [loot, 428, 873, 809, 1226, 1.29, 1.12],
  energyCell: [support, 100, 16, 333, 396, .8, 1.28, .27],
  reinforcementRadio: [support, 447, 8, 801, 381, 1.22, 1.29, .27],
  armorPlate: [support, 878, 35, 1226, 396, 1.23, 1.28, .27],
  damageChip: [support, 18, 456, 392, 778, 1.29, 1.1, .36],
  rapidFireModule: [support, 427, 473, 817, 761, 1.36, 1.02, .4],
  droneBeacon: [support, 859, 425, 1229, 785, 1.29, 1.26, .27],
  cryoCapsule: [support, 97, 840, 334, 1237, .79, 1.3, .26],
  supplyCache: [support, 426, 884, 818, 1200, 1.34, 1.08, .36],
  chargeBeacon: [support, 901, 839, 1188, 1229, .97, 1.33]
};

function frameUV(geometry, asset, [left, top, right, bottom], start=0, count=4) {
  const uv = geometry.attributes.uv;
  const [width, height] = asset === 'prop_crate' ? [440, 299] : [1254, 1254];
  for (let i=start; i<start+count; i++) {
    uv.setXY(i, (left + (right-left)*uv.getX(i))/width, 1-(bottom - (bottom-top)*uv.getY(i))/height);
  }
}

// UVs live on the geometry, so all instances can use the store's texture directly.
function bindPropArt(material, asset) {
  material.map = getTransparentFallbackTex();
  material.userData.cancelReady = Assets.onTextureReady(asset, texture => {
    material.map = texture;
  });
}

function createPropArt(surfaces, kind) {
  const [asset, left, top, right, bottom, w, h, base=0] = PROP_ART[kind];
  const flat = kind==='speedPad' || kind==='sawBlade' || kind==='sawRail';
  const angle = flat ? Math.PI/2 : kind==='jumpRamp' ? Math.PI/2-.291 : .34;
  const build = () => {
    const geometry = new THREE.PlaneGeometry(w, h);
    frameUV(geometry, asset, [left, top, right, bottom]);
    // The camera faces +Z. Bake the pitch so a spinning disc stays on its rail.
    geometry.rotateY(Math.PI).rotateX(angle);
    if (!flat && kind!=='jumpRamp') geometry.translate(0, h*Math.cos(angle)/2, 0);
    geometry.computeBoundingBox();
    return geometry;
  };
  const geometry = surfaces ? surfaces.geometry('prop:'+kind, build) : build();
  const options = { alphaTest:.16, transparent:true };
  const material = kind==='chargeBeacon'
    ? new THREE.MeshStandardMaterial(options)
    : new THREE.MeshBasicMaterial({...options, toneMapped:false});
  bindPropArt(material, asset);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = kind;
  mesh.position.y = base;
  mesh.castShadow = !flat;
  return mesh;
}

export { PROP_ART, createPropArt, frameUV, bindPropArt };
