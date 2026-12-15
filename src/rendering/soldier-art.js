import { Assets } from '../assets/asset-store.js';
import { THREE } from '../engine/three.js';
import { PLAYER_LOADOUTS } from '../data/player-art.js';
import { createContactShadow, createCharacterSheetTexture } from './entity-resources.js';
import { createGlowSpriteTexture } from './textures.js';

function setSoldierFrame(figure,frame) {
  const spec=figure.userData.loadoutSpec,map=figure.material.map;
  figure.userData.frame=frame%spec.frames;
  const rect=spec.frameRects?.[figure.userData.frame];
  if(rect) {
    const [x,y,w,h]=rect,[width,height]=spec.sourceSize;
    map.repeat.set(w/width,h/height);map.offset.set(x/width,1-(y+h)/height);
  } else map.offset.x=frame/spec.columns;
}

function syncSoldierMuzzle(unit) {
  const {art,muzzleSprite}=unit.userData;
  const figure=art.previous && art.blend<.5?art.previous:art.figure;
  const spec=figure.userData.loadoutSpec;
  const frame=figure.userData.frame;
  const point=spec.muzzleFrames?.[frame] || spec.muzzle || [.63,.2];
  if(muzzleSprite.parent!==figure) figure.add(muzzleSprite);
  muzzleSprite.position.set((point[0]-.5)*art.geometry.parameters.width,(.5-point[1])*art.geometry.parameters.height,.015);
  const size=spec.muzzleScale || .2;muzzleSprite.scale.set(size,size,1);
  return muzzleSprite;
}
function getSoldierMuzzle(unit,target) {return syncSoldierMuzzle(unit).getWorldPosition(target);}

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
  const texture=createCharacterSheetTexture(spec.key,4,spec);
  const material=new THREE.MeshBasicMaterial({map:texture,color:'#FFFFFF',transparent:true,opacity:0,alphaTest:.12,side:THREE.DoubleSide,forceSinglePass:true});
  const figure=new THREE.Mesh(art.geometry,material);
  figure.userData.loadoutSpec=spec;
  setSoldierFrame(figure,0);
  figure.position.set(0,.76,-.004);figure.rotation.y=Math.PI;
  unit.userData.bodyGroup.add(figure);
  Object.assign(art,{weaponId,spec,texture,material,figure,blend:0,tint:null});
  syncSoldierMuzzle(unit);
  return true;
}
function createSoldierMesh(weaponId) {
  const root=new THREE.Group(),bodyGroup=new THREE.Group(),shadow=createContactShadow(.37,false);
  const muzzleSprite=new THREE.Sprite(new THREE.SpriteMaterial({map:createGlowSpriteTexture(),color:'#FFD23F',transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));
  root.name='小队士兵';root.add(shadow,bodyGroup);
  root.userData={bodyGroup,shadow,muzzleSprite,isShooting:false,baseScale:1,phase:Math.random()*4,arrival:0,
    art:{geometry:new THREE.PlaneGeometry(1.52,1.52),previous:null}};
  setSoldierWeapon(root,weaponId);
  return root;
}
function updateSoldierArt(unit,dt,frame,flashRed=false,light) {
  const data=unit.userData,art=data.art;
  if(Assets.loadedKeys[art.spec.key]) art.blend=Math.min(1,art.blend+Math.max(0,dt)/.2);
  data.arrival=Math.min(1,data.arrival+Math.max(0,dt)/.24);
  setSoldierFrame(art.figure,frame);
  art.material.opacity=art.blend*data.arrival;
  const tint=flashRed?'#FFAAAA':light?.tint ?? '#FFFFFF';
  if(art.tint!==tint) {art.tint=tint;art.material.color.set(tint);}
  if(art.previous) {
    art.previous.material.color.copy(art.material.color);
    art.previous.material.opacity=1-art.blend;
    setSoldierFrame(art.previous,frame);
    if(art.blend===1) retirePrevious(art);
  }
  data.shadow.material.opacity=.72*data.arrival;
  syncSoldierMuzzle(unit);
}
export { createSoldierMesh, setSoldierWeapon, updateSoldierArt, getSoldierMuzzle };
