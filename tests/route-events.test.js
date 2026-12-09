import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {expeditionChapter,encounterPlan} from '../src/data/expeditions.js';
import {ROUTE_EVENTS,routeEventPlan} from '../src/data/route-events.js';
import {ROUTE_BUDGET} from '../src/data/route-packs.js';

installBrowser();Math.random=()=>.25;
const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function arena(kind) {
  app.startChapter(1);
  for(const e of app.enemies) if(!e.isBoss) e.kill();
  const system=app.expedition.events,event=system.events.find(e=>e.kind===kind);
  app.player.z=event.z;app.player.x=app.player.targetX=0;
  assert.equal(system.begin(event),true);return {system,event};
}

test('all campaign routes and six rotations contain three moving objective types with room before missions, forks and boss',()=>{
  for(const base of CONFIG.CHAPTERS) for(let seed=0;seed<6;seed++) {
    const ch=expeditionChapter(base),stages=encounterPlan(ch,seed);
    const choices=[.28,.6].map(f=>({z:ch.baseLength-20+(ch.length-ch.baseLength)*f}));
    const plan=routeEventPlan(ch,stages,choices,seed);
    assert.ok(plan.length>=6 && plan.length<=8);
    assert.equal(new Set(plan.map(e=>e.kind)).size,ch.frontierEvent?4:3);
    for(const e of plan) {
      const end=e.z+ch.moveSpeed*ROUTE_EVENTS[e.kind].duration;
      assert.ok(e.lane>=0 && e.lane<ch.lanes && Number.isInteger(e.lane));
      if(e.kind==='charge') assert.ok(e.z>=ch.baseLength,'lane occupation stays clear of authored negative gates and obstacles');
      assert.ok(end<ch.length-75);
      for(const point of [...stages,...choices]) assert.ok(end<=point.z-ch.moveSpeed*1.5 || e.z>=point.z+ch.moveSpeed*1.5);
      for(const other of plan) if(other.index>e.index) assert.ok(other.z>=end);
    }
    assert.deepEqual(plan,routeEventPlan(ch,stages,choices,seed));
  }
});

test('moving supply is hit by real swept bullets; missing its lane or height grants nothing; success rewards once',()=>{
  const {system,event}=arena('supply'),before=app.player.count,shield=app.player.shield,gold=app.runGold;
  const z=event.target.z;system.update(.5);assert.ok(event.target.z>z);
  app.bullets.spawn({x:event.target.x+3,y:1.2,z:event.target.z-2,vx:0,vz:90,dmg:99999,life:1});
  app.combat.updateBullets(.05);assert.equal(system.completed,0);assert.equal(event.target.hp,event.target.maxHp);
  app.bullets.clear();
  app.bullets.spawn({x:event.target.x,y:6,z:event.target.z-2,vx:0,vz:90,dmg:99999,life:1});
  app.combat.updateBullets(.05);assert.equal(system.completed,0);
  app.bullets.clear();
  app.bullets.spawn({x:event.target.x,y:1.2,z:event.target.z-2,vx:0,vz:90,dmg:99999,life:1});
  app.combat.updateBullets(.05);
  assert.equal(app.bullets.pool.active.length,0);assert.equal(system.completed,1);assert.equal(system.active,null);
  assert.equal(app.player.count,before+4);assert.equal(app.player.shield,shield+2);assert.equal(app.runGold,gold+30);
  assert.equal(system.finish(true),false);assert.equal(system.begin(event),false);assert.equal(app.runGold,gold+30);
  app.expedition.syncHud();assert.equal(app.ui.expeditionView.routeEvent,true);assert.equal(app.ui.expeditionView.time,null);
  assert.equal(app.fsm.currentStateId,'PLAYING');assert.equal(app.expedition.pendingChoices.length,0);
});

test('charging requires grounded occupation of two different lanes; passing through one lane is insufficient',()=>{
  const {system,event}=arena('charge');app.skillEnergy=0;
  const shield=app.player.shield;
  assert.notEqual(event.lanes[0],event.lanes[1]);
  app.player.x=app.levels.laneX(app.currentChapter,event.lanes[0]);app.player.y=3;
  system.update(.7);assert.equal(event.held,0);
  app.player.y=0;system.update(.7);assert.ok(event.held>.6);assert.equal(event.nodes,0);
  app.player.x=99;system.update(.7);assert.ok(event.held<.4);
  app.player.x=app.levels.laneX(app.currentChapter,event.lanes[0]);
  for(let i=0;i<45;i++) system.update(1/30);
  assert.equal(event.nodes,1);assert.equal(system.completed,0);
  system.update(.5);assert.equal(event.held,0);assert.equal(app.skillEnergy,0);
  app.player.x=app.levels.laneX(app.currentChapter,event.lanes[1]);
  for(let i=0;i<45;i++) system.update(1/30);
  assert.equal(system.completed,1);assert.equal(app.skillEnergy,60);assert.equal(app.player.shield,shield+2);
});

test('bounties require actual combat kills; despawn and missed targets cannot produce a reward',()=>{
  let {system,event}=arena('bounty');assert.equal(event.targets.length,6);
  for(const e of event.targets) app.combat.damageEnemy(e,e.hp+e.armor+100);
  const before=app.runGold;system.update(.05);
  assert.equal(system.completed,1);assert.equal(app.runGold,before+75);assert.ok(app.player.overdriveTimer>0);
  ({system,event}=arena('bounty'));
  event.targets[0].kill();system.update(.05);assert.equal(system.completed,0);assert.equal(system.missed,1);
  ({system,event}=arena('bounty'));
  event.targets[0].z=app.player.z-13;app.expedition.update(.05);
  assert.equal(system.completed,0);assert.equal(system.missed,1);assert.equal(event.targets[0].routeEscaped,true);
});

test('solid route objectives freeze during pause, release private materials and reuse their geometry',()=>{
  let {system,event}=arena('supply');
  const {root,drone,cargo}=system.view,geometry=cargo.geometry;
  for(const model of [drone,cargo]) {
    assert.ok(model.material.isMeshStandardMaterial);
    assert.ok(model.geometry.boundingBox.max.z-model.geometry.boundingBox.min.z>.8);
  }
  let disposed=0;cargo.material.addEventListener('dispose',()=>disposed++);
  const targetZ=event.target.z,playerZ=app.player.z,gold=app.runGold;
  for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);system.update(20);assert.equal(event.elapsed,0);assert.equal(event.target.z,targetZ);}
  app.fsm.changeState('PLAYING');
  const rotor=drone.userData.flight.rotorPairs[0].mesh,version=rotor.instanceMatrix.version;
  system.update(.37);
  assert.ok(rotor.instanceMatrix.version>version);
  assert.equal(cargo.parent,system.view.payload);
  assert.notEqual(drone.rotation.z,system.view.payload.rotation.z);
  const paused=rotor.instanceMatrix.version;
  system.view.sync(event);
  assert.equal(rotor.instanceMatrix.version,paused);
  system.update(8.01);
  assert.equal(system.missed,1);assert.equal(app.runGold,gold);assert.equal(app.player.z,playerZ);
  assert.equal(root.parent,null);assert.equal(disposed,1);
  ({system,event}=arena('charge'));
  assert.ok(system.view.beacon.material.isMeshStandardMaterial);
  system.update(.1,true);
  assert.equal(system.active,null);assert.equal(event.state,'missed');
  ({system,event}=arena('supply'));const oldRoot=system.view.root;
  assert.equal(system.view.cargo.geometry,geometry);
  app.startChapter(3);assert.equal(oldRoot.parent,null);assert.equal(system.active,null);assert.equal(system.completed,0);
  assert.equal(system.begin(event),false);assert.equal(app.scene.children.some(n=>n.name.startsWith('途中事件:')),false);
});

test('bounty guards and ordinary route packs share the global live enemy budget',()=>{
  const {system,event}=arena('bounty');
  while(app.enemies.filter(e=>e.expedition && !e.dead).length<ROUTE_BUDGET.maxAlive) {
    const e=app.levels.spawnEnemy('LittleEnemy',0,app.player.z+60,1,1);e.expedition=true;
  }
  app.expedition.route.update(2,null);
  assert.equal(app.enemies.filter(e=>e.expedition && !e.dead).length,ROUTE_BUDGET.maxAlive);
  assert.ok(event.targets.length<=6);assert.equal(system.active,event);
});

test('an active objective keeps its Canvas HUD until it finishes even while an upcoming route fork is visible',()=>{
  const {system,event}=arena('supply');
  app.expedition.branches.choices=[{state:'pending',z:app.player.z+40}];
  app.expedition.syncHud();assert.equal(app.ui.expeditionView.routeEvent,true);
  assert.equal(app.ui.expeditionView.title,ROUTE_EVENTS[event.kind].name);
  system.finish(false);app.expedition.syncHud();assert.equal(app.ui.expeditionView.kind,'branch');
});
