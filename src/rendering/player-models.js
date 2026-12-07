import { Assets } from '../assets/asset-store.js';
import { THREE } from '../engine/three.js';
import { SUPPORT_ART } from '../data/player-art.js';
import { createContactShadow, createSheetCloneTexture } from './entity-resources.js';
import * as Textures from './textures.js';

function createSupportFigure(kind,width,height) {
  const group=new THREE.Group(),bodyGroup=new THREE.Group();
  const cell=SUPPORT_ART[kind];
  const texture=createSheetCloneTexture('player_supports_v1',1,{columns:2,rows:2,column:cell%2,row:Math.floor(cell/2)});
  const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,opacity:0,alphaTest:.12,side:THREE.DoubleSide,forceSinglePass:true});
  const figure=new THREE.Mesh(new THREE.PlaneGeometry(width,height),material);
  figure.position.y=height/2;figure.rotation.y=Math.PI;
  bodyGroup.add(figure);group.add(bodyGroup);
  group.name=kind;
  group.userData={bodyGroup,art:{figure,material,blend:0,opacityScale:1},muzzleTimer:0};
  return group;
}
function addMuzzle(group,y,z,scale,color) {
  const muzzleSprite=new THREE.Sprite(new THREE.SpriteMaterial({
    map:Textures.createGlowSpriteTexture(),color,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false
  }));
  muzzleSprite.position.set(.08,y,z);muzzleSprite.scale.setScalar(scale);
  group.userData.bodyGroup.add(muzzleSprite);group.userData.muzzleSprite=muzzleSprite;
}
function createTankMesh() {
  const group=createSupportFigure('tank',3.05,3.05);
  // A faded ally must not leave an invisible depth mask over other sprites.
  group.userData.art.material.depthWrite=false;
  group.add(createContactShadow(1.35));addMuzzle(group,2.55,1.0,2,'#FFAE24');return group;
}
function createDroneMesh() {
  const group=createSupportFigure('drone',1.4,1.4);
  group.userData.bodyGroup.position.y=-.55;addMuzzle(group,.8,.5,.7,'#0BF8FE');return group;
}
function createBulldozerMesh() {return createSupportFigure('bulldozer',2.85,1.4);}
function createSkateboardMesh() {
  const group=createSupportFigure('skateboard',1.1,1.6);
  const board=group.userData.bodyGroup.children[0];
  board.position.set(0,.08,.15);board.rotation.set(Math.PI/2,0,0);
  return group;
}
function updateSupportArt(group,dt) {
  const art=group?.userData.art;
  if(!art || !Assets.loadedKeys.player_supports_v1) return;
  art.blend=Math.min(1,art.blend+Math.max(0,dt)/.22);art.material.opacity=art.blend*art.opacityScale;
}
export { createTankMesh, createDroneMesh, createBulldozerMesh, createSkateboardMesh, updateSupportArt };
