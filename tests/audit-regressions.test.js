import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {BuffGate} from '../src/entities/gate.js';
import {DoorEntity} from '../src/entities/door.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function arena(count=1) {
  app.startChapter(1);
  for(const key of ['gates','doors','props','enemies','survivors']) {for(const entity of app[key]) entity.dispose();app[key]=[];}
  app.boss=null;app.bosses.clear();app.expedition.clear();app.expedition.route.restTimer=1000;
  app.player.addUnits(count-app.player.count);app.player.fireTimer=100;
  app.player.shield=0;app.player.invulnTimer=0;
}

test('a lethal enemy projectile ends the run before a queued elite kill can grant accidental resurrection',()=>{
  arena();const source=app.levels.spawnEnemy('SpitterEnemy',0,12),elite=app.levels.spawnMiniBoss(0,8);
  assert.equal(app.enemyAbilities.cast(source,'spit'),true);app.enemyAbilities.pending[0].timer=.001;
  const bullet=app.bullets.spawn({x:0,y:1,z:4,vz:400,dmg:1e6,life:1});
  app.fsm.update(1/60);
  assert.equal(app.player.count,0);assert.equal(app.fsm.currentStateId,'DEFEAT');
  assert.equal(elite.dead,false);assert.equal(app.kills,0);assert.equal(app.runGold,0);assert.equal(bullet.z,4);
  app.combat.damageEnemy(elite,1e6);app.player.addUnits(10);app.player.multiplyUnits(2);
  assert.equal(app.player.count,0);assert.equal(app.player.visualUnits.length,0);
  app.startChapter(1);assert.equal(app.player.count,2);assert.equal(app.fsm.currentStateId,'PLAYING');
});

test('lethal gates and obstacles stop the same-step pickup chain and consumed gates cannot grant twice',()=>{
  arena();const negative=new BuffGate(app.scene,{x:0,z:.17,op:'subUnit',value:5});
  const positive=new BuffGate(app.scene,{x:0,z:.17,op:'addUnit',value:5});app.gates.push(negative,positive);
  app.fsm.update(1/60);assert.equal(app.player.count,0);assert.equal(app.fsm.currentStateId,'DEFEAT');
  assert.equal(positive.consumed,false);
  arena(5);const gate=new BuffGate(app.scene,{x:0,z:2,op:'addUnit',value:3});app.gates.push(gate);
  app.interactions.applyGate(gate);app.interactions.applyGate(gate);assert.equal(app.player.count,8);
  arena();const door=new DoorEntity(app.scene,{x:0,z:.17,penaltyUnits:5});app.doors.push(door);
  let later=0;const update=app.builds.update;app.builds.update=()=>later++;
  try {app.fsm.update(1/60);assert.equal(app.fsm.currentStateId,'DEFEAT');assert.equal(later,0);}
  finally {app.builds.update=update;}
});

test('lethal boss weapons and queued meteors stop subsequent combat systems in the same physics step',()=>{
  app.startChapter(7);app.player.addUnits(1-app.player.count);app.player.fireTimer=100;
  app.player.z=app.boss.z-12;app.player.shield=0;app.player.invulnTimer=0;
  app.bosses.update(.36);const phase=app.bosses.phase;assert.equal(phase.kind,'weapon');phase.elapsed=phase.duration-.001;
  let later=0;const update=app.builds.update;app.builds.update=()=>later++;
  try {app.fsm.update(1/60);assert.equal(app.fsm.currentStateId,'DEFEAT');assert.equal(later,0);}
  finally {app.builds.update=update;}
  arena();app.pendingMeteors=[{x:0,z:0,timer:0},{x:0,z:0,timer:0}];
  app.fsm.update(1/60);assert.equal(app.fsm.currentStateId,'DEFEAT');assert.equal(app.pendingMeteors.length,1);
});

test('multiple physics steps and a 24-shot volley redraw each gate/door Canvas once at render time',()=>{
  arena(5);const gate=new BuffGate(app.scene,{x:0,z:8,hasScrew:true,op:'subUnit',value:20});
  const door=new DoorEntity(app.scene,{x:0,z:12,hp:1000});app.gates.push(gate);app.doors.push(door);
  let gatePaints=0,doorPaints=0;
  const paintGate=gate.refreshVisual.bind(gate),paintDoor=door.refreshVisual.bind(door);
  gate.refreshVisual=()=>{gatePaints++;paintGate();};door.refreshVisual=()=>{doorPaints++;paintDoor();};
  const gateVersion=gate.texture.version,doorVersion=door.texture.version;
  for(let i=0;i<24;i++) {gate.onBulletHit(20);door.takeDamage(1);}
  assert.equal(gatePaints,0);assert.equal(doorPaints,0);assert.equal(door.hp,976);
  assert.equal(gate.texture.version,gateVersion);assert.equal(door.texture.version,doorVersion);
  const finalGate={op:gate.op,value:gate.value,hitAccum:gate.hitAccum};
  app.renderScene();assert.equal(gatePaints,1);assert.equal(doorPaints,1);
  assert.equal(gate.texture.version,gateVersion+1);assert.equal(door.texture.version,doorVersion+1);
  assert.deepEqual({op:gate.op,value:gate.value,hitAccum:gate.hitAccum},finalGate);
  app.renderScene();assert.equal(gatePaints,1);assert.equal(doorPaints,1);
});

test('hidden panels defer redraw until visible and consumed/destroyed panels discard their pending paints',()=>{
  arena();const gate=new BuffGate(app.scene,{x:0,z:8,hasScrew:true});
  const door=new DoorEntity(app.scene,{x:0,z:12,hp:100});app.gates.push(gate);app.doors.push(door);
  gate.onBulletHit(20);door.takeDamage(1);gate.group.visible=door.group.visible=false;
  const versions=[gate.texture.version,door.texture.version];app.renderScene();
  assert.deepEqual([gate.texture.version,door.texture.version],versions);
  gate.group.visible=door.group.visible=true;app.renderScene();
  assert.deepEqual([gate.texture.version,door.texture.version],versions.map(v=>v+1));
  gate.onBulletHit(20);door.takeDamage(1);gate.consume();door.kill();app.renderScene();
  assert.deepEqual([gate.texture.version,door.texture.version],versions.map(v=>v+1));
});
