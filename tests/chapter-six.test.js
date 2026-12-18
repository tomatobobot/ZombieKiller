import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';

installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());

function start(count=21) {
  app.startChapter(6);
  const p=app.player;
  p.addUnits(count-p.count);
  return {p,vents:app.expedition.vents};
}

test('foundry multipliers require a lane choice and sustained fire cannot max out the squad',()=>{
  const {p}=start();
  const width=app.currentChapter.roadWidth/2;
  for(const [z,cap] of [[24,8],[296,12]]) {
    const gate=app.gates.find(g=>g.z===z && g.hasScrew);
    for(let i=0;i<500;i++) gate.onBulletHit(1000);
    assert.equal(gate.op,'addUnit');
    assert.equal(gate.value,cap);
    assert.equal(gate.canHitScrew,false);
  }
  for(const [z,lane] of [[198,0],[468,2]]) {
    const before=p.count;
    p.z=z;
    p.x=app.levels.laneX(app.currentChapter,lane);
    app.interactions.updateGates(0,width);
    assert.equal(p.count,before*2);
  }
  const idle=start(20).p;
  idle.z=198;app.interactions.updateGates(0,width);assert.equal(idle.count,20);
  idle.z=468;app.interactions.updateGates(0,width);assert.equal(idle.count,10);
});

test('first warning locks one lane, pauses with gameplay and hits once on crossing',()=>{
  const {p,vents}=start();
  p.z=154;app.expedition.update(0);
  assert.match(app.expedition.hazardHint,/离开中道/);
  const markers=[...vents.markers];
  assert.deepEqual(markers.map(m=>m.userData.danger),[false,true,false]);
  p.z=176.1;
  for(const state of ['PAUSED','CHOOSING']) {
    app.fsm.changeState(state);vents.update(false);
    assert.equal(p.count,21);
    app.fsm.changeState('PLAYING');
  }
  vents.update(false);
  assert.equal(p.count,15);
  assert.equal(app.performance.damageSources.get('熔岩喷发'),6);
  assert.ok(markers.every(m=>m.parent===null));
  assert.equal(app.expedition.hazardHint,'');
  p.invulnTimer=0;vents.update(false);assert.equal(p.count,15);
});

test('later vents mark a fixed escape lane even for a full squad, then punish staying put',()=>{
  const {p,vents}=start(220);
  p.x=3.2;p.z=338;vents.update(false);
  assert.match(app.expedition.hazardHint,/走右道/);
  assert.deepEqual(vents.markers.map(m=>m.userData.danger),[true,true,false]);
  p.x=-3.2;p.z=350;vents.update(false);
  assert.match(app.expedition.hazardHint,/走右道/);
  p.z=360;vents.update(false);assert.equal(p.count,220);
  p.z=746;vents.update(false);assert.match(app.expedition.hazardHint,/走左道/);
  p.z=768;vents.update(false);assert.equal(p.count,146);
});

test('shields, dodge, flight and recent hit protection each stop an eruption',()=>{
  for(const defense of ['shield','dodge','flight','protection']) {
    const {p,vents}=start();
    p.z=154;vents.update(false);
    if(defense==='shield') p.addShield(1);
    if(defense==='dodge') assert.ok(app.dodge.trigger(1));
    if(defense==='flight') p.y=2;
    if(defense==='protection') p.invulnTimer=.1;
    p.z=176;vents.update(false);
    assert.equal(p.count,21,defense);
    assert.equal(p.shield,0);
    if(defense==='dodge') assert.equal(app.dodge.perfectCount,1);
  }
});

test('missed warnings and occupied lanes are skipped, and switching chapters removes markers',()=>{
  const {p,vents}=start();
  p.z=176;vents.update(false);
  assert.equal(p.count,21);
  p.z=338;vents.update(false);
  assert.equal(vents.markers.length,3);
  p.z=345;vents.update(true);
  p.z=360;vents.update(false);
  assert.equal(p.count,21);assert.equal(vents.hint,'');
  p.z=486;vents.update(false);
  const marker=vents.markers[0];
  app.startChapter(5);
  assert.equal(marker.parent,null);
  assert.equal(app.expedition.vents,null);
});

test('the middle lane skips both foundry forks and the preview matches the rewarded lane',()=>{
  const {p}=start();
  const branches=app.expedition.branches;
  for(const choice of branches.choices) {
    p.z=choice.z-10;
    assert.equal(branches.hint().selected,null);
    assert.match(branches.hint().instruction,/居中跳过/);
    p.z=choice.z;branches.update();
    assert.equal(choice.state,'missed');
    assert.equal(choice.marker.visible,false);
  }
  assert.equal(p.count,21);assert.equal(p.shield,0);
  assert.equal(branches.supplyCount+branches.eliteCount,0);
  for(const [x,route] of [[3,'supply'],[-3,'elite']]) {
    const {p}=start(),choice=branches.choices[0];
    p.x=x;p.z=choice.z;
    assert.equal(branches.hint().selected,route);
    branches.update();assert.equal(choice.state,route);
  }
});

test('a reinforced foundry squad reaches the boss in better shape by taking both gates and avoiding vents',()=>{
  const random=Math.random;
  function run(steer) {
    let seed=2;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    app.lossStreak=0;
    app.saveData.totalGold=15000;
    app.saveData.base={barracks:3,arsenal:3,lab:3,command:2,hangar:1};
    app.startChapter(6);
    const p=app.player,m=app.expedition,track=m.crossing.plan;
    const lane=app.levels.laneX(app.currentChapter,0);
    for(let frame=0;frame<30*155 && !app.bossEngaged;frame++) {
      if(app.fsm.currentStateId==='CHOOSING') {
        m.choose(m.pendingChoices[0]);continue;
      }
      if(app.fsm.currentStateId!=='PLAYING') break;
      if(steer) {
        const z=p.z,safe=m.vents.markers.find(marker=>!marker.userData.danger);
        if(safe) p.targetX=safe.position.x;
        else if(z<12) p.targetX=0;
        else if(z<201) p.targetX=lane;
        else if(z<221) p.targetX=-lane;
        else if(z<233 || z>=286 && z<300) p.targetX=lane;
        else if(z>=387 && z<413) p.targetX=-Math.sign(track.x)*lane;
        else if(z>=413 && z<428) p.targetX=track.x;
        else if(z>=428 && z<474) p.targetX=-lane;
        else p.targetX=0;
      }
      app.fsm.update(1/30);
    }
    assert.ok(app.bossEngaged || app.fsm.currentStateId==='DEFEAT');
    return {count:p.count,loss:app.performance.damageSources.get('熔岩喷发') || 0};
  }
  try {
    const idle=run(false),active=run(true);
    assert.ok(idle.loss>0);
    assert.equal(active.loss,0);
    assert.ok(active.count>idle.count+30);
  } finally {Math.random=random;}
});
