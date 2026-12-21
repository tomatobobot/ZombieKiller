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
  for(let i=0;i<320 && stage.state==='active';i++) {
    app.expedition.enemies.filter(e=>!e.dead).forEach(e=>app.combat.damageEnemy(e,e.hp+e.armor+100));
    app.expedition.update(0.05);
  }
}

test('all campaign routes retain their opening and give about two minutes of travel before combat stops',()=>{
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

test('three-wave breakthrough keeps advancing and starts the next wave immediately after clearing, with no minimum wait',()=>{
  const s=stageOf('holdout'),m=app.expedition;
  app.player.z=s.z-0.2;
  app.fsm.update(.05);
  assert.equal(m.active,s);assert.equal(m.wave,1);
  const start=app.player.z;
  for(let wave=1;wave<=3;wave++) {
    m.enemies.filter(e=>!e.dead).forEach(e=>app.combat.damageEnemy(e,e.hp+e.armor+100));
    app.fsm.update(.05);
    assert.equal(m.wave,Math.min(3,wave+1));
  }
  assert.equal(app.fsm.currentStateId,'PLAYING');
  assert.equal(m.completed,1);assert.equal(m.selected.length,1);
  assert.ok(app.player.z>start+app.currentChapter.moveSpeed*.14);
  assert.ok(m.elapsed<.25,'a cleared encounter never waits for the old 12-second timer');
});

test('missed or timed-out encounter targets give no reward, never stop movement and allow the following encounter',()=>{
  for(const kind of ['holdout','hunt']) {
    const stage=stageOf(kind),m=app.expedition;app.player.z=stage.z;m.update(.01);
    const gold=app.runGold;
    m.enemies[0].z=app.player.z-13;const before=app.player.z;
    app.fsm.update(.05);
    assert.ok(app.player.z>before);assert.equal(stage.state,'done');assert.equal(stage.success,false);
    assert.equal(m.missed,1);assert.equal(m.selected.length,0);assert.equal(app.runGold,gold);
    const next=m.stages.find(s=>s.state==='pending');
    if(next) {app.player.z=next.z;m.update(.01);assert.equal(m.active,next);}
  }
  const stage=stageOf('hunt'),m=app.expedition;app.player.z=stage.z;m.update(.01);
  m.update(stage.timeLimit+.01);assert.equal(stage.success,false);assert.equal(m.active,null);
});

test('a successful hunt grants one upgrade without pausing movement or waiting for a key',()=>{
  const s=stageOf('hunt'),m=app.expedition;
  finishCombat(s);
  assert.equal(app.fsm.currentStateId,'PLAYING');
  const [id]=m.selected;
  assert.ok(app.builds.has(id));
  assert.ok(app.hud.floaters.some(f=>f.text===UPGRADES[id].name));
  const gold=app.runGold,time=app.runTime,z=app.player.z;
  m.complete();
  browser.target.dispatch('keydown',{code:'Digit1',preventDefault(){}});
  assert.deepEqual(m.selected,[id]);assert.equal(app.runGold,gold);
  app.fsm.update(.05);assert.ok(app.runTime>time);assert.ok(app.player.z>z);
  app.startChapter(9);assert.deepEqual(m.selected,[]);assert.deepEqual(m.bonusSelected,[]);
});

test('a depleted squad receives one recovery benefit, then continues its existing build',()=>{
  app.startChapter(3);
  const p=app.player,m=app.expedition;
  p.addUnits(30-p.count);p.addUnits(-24);p.shield=0;
  app.builds.acquire('frostCore');
  m.begin(m.stages[0]);m.complete();
  assert.deepEqual(m.selected,['recovery']);assert.equal(p.count,12);
  m.begin(m.stages[1]);m.complete();
  assert.deepEqual(m.selected,['recovery','armor']);assert.equal(p.shield,3);
  m.begin(m.stages[2]);m.complete();
  assert.equal(m.selected[2],'stormLink');assert.ok(app.builds.has('stormLink'));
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
  for(let i=0;i<200 && m.active;i++) m.update(0.05);
  assert.equal(m.completed,1);assert.equal(app.runGold,50);
  m.complete();assert.equal(app.runGold,50);
});

test('pause, lobby and restart freeze or clear encounter enemies, strikes and rewards',()=>{
  const stage=stageOf('holdout'),m=app.expedition;
  app.player.z=stage.z;m.update(0.05);
  const enemies=m.enemies.slice();const elapsed=m.elapsed;
  app.fsm.changeState('PAUSED');app.fsm.update(5);m.update(5);
  assert.equal(m.elapsed,elapsed);
  app.fsm.changeState('LOBBY');
  assert.equal(m.stages.length,0);assert.equal(m.active,null);assert.equal(m.strikes.length,0);
  assert.ok(enemies.every(e=>!app.scene.children.includes(e.group)));
  assert.deepEqual(m.selected,[]);
});

test('long-route patrols allocate bounded nearby packs instead of preallocating the extension',()=>{
  app.startChapter(9);const m=app.expedition,baseline=app.enemies.length;
  assert.equal(app.enemies.filter(e=>e.expedition).length,0);
  m.stages=[];
  for(let i=1;i<=20;i++) {app.player.z=app.currentChapter.baseLength+i*48;m.update(0.05);}
  assert.ok(app.enemies.length-baseline<=25);
});

test('the real battle loop completes all three encounters, three automatic rewards and the final boss in a longer run',()=>{
  const random=Math.random;
  Math.random=()=>0.25;
  try {
  app.startChapter(3);
  // Keep a fixed route, then sidestep the glacier boss's locked ice spears.
  app.player.addUnits(18);app.player.addShield(8);app.player.setWeapon('Gatlin');
  let frames=0;
  while(frames++<6000 && !['VICTORY','DEFEAT'].includes(app.fsm.currentStateId)) {
    const shot=app.bosses.phase?.shots?.[0];
    if(app.bossEngaged) app.player.targetX=shot?(shot.x>=0?-2.7:2.7):0;
    app.fsm.update(1/30);
  }
  assert.equal(app.fsm.currentStateId,'VICTORY');
  assert.equal(app.expedition.completed,3);assert.equal(app.expedition.selected.length,3);
  assert.ok(app.runTime>=110 && app.runTime<=180,`${app.runTime} seconds; fast clears do not wait to reach two minutes`);
  } finally {Math.random=random;}
});
