import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser,THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {updateVisibleMatrices} from '../src/rendering/frame-transforms.js';
import {BOSS_ATTACK_STYLES} from '../src/data/boss-attacks.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function arena(theme='toxic_swamp') {
  app.startChapter(app.config.CHAPTERS.find(ch=>ch.biome===theme).id);
  for(const e of app.enemies) if(e!==app.boss)e.dispose();app.enemies=[app.boss];
  for(const key of ['gates','doors','props','survivors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.expedition.clear();app.expedition.route.restTimer=1000;
  app.player.z=app.boss.z-12;app.player.x=app.player.targetX=0;app.player.fireTimer=1000;app.player.invulnTimer=1000;
  return app.boss;
}
function tick(time) {for(let t=0;t<time-1e-7;t+=1/60)app.bosses.update(1/60);}

test('a single two-group skinned body has valid weights and moves continuously between the same semantic poses',()=>{
  const boss=arena(),rig=boss.art.rig;app.bosses.begin(boss);
  assert.equal(rig.mesh.isSkinnedMesh,true);assert.equal(rig.mesh.geometry.groups.length,2);assert.equal(rig.bones.list.length,18);
  const weights=rig.mesh.geometry.attributes.skinWeight;
  assert.equal(rig.side.map,rig.front.map);assert.ok(rig.side.alphaTest>0,'volume sides preserve generated cutouts rather than exposing opaque background strips');
  for(let i=0;i<weights.count;i++) assert.equal(weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i),1);
  tick(.15);const hand=rig.origin('cast'),texture=rig.front.map,uv=texture.offset.clone();
  tick(.05);const moved=rig.origin('cast');assert.ok(Math.hypot(moved.x-hand.x,moved.y-hand.y,moved.z-hand.z)>.03);
  assert.equal(rig.front.map,texture);assert.deepEqual(texture.offset,uv,'continuous limbs do not depend on swapping full-body frames');
  const geometry=rig.mesh.geometry;app.startChapter(6);assert.equal(app.boss.art.rig.mesh.geometry,geometry,'the same family reuses its immutable geometry');
});

test('authored-length extension and explicit placement reset feet instead of producing enormous walking steps',()=>{
  const boss=arena(),rig=boss.art.rig;app.bosses.update(1/60);
  for(const f of rig.feet)assert.ok(Math.abs(f.z-boss.z)<.2);
  boss.z=16;boss.group.position.z=16;app.player.z=4;app.bosses.update(1/60);
  for(const f of rig.feet)assert.ok(Math.abs(f.z-16)<.2);
  for(let i=0;i<90;i++) {app.bosses.update(1/60);for(const f of rig.feet)assert.ok(Math.abs(f.z-boss.z)<2);}
});

test('attached skinning remains correct with visible-only matrices and reuses the same world transforms in another render pass',()=>{
  const boss=arena(),mesh=boss.art.rig.mesh;tick(.5);
  function vertex() {updateVisibleMatrices(app.scene);mesh.skeleton.update();return mesh.applyBoneTransform(0,new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,0)).applyMatrix4(mesh.matrixWorld);}
  const before=vertex();boss.group.position.x+=3.5;
  const after=vertex();assert.ok(Math.abs(after.x-before.x-3.5)<1e-5);assert.ok(Math.abs(after.z-before.z)<1e-5);
  const again=vertex();assert.ok(after.distanceTo(again)<1e-5,'reflection preparation must not apply the parent transform twice');
});

test('phase two waits for a committed attack, signals before firing and lands the two shots separately',()=>{
  const boss=arena('harbor');app.bosses.update(.36);const first=app.bosses.phase;boss.hp=boss.maxHp*.4;
  app.bosses.update(.1);assert.equal(app.bosses.phase,first);assert.equal(boss.enraged,undefined);
  while(app.bosses.phase) app.bosses.update(1/60);
  app.bosses.update(1/60);assert.equal(boss.art.mode,'roar');assert.equal(app.bosses.phase,null);
  tick(.5);assert.equal(app.bosses.phase,null);tick(.2);
  // A phase-two weapon uses the same public scheduling path, not a second damage loop.
  app.bosses.weaponNext=true;app.bosses.cooldown=0;app.bosses.phase=null;app.bosses.update(1/60);
  const phase=app.bosses.phase;assert.equal(phase.kind,'weapon');assert.equal(phase.shots.length,2);
  while(!phase.shots[0].landed) app.bosses.update(1/60);
  assert.equal(phase.shots[1].landed,undefined);assert.equal(phase.shots[0].projectile.parent,null);
  assert.ok(phase.shots[1].projectile.parent);tick(.2);assert.equal(phase.shots[1].landed,true);
});

test('localized fields lock a finite landing area and their visual geometry and damage share that footprint',()=>{
  const boss=arena();app.bosses.begin(boss);const phase=app.bosses.phase,zone={...phase.zones[0]};
  assert.equal(zone.length,8);app.player.invulnTimer=0;const count=app.player.count;
  app.player.z=zone.z+zone.length/2+1;tick(1.5);
  assert.equal(app.player.count,count);const hazard=app.bosses.hazards[0];assert.deepEqual(hazard.view.userData.zone,zone);
  app.player.z=zone.z;app.player.x=zone.x;tick(1);assert.ok(app.player.count<count);
  let released=0;hazard.view.children[0].material.addEventListener('dispose',()=>released++);app.startChapter(1);assert.equal(released,1);
});

test('slam, sweep, throwing and channel attacks drive different choreography with actual field and chain views',()=>{
  assert.equal(BOSS_ATTACK_STYLES.fissure,'slam');assert.equal(BOSS_ATTACK_STYLES.chain,'sweep');assert.equal(BOSS_ATTACK_STYLES.poison,'throw');assert.equal(BOSS_ATTACK_STYLES.drain,'channel');
  let boss=arena('harbor');app.bosses.attackIndex=1;app.bosses.begin(boss);const phase=app.bosses.phase;
  assert.equal(boss.art.style,'sweep');assert.equal(phase.sweep.children[0].isInstancedMesh,true);
  tick(1);assert.equal(phase.sweep.visible,true);tick(.4);assert.equal(phase.sweep.parent,null);
  boss=arena('neon_cyber');app.bosses.begin(boss);tick(1.45);
  assert.equal(app.bosses.hazards[0].view.userData.beam,true);
  boss=arena('arctic_glacier');app.bosses.attackIndex=1;app.bosses.begin(boss);
  let lowest=Infinity;for(let i=0;i<100;i++) {app.bosses.update(1/60);lowest=Math.min(lowest,boss.art.origin('cast').y);}
  assert.ok(lowest<.4,'the slam hand reaches the ground contact region instead of stopping at knee height');
});
