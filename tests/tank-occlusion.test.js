import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser, THREE } from './helpers/browser.js';
import { Assets } from '../src/assets/asset-store.js';
import { PlayerGroupController } from '../src/entities/player.js';
import { updateTankOcclusion } from '../src/rendering/tank-occlusion.js';

installBrowser();await Assets.preload();
function setup(count=6) {
  const player=new PlayerGroupController(new THREE.Scene(),count,()=>{});
  player.enableTank();player.update(.3,0,6,0);
  const camera=new THREE.PerspectiveCamera(50,16/9,.5,280);
  camera.position.set(0,9.4,-10.2);camera.lookAt(0,1,10);
  return {player,camera,art:player.tankMesh.userData.art};
}
function advance(player,camera,frames=30) {
  for(let i=0;i<frames;i++) {
    player.update(1/60,i/60,6,0);
    updateTankOcclusion(player.tankMesh,player.visualUnits,camera,1/60);
  }
}

test('tank fades over small and full squads in both formations across desktop, portrait and flying cameras',()=>{
  for(const count of [1,4,12,28]) for(const formation of ['circle','triangle']) {
    const {player,camera,art}=setup(count);
    try {
      player.formationMode=formation;player._layoutUnits(true);
      for(const [aspect,height,distance,y] of [[16/9,9.4,10.2,0],[390/844,10.6,11.8,0],[390/844,12.2,12.5,3.55]]) {
        camera.aspect=aspect;camera.updateProjectionMatrix();
        player.y=y;player.z=1000;player.x=player.targetX=2;
        player.update(.3,0,6,0);camera.position.set(.96,height,1000-distance);camera.lookAt(.7,1+y*.5,1010);
        art.opacityScale=1;advance(player,camera);
        assert.equal(art.occluded,true,`${count} ${formation} ${aspect} ${y}`);
        assert.ok(art.material.opacity<.3 && art.material.opacity>=.24);
        assert.equal(art.material.depthWrite,false);
      }
    } finally {player.dispose();}
  }
});

test('occlusion uses actual projected overlap and smoothly restores a tank beside or beyond the squad',()=>{
  const {player,camera,art}=setup();
  try {
    updateTankOcclusion(player.tankMesh,player.visualUnits,camera,1/60);
    assert.ok(art.material.opacity<1 && art.material.opacity>.24,'fade starts without a jump');
    advance(player,camera);assert.equal(art.occluded,true);
    player.tankMesh.position.x=8;
    updateTankOcclusion(player.tankMesh,player.visualUnits,camera,1/60);
    assert.equal(art.occluded,false);assert.ok(art.material.opacity<.5);
    advance(player,camera,50);assert.ok(art.material.opacity>.98);
    player.tankMesh.position.set(0,0,18);advance(player,camera);
    assert.equal(art.occluded,false,'a tank beyond the squad must not be treated as a foreground occluder');
  } finally {player.dispose();}
});

test('support fade-in and weapon transitions retain occlusion without changing player or tank combat state',()=>{
  const {player,camera,art}=setup();
  try {
    advance(player,camera);
    player.setWeapon('TeslaArc');
    updateTankOcclusion(player.tankMesh,player.visualUnits,camera,1/60);
    assert.equal(art.occluded,true,'the outgoing soldier figure still counts during weapon swap');
    const state=[player.count,player.damageMult,player.tankFireTimer,player.tankMesh.position.z];
    advance(player,camera);
    assert.deepEqual([player.count,player.damageMult,player.tankFireTimer,player.tankMesh.position.z],state);
    assert.ok(art.material.opacity<.3,'support animation cannot reset the tank to opaque');
  } finally {player.dispose();}
});
