import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {expeditionChapter,encounterPlan} from '../src/data/expeditions.js';
import {AIRDROP,ROUTE_EVENTS,routeEventPlan} from '../src/data/route-events.js';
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

test('campaign routes preserve their distinct moving objectives and schedule one airdrop after the authored opening from chapter two',()=>{
  for(const base of CONFIG.CHAPTERS) for(let seed=0;seed<6;seed++) {
    const ch=expeditionChapter(base),stages=encounterPlan(ch,seed);
    const choices=[.28,.6].map(f=>({z:ch.baseLength-20+(ch.length-ch.baseLength)*f}));
    const plan=routeEventPlan(ch,stages,choices,seed);
    assert.ok(plan.length>=6 && plan.length<=8);
    const slots=plan.filter(e=>e.kind==='airdrop');
    assert.equal(slots.length,Number(ch.id>=2));
    assert.ok(slots.every(e=>e.z===ch.baseLength && e.z+ch.moveSpeed*ROUTE_EVENTS.airdrop.duration<stages[0].z));
    const expected=['supply','charge','bounty',...(ch.frontierEvent?[ch.frontierEvent]:[]),...(ch.id>=2?['airdrop']:[])];
    assert.deepEqual(new Set(plan.map(e=>e.kind)),new Set(expected));
    for(const e of plan) {
      const end=e.z+ch.moveSpeed*ROUTE_EVENTS[e.kind].duration;
      assert.ok(e.lane>=0 && e.lane<ch.lanes && Number.isInteger(e.lane));
      if(e.kind==='charge' || e.kind==='airdrop') assert.ok(e.z>=ch.baseLength,'lane occupation stays clear of authored negative gates and obstacles');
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

function airdropRun(chapter,claim) {
  app.startChapter(chapter);
  for(const enemy of app.enemies) if(!enemy.isBoss) enemy.kill();
  const {expedition,player}=app,system=expedition.events,event=system.events.find(e=>e.kind==='airdrop');
  expedition.stages=[];expedition.branches.choices=[];
  const lane=app.levels.laneX(app.currentChapter,event.lane);
  const safeLane=lane>0?app.currentChapter.lanes-1:0;
  player.x=player.targetX=claim?lane:app.levels.laneX(app.currentChapter,safeLane);
  player.z=event.z-.08;
  system.events=[event];
  app.fsm.update(1/60);
  assert.equal(system.active,event);
  expedition.route.restTimer=100;
  return {system,event,player};
}

test('airdrop carries velocity through release, brakes under the canopy and settles at the real pickup coordinates',()=>{
  const {system,event}=airdropRun(2,false),view=system.view.objective;
  const {cargo,shadow,chute,sling,cords,root}=view;
  const {releaseTime,landingTime}=AIRDROP;
  function position(time) {
    view.sync({...event,elapsed:time});
    return cargo.position.clone();
  }
  const before=position(releaseTime-.01),release=position(releaseTime),after=position(releaseTime+.01);
  assert.ok(release.clone().sub(before).distanceTo(after.clone().sub(release))<.005);
  assert.equal(chute.visible,false);
  const early=position(releaseTime+.31),opening=position(releaseTime+.34);
  const drag=position(releaseTime+.84),slowed=position(releaseTime+.87);
  assert.ok(early.y-opening.y>drag.y-slowed.y,'opening the canopy reduces falling speed');
  assert.equal(sling.visible,false);assert.equal(chute.visible,true);assert.equal(cords.visible,true);
  assert.equal(shadow.position.x,slowed.x);assert.equal(shadow.position.z,slowed.z);
  const openHeight=chute.scale.y;
  assert.ok(position(landingTime-.01).y>0);
  assert.deepEqual(position(landingTime).toArray(),[0,0,0]);
  assert.ok(position(landingTime+.09).y>0);
  assert.deepEqual(position(landingTime+.61).toArray(),[0,0,0]);
  assert.ok(chute.visible && chute.scale.y<openHeight*.2 && chute.position.y<.12);
  assert.deepEqual(cargo.getWorldPosition(cargo.position.clone()).toArray(),[event.target.x,0,event.target.z]);
  assert.equal(root.parent,app.scene);
});

test('the bridge impact is emitted once at touchdown and only after airborne gameplay ends',()=>{
  const {system,event}=airdropRun(2,false);
  const {vfx}=app,puff=vfx.dustPuff,impacts=[];
  vfx.dustPuff=(x,z)=>impacts.push([x,z]);
  try {
    system.update(AIRDROP.landingTime-event.elapsed-.015);
    assert.equal(impacts.length,0);
    system.update(.03);system.update(.2);
    assert.deepEqual(impacts,[[event.target.x,event.target.z]]);
  } finally {vfx.dustPuff=puff;}
});

test('chapter two drops a physical crate and awards its payload once after real advance and automatic fire',()=>{
  const {system,event,player}=airdropRun(2,true),z=player.z;
  const [raider]=event.raiders;
  const {drone,cargo,chute,root}=system.view.objective;
  assert.ok(cargo.material.isMeshStandardMaterial);
  assert.ok(cargo.position.y>2 && !chute.visible);
  let materialsDisposed=0;cargo.material.addEventListener('dispose',()=>materialsDisposed++);
  app.skillEnergy=0;
  for(let i=0;i<102;i++) app.fsm.update(1/60);
  assert.ok(drone.userData.flight.phase>0 && chute.visible && cargo.position.y>0);
  assert.equal(system.completed,0);
  let units,shield;
  for(let i=0;i<245 && system.active;i++) {
    units=player.count;shield=player.shield;
    app.fsm.update(1/60);
  }
  assert.equal(event.state,'completed');assert.equal(raider.combatDefeated,true);
  assert.ok(player.z>z+30);assert.equal(app.fsm.currentStateId,'PLAYING');
  const {reward}=event.payload;
  if(reward.units) {assert.equal(player.count,units+reward.units);assert.equal(player.shield,shield+reward.shield);}
  else {assert.ok(app.skillEnergy>=reward.energy);assert.ok(player.overdriveTimer>0);}
  assert.equal(system.finish(true),false);assert.equal(system.begin(event),false);
  assert.equal(root.parent,null);assert.equal(materialsDisposed,1);
});

test('ignored airdrops are stolen by real moving monsters, healing and speeding their nearby squad',()=>{
  const {system,event,player}=airdropRun(7,false);
  const [raider,other]=event.raiders;
  const startDistance=Math.hypot(raider.x-event.target.x,raider.z-event.target.z),z=player.z;
  raider.hp*=.5;other.hp*=.5;
  const before=raider.hp;
  for(let i=0;i<90;i++) app.fsm.update(1/60);
  assert.ok(Math.hypot(raider.x-event.target.x,raider.z-event.target.z)<startDistance-3);
  assert.ok(event.elapsed<AIRDROP.landingTime);assert.equal(event.secured,0);
  for(let i=0;i<245 && system.active;i++) app.fsm.update(1/60);
  assert.equal(event.state,'stolen');assert.equal(system.completed,0);
  assert.ok(player.z>z+25);assert.ok(raider.hp>before);assert.ok(raider.hasteTimer>=4.9);
  assert.ok(other.hasteTimer>=4.9);assert.equal(raider.airdropTarget,null);assert.equal(other.airdropTarget,null);
  const route=app.expedition.route;
  assert.equal(route.airdropSpoils.lane,event.lane);
  const beforePack=app.enemies.length;
  route.spawn(player.z+50,3);
  assert.equal(route.airdropSpoils,null);
  assert.equal(app.enemies.length-beforePack,3);
  assert.equal(app.enemies.at(-1).typeId,'SpitterEnemy');
  assert.equal(app.enemies.at(-1).x,app.levels.laneX(app.currentChapter,event.lane));
  app.ui.interface.render();
  assert.equal(app.ui.expeditionView.routeVisual,'stolen');
  assert.match(app.ui.dom.expeditionHud.ariaLabel,/怪物已抢走空投/);
  assert.equal(app.fsm.currentStateId,'PLAYING');
});

test('chapter seven lets a squad go around the gas or cross it with a timed dodge',()=>{
  const {system,event,player}=airdropRun(7,false),zone=event.contamination;
  assert.ok(zone);assert.ok(system.view.objective.contamination.visible);
  player.z=zone.z;event.lastPlayer.z=zone.z;player.shield=0;
  const units=player.count;
  system.update(AIRDROP.contamination.start-event.elapsed+.01);
  assert.equal(player.count,units,'a different lane avoids the strip');
  player.x=zone.x;
  assert.equal(app.dodge.trigger(),true);system.update(.05);
  assert.equal(player.count,units);assert.equal(event.hazardContact,'dodge');
  app.dodge.active=false;system.update(.05);
  assert.equal(player.count,units,'the strip resolves only once against this squad');
});

test('airdrop contention pauses with the game and can be interrupted by killing the raider before it claims',()=>{
  const {system,event,player}=airdropRun(2,false),[raider]=event.raiders;
  for(let i=0;i<160;i++) app.fsm.update(1/60);
  assert.ok(event.secured>0);
  const {elapsed,secured}=event;
  app.fsm.changeState('PAUSED');system.update(6);
  assert.equal(event.elapsed,elapsed);assert.equal(event.secured,secured);
  app.fsm.changeState('PLAYING');
  player.x=player.targetX=event.target.x;player.z=event.target.z;
  system.update(.05);
  assert.equal(event.state,'active','a living raider blocks pickup while the squad contests the crate');
  assert.ok(event.secured<secured);
  app.combat.damageEnemy(raider,raider.hp+raider.armor+10);
  player.y=3;
  system.update(.05);assert.equal(system.completed,0);
  player.y=0;
  system.update(.05);assert.equal(event.state,'completed');
});
