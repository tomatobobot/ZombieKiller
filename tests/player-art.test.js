import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser,THREE } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { Assets } from '../src/assets/asset-store.js';
import { CONFIG } from '../src/data/config.js';
import { PLAYER_LOADOUTS } from '../src/data/player-art.js';
import { updateSoldierArt } from '../src/rendering/soldier-art.js';
import { readRgbaPng } from './helpers/png.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());
function settle() {app.player.update(.3,0,app.currentChapter.roadWidth/2,0);}

test('all sixteen weapons have distinct four-frame armed soldiers and the new originals have alpha in each cell',()=>{
  assert.deepEqual(Object.keys(PLAYER_LOADOUTS),Object.keys(CONFIG.WEAPONS));
  const cells=new Set(Object.values(PLAYER_LOADOUTS).map(s=>`${s.key}:${s.row}`));assert.equal(cells.size,16);
  for(const [key,columns,rows] of [['player_loadouts_a_v2',4,5],['player_loadouts_b_v2',4,5],['player_loadouts_c_v1',4,3],['player_loadouts_d_v1',4,3],['player_supports_v1',2,2]]) {
    const png=readRgbaPng(new URL(`../assets/${key}.png`,import.meta.url));
    assert.ok(png.ratio>.25 && png.opaqueRatio>.15);assert.ok(png.corners.every(a=>a<=8));
    for(let row=0;row<rows;row++) for(let col=0;col<columns;col++) {
      const x=Math.floor(col*png.width/columns),y=Math.floor(row*png.height/rows),w=Math.floor(png.width/columns),h=Math.floor(png.height/rows);
      const bounds=png.bounds(x,y,w,h);assert.ok(bounds && bounds.height>h*.5 && bounds.width>w*.25,`${key} ${row},${col}`);
    }
  }
});

test('weapon changes keep soldiers and positions, crossfade in place, animate only their own atlas row and release the old texture',()=>{
  app.startChapter(1);settle();const player=app.player,unit=player.visualUnits[0],x=unit.position.x,z=unit.position.z;
  const old=unit.userData.art.texture;let disposed=0;old.addEventListener('dispose',()=>disposed++);
  player.setWeapon('TeslaArc');assert.equal(player.visualUnits[0]===unit,true);
  assert.equal(unit.position.x,x);assert.equal(unit.position.z,z);assert.equal(unit.userData.art.material.opacity,0);
  player.update(.1,.1,6,10);const art=unit.userData.art;
  assert.ok(art.material.opacity>0 && art.material.opacity<1);assert.equal(disposed,0);
  player.update(.15,.25,6,10);assert.equal(art.previous,null);assert.equal(disposed,1);
  assert.equal(art.texture.source===Assets.textures.player_loadouts_b_v2.source,true,'all soldiers share GPU pixel storage');
  const spec=PLAYER_LOADOUTS.TeslaArc,rect=spec.frameRects[art.figure.userData.frame];
  assert.equal(art.texture.offset.y,1-(rect[1]+rect[3])/spec.sourceSize[1]);
  const frames=new Set();for(let i=0;i<24;i++) {player.update(.05,i*.05,6,10);frames.add(art.texture.offset.x);}
  assert.equal(frames.size,4);assert.ok([...frames].every(x=>x>=0 && x<1));
  assert.equal(player.visualUnits.every(u=>u.userData.bodyGroup.children.length===1),true);
});

test('reinforcements fade in and formations interpolate while total power and muzzle positions stay consistent',()=>{
  app.startChapter(1);settle();const p=app.player,before=p.getPowerScale()*p.visualUnits.length;
  const first=p.visualUnits[0];p.addUnits(4);assert.equal(p.visualUnits[0]===first,true);
  const arrival=p.visualUnits.at(-1);assert.equal(arrival.userData.art.material.opacity,0);
  p.update(.1,.1,6,10);assert.ok(arrival.userData.art.material.opacity>0 && arrival.userData.art.material.opacity<1);
  p.update(.3,.4,6,10);assert.equal(arrival.userData.art.material.opacity,1);
  assert.ok(p.getPowerScale()*p.visualUnits.length>before);
  const moving=p.visualUnits[1],oldX=moving.position.x;p.toggleFormation();assert.equal(moving.position.x,oldX);
  p.update(.03,.5,6,10);assert.notEqual(moving.position.x,oldX);
  const shots=[];p.getMuzzlePositions(shots);assert.equal(shots.length,p.visualUnits.length);
  assert.ok(shots.every(m=>Number.isFinite(m.x) && m.y>1 && m.z>p.z-3));
});

test('rapid interrupted weapon switches keep at most two figures and dispose all private maps on restart',()=>{
  app.startChapter(1);settle();const unit=app.player.visualUnits[0];
  for(const id of Object.keys(CONFIG.WEAPONS)) {app.player.setWeapon(id);updateSoldierArt(unit,.03,1);assert.ok(unit.userData.bodyGroup.children.length<=2);}
  let maps=0,disposed=0;
  unit.traverse(n=>{if(n.material?.map?.userData.levelOwned) {maps++;n.material.map.addEventListener('dispose',()=>disposed++);}});
  app.startChapter(2);assert.equal(disposed,maps);assert.equal(app.scene.getObjectById(unit.id)===undefined,true);
});

test('all four support vehicles have lit volume, shared surface tiles and a bounded fade',()=>{
  app.startChapter(4);const p=app.player;
  p.enableTank();p.enableDrone();p.enableBulldozer();p.setSkateboardVisible(true);
  const supports=[p.tankMesh,p.drones[0],p.bulldozerMesh,p.skateMesh];
  p.update(.11,.11,6,0);
  assert.ok(supports.every(g=>g.userData.art.material.opacity>0 && g.userData.art.material.opacity<1));
  p.update(.2,.31,6,0);
  for(const support of supports) {
    const {figure,material}=support.userData.art;
    const {min,max}=figure.geometry.boundingBox;
    assert.ok(max.x-min.x>.45 && max.y-min.y>.1 && max.z-min.z>.55);
    assert.equal(material.map.userData.asset,'infrastructure_surfaces_v1');
    assert.ok(material.isMeshStandardMaterial && material.depthWrite);
  }
  const hull=p.tankMesh.userData.art.figure.geometry;
  app.startChapter(1);app.player.enableTank();
  assert.equal(app.player.tankMesh.userData.art.figure.geometry,hull);
});

test('drones bank into a turn with counter-rotating blades and ground their shadows on the deck',()=>{
  app.startChapter(1);const p=app.player;
  p.enableDrone();p.update(.3,.3,5.5,0);
  const {art,bodyGroup,shadow,muzzleSprite}=p.drones[0].userData;
  const {rotorPairs,muzzle}=art.figure.userData.flight;
  assert.deepEqual(muzzleSprite.position.toArray(),muzzle);
  assert.deepEqual(rotorPairs.map(pair=>pair.mesh.count),[2,2]);
  assert.deepEqual(rotorPairs.map(pair=>pair.direction),[1,-1]);
  const before=rotorPairs.map(({mesh})=>mesh.instanceMatrix.array.slice());
  p.targetX=.85;p.y=1.4;p.update(.03,.33,5.5,9,'FLYING');
  assert.ok(bodyGroup.rotation.z<0 && bodyGroup.rotation.x>0);
  assert.ok(Math.abs(shadow.getWorldPosition(new THREE.Vector3()).y-.027)<1e-8);
  for(let i=0;i<rotorPairs.length;i++) {
    const {mesh,mounts}=rotorPairs[i];
    assert.notDeepEqual(mesh.instanceMatrix.array,before[i]);
    assert.ok(new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(mesh.instanceMatrix.array))
      .distanceTo(new THREE.Vector3(mounts[0].x,mounts[0].y,mounts[0].z))<1e-6);
  }
  const versions=rotorPairs.map(({mesh})=>mesh.instanceMatrix.version);
  p.update(0,.33,5.5,9,'FLYING');
  assert.deepEqual(rotorPairs.map(({mesh})=>mesh.instanceMatrix.version),versions);
  let disposed=0;
  for(const {mesh} of rotorPairs) mesh.addEventListener('dispose',()=>disposed++);
  app.startChapter(2);
  assert.equal(disposed,2);
});
