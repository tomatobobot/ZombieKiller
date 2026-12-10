import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {routePack,ROUTE_BUDGET} from '../src/data/route-packs.js';

installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());

test('the canyon requires a lane choice and a maxed screw gate lets the next round pass through',()=>{
  app.startChapter(2);
  const p=app.player,first=app.gates.filter(gate=>gate.z===18);
  p.addUnits(180);p.z=18;
  app.interactions.update(0,app.currentChapter.roadWidth/2);
  assert.equal(first.some(gate=>gate.consumed),false,'the seam cannot collect both gates');

  const gate=app.gates.find(item=>item.z===192 && item.hasScrew);
  let flipped=false;
  for(let i=0;i<100;i++) flipped=gate.onBulletHit(1000).flipped || flipped;
  assert.equal(flipped,true);
  assert.equal(gate.op,'addUnit');
  assert.equal(gate.value,4);
  assert.equal(gate.canHitScrew,false);
  gate.group.visible=true;gate.flushVisual();
  assert.equal(gate.screwRoot.visible,false);

  const target=app.levels.spawnEnemy('LittleEnemy',gate.x,gate.z+3);
  app.bullets.spawn({x:gate.x,y:1.1,z:gate.z-2,dmg:100,vz:100});
  app.combat.updateBullets(.07);
  assert.equal(target.dead,true,'the spent gate no longer absorbs shots');
  const count=p.count;app.interactions.applyGate(gate);
  assert.equal(p.count,count+4);
});

test('later canyon patrols alternate the covered lane within the original wave budget',()=>{
  app.startChapter(2);
  const {currentChapter:chapter,activeDiff}=app;
  const early=routePack(chapter,3,activeDiff,210);
  assert.equal(early.members.some(member=>member.type==='SpitterEnemy'),false);
  const lanes=[];
  for(const index of [3,8]) {
    const {members}=routePack(chapter,index,activeDiff,300);
    assert.equal(members.length,early.members.length);
    assert.ok(members.length<ROUTE_BUDGET.maxAlive);
    const caster=members.find(member=>member.type==='SpitterEnemy');
    const guard=members.find(member=>member.type==='ShieldEnemy');
    assert.equal(guard.lane,caster.lane);
    assert.ok(guard.depth<caster.depth);
    lanes.push(caster.lane);
  }
  assert.deepEqual(lanes,[0,1]);
});

test('canyon shield escorts track the caster until the squad breaks their armor',()=>{
  app.startChapter(2);
  const route=app.expedition.route,p=app.player,ch=app.currentChapter;
  p.z=274;route.wave=3;route.spawn(314,8);
  const guard=app.enemies.find(e=>e.expedition && e.screening);
  assert.ok(guard);const caster=guard.screening;
  assert.equal(caster.typeId,'SpitterEnemy');assert.ok(guard.z<caster.z);
  const x=guard.x;caster.x=x-.8;
  guard.update(.1,.1,x+2,p.z,ch.roadWidth/2,null);
  assert.ok(guard.x<x,'moves with the caster even while the squad aims from the opposite side');
  guard.armor=0;const exposedX=guard.x;
  guard.update(.1,.2,x+2,p.z,ch.roadWidth/2,null);
  assert.ok(guard.x>exposedX,'the unarmored guard resumes pursuing the squad');
});

test('active steering and skill use beat the canyon with less attrition than holding the supply lane',()=>{
  const random=Math.random;
  function run(active) {
    let seed=2;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    app.startChapter(2);
    const lane=app.currentChapter.roadWidth/4,specials=new Set();
    for(let frame=0;frame<60*145;frame++) {
      if(app.fsm.currentStateId==='CHOOSING') {
        const choices=app.expedition.pendingChoices;
        app.expedition.choose(choices.includes('armor')?'armor':choices[0]);continue;
      }
      if(app.fsm.currentStateId!=='PLAYING') break;
      const p=app.player,z=p.z;
      p.targetX=z<11.4?0:lane;
      if(active && z>=19.5) {
        const left=z<60 || (z>=150 && z<208) || (z>=232 && z<285) || (z>=392 && z<420) || z>=495;
        p.targetX=left?lane:-lane;
        const objective=app.expedition.events.active;
        if(objective?.kind==='supply') p.targetX=objective.target.x;
        if(objective?.kind==='charge') p.targetX=app.levels.laneX(app.currentChapter,objective.lanes[objective.nodes]);
        if(objective?.kind==='bounty') p.targetX=0;
        const phase=app.bosses.phase;
        const shot=phase?.shots?.find(s=>!s.landed && Math.abs(s.x-p.x)<1.65 && Math.abs(s.z-z)<9);
        const zone=phase?.zones?.find(s=>Math.abs(s.x-p.x)<s.width/2+.18);
        const cast=app.enemyAbilities.pending.find(c=>c.timer<.75 && Math.abs(c.x-p.x)<1.9 && Math.abs(c.z-z)<12);
        const warning=cast || shot || zone;
        if(warning) p.targetX=warning.x>=0?-lane:lane;
        const contact=z<80 && app.enemies.find(e=>!e.dead && !e.isBoss && e.z>z && e.z<z+2.7 && Math.abs(e.x-p.x)<1.5);
        if(contact && !p.shield && !app.dodge.cooldown) app.dodge.trigger(contact.x>=p.x?-1:1);
        if(app.skillEnergy>=100 && (app.expedition.active || app.bossEngaged || app.expedition.route.ahead>=7)) app.combat.activateSkill();
      }
      app.fsm.update(1/60);
      if(app.bosses.phase) specials.add(app.bosses.phase.kind);
    }
    return {state:app.fsm.currentStateId,time:app.runTime,specials,lost:app.performance.lost,
      spits:app.enemyAbilities.stats.byKind.spit};
  }
  try {
    const fixed=run(false),steered=run(true);
    assert.equal(steered.state,'VICTORY');
    assert.ok(steered.time>=115 && steered.time<135);
    assert.ok(steered.spits>=6);
    assert.ok(fixed.state==='DEFEAT' || steered.lost<fixed.lost);
    for(const kind of ['weapon','rockfall','landslide']) assert.ok(steered.specials.has(kind),kind);
  } finally {Math.random=random;}
});
