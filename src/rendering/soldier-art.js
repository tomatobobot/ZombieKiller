import { Assets } from '../assets/asset-store.js';
import { THREE } from '../engine/three.js';
import { PLAYER_LOADOUTS } from '../data/player-art.js';
import { createContactShadow, createSheetCloneTexture } from './entity-resources.js';

function releaseMap(material) {
  const texture=material.map;
  texture.userData.cancelReady?.();texture.dispose();material.dispose();
}
function retirePrevious(art) {
  if(!art.previous) return;
  art.previous.parent.remove(art.previous);releaseMap(art.previous.material);art.previous=null;
}
function setSoldierWeapon(unit,weaponId) {
  const art=unit.userData.art;
  const spec=PLAYER_LOADOUTS[weaponId] || PLAYER_LOADOUTS.PuTongiNanAK;
  if(art.weaponId===weaponId) return false;
  if(art.previous && art.blend<.5) {
    art.figure.parent.remove(art.figure);releaseMap(art.figure.material);
    art.figure=art.previous;art.previous=null;
  } else retirePrevious(art);
  if(art.figure) art.previous=art.figure;
  const texture=createSheetCloneTexture(spec.key,4,spec);
  const material=new THREE.MeshBasicMaterial({map:texture,color:'#FFFFFF',transparent:true,opacity:0,alphaTest:.12,side:THREE.DoubleSide});
  const figure=new THREE.Mesh(art.geometry,material);
  figure.position.set(0,.76,-.004);figure.rotation.y=Math.PI;
  unit.userData.bodyGroup.add(figure);
  Object.assign(art,{weaponId,spec,texture,material,figure,blend:0});
  return true;
}
function createSoldierMesh(weaponId) {
  const root=new THREE.Group(),bodyGroup=new THREE.Group(),shadow=createContactShadow(.37);
  root.name='小队士兵';root.add(shadow,bodyGroup);
  root.userData={bodyGroup,shadow,baseScale:1,phase:Math.random()*4,arrival:0,
    art:{geometry:new THREE.PlaneGeometry(1.52,1.52),previous:null}};
  setSoldierWeapon(root,weaponId);
  return root;
}
function updateSoldierArt(unit,dt,frame,flashRed=false) {
  const data=unit.userData,art=data.art;
  if(Assets.loadedKeys[art.spec.key]) art.blend=Math.min(1,art.blend+Math.max(0,dt)/.2);
  data.arrival=Math.min(1,data.arrival+Math.max(0,dt)/.24);
  art.texture.offset.x=frame/art.spec.columns;
  art.material.opacity=art.blend*data.arrival;
  art.material.color.set(flashRed?'#FFAAAA':'#FFFFFF');
  if(art.previous) {
    art.previous.material.opacity=1-art.blend;
    art.previous.material.map.offset.x=frame/4;
    if(art.blend===1) retirePrevious(art);
  }
  data.shadow.material.opacity=.6*data.arrival;
}
export { createSoldierMesh, setSoldierWeapon, updateSoldierArt };
