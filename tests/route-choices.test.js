import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { CONFIG } from '../src/data/config.js';
import { expeditionChapter, encounterPlan } from '../src/data/expeditions.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());

test('two risk choices fit between the three encounters across every chapter',()=>{
  for(const ch of CONFIG.CHAPTERS) {
    const extended=expeditionChapter(ch),stages=encounterPlan(extended,0),extra=extended.length-extended.baseLength;
    const gates=[.28,.60].map(f=>extended.baseLength-20+extra*f);
    assert.ok(gates[0]>stages[0].z+70 && gates[0]<stages[1].z-70);
    assert.ok(gates[1]>stages[1].z+70 && gates[1]<stages[2].z-70);
  }
});

test('crossing on the left grants supplies once and a short respite; stale/invalid choices grant nothing',()=>{
  app.startChapter(1);const b=app.expedition.branches,c=b.choices[0];
  const count=app.player.count;app.player.shield=0;app.skillEnergy=0;
  app.player.z=c.z;app.player.x=1;b.update();
  assert.equal(c.state,'supply');assert.equal(app.player.count,count+6);assert.equal(app.player.shield,2);assert.equal(app.skillEnergy,20);
  assert.equal(app.expedition.route.restTimer,2.5);assert.equal(b.supplyCount,1);assert.equal(c.marker.visible,false);
  b.update();assert.equal(app.player.count,count+6);
  assert.equal(b.choose(c,'elite'),false);assert.equal(b.choose(b.choices[1],'invalid'),false);
});

test('elite lane holds forward travel and only clearing the actual guards offers one bonus selection',()=>{
  app.startChapter(1);const m=app.expedition,b=m.branches,c=b.choices[0];
  for(const stage of m.stages) if(stage.z<c.z) stage.state='done';
  app.player.z=c.z;app.player.x=-1;b.update();
  assert.equal(c.state,'elite');assert.equal(b.active.enemies.length,5);
  assert.equal(m.clampAdvance(c.z,c.z+30),c.z+3);
  b.update();assert.equal(app.fsm.currentStateId,'PLAYING');
  b.active.enemies.slice(1).forEach(e=>e.kill());b.update();assert.equal(app.fsm.currentStateId,'PLAYING');
  b.active.enemies[0].kill();b.update();assert.equal(app.fsm.currentStateId,'CHOOSING');
  assert.equal(m.pendingChoices.length,3);const id=m.pendingChoices[0];assert.equal(m.choose(id),true);
  assert.deepEqual(m.bonusSelected,[id]);assert.equal(m.selected.length,0);assert.equal(m.choose(id),false);
  assert.ok(m.clampAdvance(c.z,c.z+30)>c.z+3);b.update();assert.equal(m.bonusSelected.length,1);
});

test('pause and death cannot resolve or claim a branch; restart disposes its markers and clears rewards',()=>{
  app.startChapter(3);const m=app.expedition,b=m.branches,c=b.choices[0];
  app.player.z=c.z;app.player.x=-1;app.fsm.changeState('PAUSED');m.update(5);assert.equal(c.state,'pending');
  app.fsm.changeState('PLAYING');b.update();b.active.enemies.forEach(e=>e.kill());
  app.player.count=0;m.update(.1);assert.equal(app.fsm.currentStateId,'PLAYING');assert.equal(m.pendingChoices.length,0);
  let disposed=0;c.marker.children[0].geometry.addEventListener('dispose',()=>disposed++);
  app.startChapter(3);assert.equal(disposed,1);assert.equal(b.active,null);assert.equal(b.eliteCount,0);assert.deepEqual(m.bonusSelected,[]);
});

test('a real run can clear both elite branches, receive two bonus choices, evolve a build and finish in 2–3 minutes',()=>{
  const random=Math.random;Math.random=()=>.25;
  try {
    app.startChapter(1);app.player.addUnits(18);app.player.addShield(8);app.player.setWeapon('Gatlin');
    let frames=0;
    while(frames++<6500 && !['VICTORY','DEFEAT'].includes(app.fsm.currentStateId)) {
      if(app.fsm.currentStateId==='CHOOSING') {app.expedition.choose(app.expedition.pendingChoices[0]);continue;}
      const next=app.expedition.branches.choices.find(c=>c.state==='pending');
      app.player.targetX=next && next.z-app.player.z<50 ? -app.currentChapter.roadWidth/4 : 0;
      if(app.skillEnergy>=100) app.combat.activateSkill();
      app.fsm.update(1/30);
    }
    assert.equal(app.fsm.currentStateId,'VICTORY');assert.equal(app.expedition.branches.eliteCount,2);
    assert.equal(app.expedition.selected.length,3);assert.equal(app.expedition.bonusSelected.length,2);
    assert.equal(app.builds.has('wildfire'),true);assert.ok(app.runTime>=120 && app.runTime<=180);
  } finally {Math.random=random;}
});
