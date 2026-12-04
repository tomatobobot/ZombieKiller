import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { CONFIG } from '../src/data/config.js';
import { expeditionChapter, encounterPlan, UPGRADES } from '../src/data/expeditions.js';

const browser=installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());
function stageOf(kind) {
  app.startChapter(9);app.expedition.branches.choices=[];
  const stage=app.expedition.stages.find(s=>s.kind===kind);
  for(const previous of app.expedition.stages) if(previous.index<stage.index) previous.state='done';
  return stage;
}
function finishCombat(stage) {
  app.player.z=stage.z;app.expedition.begin(stage);
  for(let i=0;i<320 && app.fsm.currentStateId==='PLAYING';i++) {
    app.expedition.enemies.forEach(e=>e.kill());
    app.expedition.update(0.05);
  }
}

test('300 extended routes retain their opening and give about two minutes of travel before combat stops',()=>{
  for(const base of CONFIG.CHAPTERS) {
    const ch=expeditionChapter(base),stages=encounterPlan(ch);
    assert.equal(ch.baseLength,base.length);
    assert.ok(ch.length>base.length+700);
    assert.ok(ch.travelSeconds>110 && ch.travelSeconds<145);
    assert.equal(new Set(stages.map(s=>s.kind)).size,3);
    assert.ok(stages[0].z>base.length);
    assert.ok(stages[2].z<ch.length-100);
    assert.ok(stages.every((s,i)=>i===0 || s.z-stages[i-1].z>220));
  }
  app.startChapter(1);assert.equal(app.boss.z,app.currentChapter.length);
  assert.equal(app.boss.group.position.z,app.boss.z);
});

test('defense blocks forward travel until three waves are cleared and the minimum defense time expires',()=>{
  const s=stageOf('holdout'),m=app.expedition;
  app.player.z=s.z-0.2;
  assert.equal(m.clampAdvance(app.player.z,app.player.z+3),s.z);
  app.player.z=s.z;m.update(0.05);
  assert.equal(m.active,s);assert.equal(m.wave,1);
  assert.equal(m.clampAdvance(s.z,s.z+10),s.z);
  for(let i=0;i<240;i++) m.update(0.05);
  assert.equal(m.wave,3);assert.equal(app.fsm.currentStateId,'PLAYING','living enemies prevent completion');
  m.enemies.forEach(e=>e.kill());m.update(0.05);
  assert.equal(app.fsm.currentStateId,'CHOOSING');
  assert.equal(m.completed,1);assert.equal(m.pendingChoices.length,3);
  assert.ok(m.clampAdvance(s.z,s.z+10)>s.z);
});

test('three-choice reward grants one advertised effect, freezes battle and rejects duplicate/stale choices',()=>{
  const s=stageOf('hunt');finishCombat(s);
  assert.equal(app.fsm.currentStateId,'CHOOSING');
  const m=app.expedition, id=m.pendingChoices[0], before=app.player.damageMult;
  const time=app.runTime,z=app.player.z,elapsed=m.elapsed;
  app.fsm.update(2);m.update(2);app.world.updateEnvironment(2);
  assert.equal(app.runTime,time);assert.equal(app.player.z,z);assert.equal(m.elapsed,elapsed);
  assert.equal(m.choose('invalid'),false);
  browser.target.dispatch('keydown',{code:'Digit1',preventDefault(){}});
  assert.equal(app.fsm.currentStateId,'PLAYING');
  assert.deepEqual(m.selected,[id]);
  assert.equal(app.player.damageMult,before+(UPGRADES[id].effects.damage||0));
  const gold=app.runGold;assert.equal(m.choose(id),false);assert.equal(app.runGold,gold);
  app.startChapter(9);assert.deepEqual(m.selected,[]);assert.deepEqual(m.pendingChoices,[]);
});

test('air raids give advance warning, use fixed impact points, respect flight and only reward no-hit runs once',()=>{
  const stage=stageOf('airraid'),m=app.expedition;
  app.player.z=stage.z;m.begin(stage);m.update(0.01);
  assert.equal(m.strikes.length,1);
  const strike={...m.strikes[0]},before=app.player.count;
  app.player.x=strike.x;app.player.z=strike.z;app.player.y=3;
  m.update(1.4);assert.equal(app.player.count,before);assert.equal(m.hit,false);
  assert.equal(m.strikes.length,0);
  app.player.y=0;
  m.update(1);const hit=m.strikes[0];app.player.x=hit.x;app.player.z=hit.z;
  m.update(1.4);assert.equal(m.hit,true);assert.equal(app.player.count,before-2);
  app.player.x=100;
  while(app.fsm.currentStateId==='PLAYING') m.update(0.05);
  assert.equal(m.completed,1);assert.equal(app.runGold,50);
  m.complete();assert.equal(app.runGold,50);
});

test('pause, lobby and restart freeze or clear encounter enemies, strikes and reward UI',()=>{
  const stage=stageOf('holdout'),m=app.expedition;
  app.player.z=stage.z;m.update(0.05);
  const enemies=m.enemies.slice();const elapsed=m.elapsed;
  app.fsm.changeState('PAUSED');app.fsm.update(5);m.update(5);
  assert.equal(m.elapsed,elapsed);
  app.fsm.changeState('LOBBY');
  assert.equal(m.stages.length,0);assert.equal(m.active,null);assert.equal(m.strikes.length,0);
  assert.ok(enemies.every(e=>!app.scene.children.includes(e.group)));
  assert.equal(app.ui.dom.upgradeModal.classList.contains('hidden'),true);
});

test('long-route patrols allocate bounded nearby packs instead of preallocating the extension',()=>{
  app.startChapter(9);const m=app.expedition,baseline=app.enemies.length;
  assert.equal(app.enemies.filter(e=>e.expedition).length,0);
  m.stages=[];
  for(let i=1;i<=20;i++) {app.player.z=app.currentChapter.baseLength+i*48;m.update(0.05);}
  assert.ok(app.enemies.length-baseline<=25);
});

test('the real battle loop completes all three encounters, three choices and the final boss in a longer run',()=>{
  const random=Math.random;
  try {Math.random=()=>0.25;app.startChapter(1);} finally {Math.random=random;}
  // A prepared squad makes this a route/combat integration check without an automated dodge policy.
  app.player.addUnits(18);app.player.addShield(8);app.player.weaponId='Gatlin';
  let frames=0;
  while(frames++<6000 && !['VICTORY','DEFEAT'].includes(app.fsm.currentStateId)) {
    if(app.fsm.currentStateId==='CHOOSING') {app.expedition.choose(app.expedition.pendingChoices[1]);continue;}
    app.fsm.update(1/30);
  }
  assert.equal(app.fsm.currentStateId,'VICTORY');
  assert.equal(app.expedition.completed,3);assert.equal(app.expedition.selected.length,3);
  assert.ok(app.runTime>=120 && app.runTime<=180,`${app.runTime} seconds`);
});
