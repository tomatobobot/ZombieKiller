import {THREE} from '../engine/three.js';
import {createContactShadow} from './entity-resources.js';
import {createGlowSpriteTexture} from './textures.js';
import {disposeBranch} from './dispose.js';
import {equipmentMesh} from './equipment-parts.js';
import {createDroneBody,updateDroneRotors} from './drone-models.js';
import {tankParts,dozerParts,boardParts} from './support-vehicle-geometry.js';

function supportGroup(kind,figure) {
  const group=new THREE.Group(),bodyGroup=new THREE.Group();
  bodyGroup.add(figure);group.add(bodyGroup);
  group.name=kind;
  group.userData={bodyGroup,art:{figure,material:figure.material,blend:0,opacityScale:1},muzzleTimer:0};
  group.userData.art.rotorMaterial=figure.userData.flight?.rotorPairs[0].mesh.material;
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

function createDroneMesh(surfaces,wingOffset) {
  const group=supportGroup('drone',createDroneBody(surfaces,'scout'));
  const d=group.userData,shadow=createContactShadow(.68,false);
  d.droneKind='scout';d.shadow=shadow;
  shadow.material.opacity=0;
  group.position.set(wingOffset,2.03,.25);
  addMuzzle(group,0,0,.4,'#69DFFF');
  d.muzzleSprite.position.fromArray(d.art.figure.userData.flight.muzzle);
  group.add(shadow);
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
  art.rotorMaterial=figure.userData.flight.rotorPairs[0].mesh.material;
  group.userData.muzzleSprite.position.fromArray(figure.userData.flight.muzzle);
  group.userData.droneKind=kind;
  setSupportOpacity(art);
}

function updateDroneFlight(drone,dt,time,player,halfWidth,wingOffset,index) {
  if(dt<=0) return;
  const {bodyGroup,art,shadow,muzzleSprite}=drone.userData;
  const {damp,clamp,smoothstep}=THREE.MathUtils;
  const {vx:lateralSpeed,forwardSpeed}=player;
  const sway=art.figure.userData.flight.reduced?.45:1;
  const phase=time*1.9+index*2.73;
  const lift=2.03+(.062*Math.sin(phase)+.031*Math.sin(phase*1.69))*sway;
  const x=wingOffset-clamp(lateralSpeed*.042,-.46,.46);
  drone.position.x=damp(drone.position.x,x,7.5,dt);
  drone.position.y=damp(drone.position.y,lift,8,dt);
  bodyGroup.rotation.z=damp(bodyGroup.rotation.z,clamp(-lateralSpeed*.025,-.24,.24)*sway,9,dt);
  bodyGroup.rotation.y=damp(bodyGroup.rotation.y,clamp(lateralSpeed*.016,-.18,.18)*sway,8,dt);
  bodyGroup.rotation.x=damp(bodyGroup.rotation.x,clamp(forwardSpeed*.013,0,.17)*sway,7,dt);
  updateDroneRotors(art.figure,dt,Math.min(1,(Math.abs(lateralSpeed)+forwardSpeed*.45)/10));
  updateSupportArt(drone,dt);

  const altitude=drone.position.y+player.y;
  const spread=1.26+altitude*.19;
  const deckFade=1-smoothstep(Math.abs(player.x+drone.position.x),halfWidth-.7,halfWidth-.32);
  shadow.position.y=.027-altitude;
  shadow.scale.set(spread,spread*.92,1);
  shadow.visible=deckFade>0;
  shadow.material.opacity=art.blend*.36*deckFade/(1+altitude*.35);
  drone.userData.muzzleTimer=Math.max(0,drone.userData.muzzleTimer-dt);
  muzzleSprite.material.opacity=drone.userData.muzzleTimer/.08*.9;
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
  applySupportOpacity(art.material,opacity,translucent);
  if(art.rotorMaterial) applySupportOpacity(art.rotorMaterial,opacity,translucent);
  art.figure.visible=opacity>0;
}

function applySupportOpacity(material,opacity,translucent) {
  material.opacity=translucent?opacity:1;
  if(material.transparent!==translucent) {
    material.transparent=translucent;
    material.needsUpdate=true;
  }
  material.depthWrite=!translucent;
}

function updateSupportArt(group,dt) {
  const art=group?.userData.art;
  if(!art || art.blend===1) return;
  art.blend=Math.min(1,art.blend+Math.max(0,dt)/.22);
  setSupportOpacity(art);
}
export {createTankMesh,createDroneMesh,createBulldozerMesh,createSkateboardMesh,updateSupportArt,setSupportOpacity,setDroneModel,updateDroneFlight};
