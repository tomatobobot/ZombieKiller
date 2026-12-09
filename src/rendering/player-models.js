import {THREE} from '../engine/three.js';
import {createContactShadow} from './entity-resources.js';
import {createGlowSpriteTexture} from './textures.js';
import {disposeBranch} from './dispose.js';
import {equipmentMesh} from './equipment-parts.js';
import {createDroneBody} from './supply-models.js';
import {tankParts,dozerParts,boardParts} from './support-vehicle-geometry.js';

function supportGroup(kind,figure) {
  const group=new THREE.Group(),bodyGroup=new THREE.Group();
  bodyGroup.add(figure);group.add(bodyGroup);
  group.name=kind;
  group.userData={bodyGroup,art:{figure,material:figure.material,blend:0,opacityScale:1},muzzleTimer:0};
  setSupportOpacity(group.userData.art);
  return group;
}

function addMuzzle(group,y,z,scale,color) {
  const muzzleSprite=new THREE.Sprite(new THREE.SpriteMaterial({
    map:createGlowSpriteTexture(),color,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false
  }));
  muzzleSprite.position.set(0,y,z);
  muzzleSprite.scale.setScalar(scale);
  group.userData.bodyGroup.add(muzzleSprite);
  group.userData.muzzleSprite=muzzleSprite;
}

function createTankMesh(surfaces) {
  const group=supportGroup('tank',equipmentMesh(surfaces,'实体装甲坦克',tankParts,{roughness:.71,metalness:.29}));
  group.add(createContactShadow(1.35));
  addMuzzle(group,1.32,1.86,.85,'#FFAE24');
  return group;
}

function createDroneMesh(surfaces) {
  const group=supportGroup('drone',createDroneBody(surfaces,'scout'));
  group.userData.droneKind='scout';
  group.userData.bodyGroup.position.y=-.08;
  addMuzzle(group,.016,.69,.7,'#69DFFF');
  return group;
}

function setDroneModel(group,surfaces,kind) {
  const {bodyGroup,art}=group.userData;
  if(group.userData.droneKind===kind) return;
  const previous=art.figure,figure=createDroneBody(surfaces,kind);
  previous.removeFromParent();
  disposeBranch(previous);
  bodyGroup.add(figure);
  art.figure=figure;art.material=figure.material;
  group.userData.droneKind=kind;
  setSupportOpacity(art);
}

function createBulldozerMesh(surfaces) {
  const group=supportGroup('bulldozer',equipmentMesh(surfaces,'实体履带铲车',dozerParts));
  group.add(createContactShadow(1.04));
  return group;
}

function createSkateboardMesh(surfaces) {
  return supportGroup('skateboard',equipmentMesh(surfaces,'实体滑板',boardParts,{roughness:.78,metalness:.12}));
}

function setSupportOpacity(art) {
  const opacity=art.blend*art.opacityScale;
  const translucent=opacity<.995;
  art.material.opacity=translucent?opacity:1;
  if(art.material.transparent!==translucent) {
    art.material.transparent=translucent;
    art.material.needsUpdate=true;
  }
  art.material.depthWrite=!translucent;
  art.figure.visible=opacity>0;
}

function updateSupportArt(group,dt) {
  const art=group?.userData.art;
  if(!art || art.blend===1) return;
  art.blend=Math.min(1,art.blend+Math.max(0,dt)/.22);
  setSupportOpacity(art);
}
export {createTankMesh,createDroneMesh,createBulldozerMesh,createSkateboardMesh,updateSupportArt,setSupportOpacity,setDroneModel};
