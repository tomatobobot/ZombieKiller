import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {readRgbaPng} from './helpers/png.js';
import {GameApp} from '../src/app/game-app.js';
import {BOSS_POSE_TIMING} from '../src/data/boss-art.js';
import {BOSS_RIGS} from '../src/data/boss-rig.js';
import {THREE} from './helpers/browser.js';
import {BOSS_THEMES,BOSS_COMBAT} from '../src/data/bosses.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function arena(theme='toxic_swamp',distance=12) {
  app.startChapter(app.config.CHAPTERS.find(ch=>ch.biome===theme).id);
  for(const enemy of app.enemies) if(enemy!==app.boss) enemy.dispose();app.enemies=[app.boss];
  for(const key of ['gates','doors','props','survivors']) {for(const e of app[key]) e.dispose();app[key]=[];}
  app.expedition.clear();app.expedition.route.restTimer=1000;
  app.player.z=app.boss.z-distance;app.player.fireTimer=1000;app.player.invulnTimer=1000;
  return app.boss;
}
function tick(time) {for(let t=0;t<time-1e-6;t+=1/60) app.bosses.update(1/60);}
function anchored(boss) {
  const rig=boss.art.rig;rig.mesh.updateWorldMatrix(true,true);
  assert.equal(boss.spriteMesh.visible,false);assert.equal(rig.mesh.visible,true);
  for(const bone of rig.bones.list) assert.ok(bone.matrixWorld.elements.every(Number.isFinite));
  for(const side of ['L','R']) {
    const foot=rig.bones['foot'+side].getWorldPosition(new THREE.Vector3());
    assert.ok(foot.y>-.04 && foot.y<.45,`${boss.theme} foot ${side}: ${foot.y}`);
  }
  assert.equal(boss.group.scale.x,boss.group.scale.y);
}

test('three generated modular atlases have twelve complete cutouts and matching offline silhouettes',()=>{
  for(const spec of Object.values(BOSS_RIGS)) {
    const png=readRgbaPng(new URL(`../assets/${spec.key}.png`,import.meta.url));
    assert.deepEqual([png.width,png.height],spec.size);assert.ok(png.opaqueRatio<.7);assert.equal(spec.parts.length,12);
    for(const part of spec.parts) {
      const [x,y,w,h]=part.rect;assert.ok(x>=0 && y>=0 && x+w<=png.width && y+h<=png.height);
      assert.ok(w>60 && h>100);assert.ok(part.outline.length>=40);
      assert.ok(part.outline.every(([u,v])=>u>=0 && u<=1 && v>=0 && v<=1));
    }
  }
});

test('all eleven bosses use authored attack poses and grounded, undistorted bodies in the real battle loop',()=>{
  for(const theme of Object.keys(BOSS_THEMES)) {
    const boss=arena(theme),poses=new Set();
    for(let i=0;i<60*18;i++) {
      app.fsm.update(1/60);poses.add(boss.art.pose);anchored(boss);
      assert.equal(boss.group.scale.x,boss.group.scale.y);
      if(i%30===0) app.renderScene();
    }
    assert.ok(poses.has('action:6') && poses.has('action:7'),theme);
    assert.ok(poses.has('action:2') && poses.has('action:3') && poses.has('action:5'),theme);
    assert.ok([...poses].some(p=>p.startsWith('walk:')),theme);
  }
});

test('short recoil completes independently of short and long projectile flights and starts at the actual hand or cannon',()=>{
  const durations=[];
  for(const distance of [12,70]) {
    const boss=arena('harbor',distance);app.bosses.update(BOSS_COMBAT.opening+.01);
    const phase=app.bosses.phase,origin=boss.art.origin('weapon');
    assert.ok(Math.abs(phase.shots[0].startX-origin.x)<.02);assert.ok(Math.abs(phase.shots[0].startY-origin.y)<.02);
    assert.equal(boss.art.pose,'action:0');
    while(!phase.fired) app.bosses.update(1/60);
    assert.equal(boss.art.pose,'action:7');let elapsed=0;
    while(boss.art.mode==='release') {app.bosses.update(1/60);elapsed+=1/60;anchored(boss);}
    durations.push(elapsed);assert.ok(Math.abs(elapsed-BOSS_POSE_TIMING.weaponFollow)<.035);
    assert.equal(app.bosses.phase,phase,'the projectile is still flying after the boss has settled');
    assert.equal(boss.art.pose,'action:0');
  }
  assert.ok(Math.abs(durations[0]-durations[1])<1e-6);
});

test('a poison release coincides with real flight, and drain channels plant the feet instead of sliding',()=>{
  const boss=arena();app.bosses.begin(boss);const phase=app.bosses.phase;
  tick(.4);assert.equal(phase.shots[0].projectile.visible,false);assert.equal(boss.art.mode,'release');
  tick(.05);assert.equal(phase.shots[0].projectile.visible,true);assert.equal(boss.art.mode,'release');
  const origin=boss.art.origin('cast');assert.ok(Math.abs(phase.shots[0].startX-origin.x)<.3);
  tick(1);app.bosses.attackIndex=1;app.bosses.begin(boss);tick(1.4);
  const x=boss.x;tick(.7);assert.equal(boss.art.pose,'action:3');
  tick(.8);assert.equal(boss.x,x);assert.equal(boss.strafeSpeed,0);anchored(boss);
});

test('repeated rifle hits never squash the boss, and pause, choice, restart and disposal preserve pose ownership',()=>{
  const boss=arena();app.bosses.begin(boss);tick(.3);
  for(let i=0;i<20;i++) {boss.takeDamage(.1);app.fsm.update(1/60);assert.equal(boss.group.scale.x,boss.group.scale.y);anchored(boss);}
  app.renderScene();const pose=boss.art.pose,clock=boss.art.clock,matrix=boss.art.rig.bones.elbowL.matrixWorld.clone();
  for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);app.bosses.update(5);app.renderScene();assert.equal(boss.art.clock,clock);assert.equal(boss.art.pose,pose);assert.deepEqual(boss.art.rig.bones.elbowL.matrixWorld,matrix);}
  let walk=0,actions=0;boss.sheetTex.addEventListener('dispose',()=>walk++);boss.art.texture.addEventListener('dispose',()=>actions++);
  app.startChapter(1);assert.deepEqual([walk,actions],[1,1]);assert.equal(boss.art.disposed,true);
  assert.equal(app.boss.art.mode,'idle');assert.equal(app.boss.art.clock,0);
});
