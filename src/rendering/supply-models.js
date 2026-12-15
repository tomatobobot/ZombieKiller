import {THREE} from '../engine/three.js';
import {cylinder,equipmentMesh} from './equipment-parts.js';
import {createPropArt,frameUV,bindPropArt} from './prop-art.js';

// Cargo turns under the parachute. Wrap the front, lid and straps around a
// solid volume so all four lines remain attached through the swing.
const CRATES = {
  cargo: {front:[864,981,1165,1185], lid:[912,905,1183,960], side:[1083,981,1164,1185]},
  overdrive: {front:[54,120,345,345], lid:[111,76,328,104], side:[250,123,344,345]}
};

function createSupplyCrate(surfaces,kind) {
  const {front,lid,side}=CRATES[kind];
  const asset='loot_props_v1';
  const build=()=>{
    const geometry=new THREE.BoxGeometry(1.56,1,1.06).translate(0,.5,0);
    [side,side,lid,side,front,front].forEach((rect,i)=>frameUV(geometry,asset,rect,i*4));
    geometry.computeBoundingBox();
    return geometry;
  };
  const geometry=surfaces.geometry('cargo:'+kind,build);
  const material=new THREE.MeshStandardMaterial({roughness:.78,metalness:.12});
  bindPropArt(material,asset);
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=kind==='cargo'?'悬吊货箱':'狂暴空投箱';
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

function createChargeBeacon(surfaces) {
  return createPropArt(surfaces,'chargeBeacon');
}

const CARGO_HINGE_Y=2.03;
function createCargoSling(surfaces) {
  return equipmentMesh(surfaces,'无人机吊索',()=>[-1,1].flatMap(side=>[-1,1].map(end=>{
    const bottom=new THREE.Vector3(side*.50,1.57-CARGO_HINGE_Y,end*.33);
    const top=new THREE.Vector3(0,0,0);
    const axis=top.clone().sub(bottom);
    const rope=cylinder(.017,.017,axis.length(),bottom.lerp(top,.5).toArray(),'#A3ACA1','y',6);
    rope.geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize()));
    return rope;
  })),{roughness:.87,metalness:.08});
}

export {createSupplyCrate,createChargeBeacon,createCargoSling,CARGO_HINGE_Y};
