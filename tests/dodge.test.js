import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { DODGE } from '../src/systems/dodge-system.js';

const browser=installBrowser(),app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function start() {app.startChapter(1);app.player.addUnits(8);app.player.shield=0;app.player.invulnTimer=0;}

test('keyboard and touch share a bounded lateral dodge with cooldown and correct screen directions',()=>{
  start();app.keys.left=true;
  browser.target.dispatch('keydown',{code:'ShiftLeft',repeat:false,preventDefault(){}});
  assert.equal(app.dodge.active,true);assert.ok(app.dodge.to>app.dodge.from);
  let previous=app.player.x;
  for(let i=0;i<16;i++) {app.dodge.update(.02);app.player.update(.02,i*.02,5.6,0);assert.ok(Math.abs(app.player.x-previous)<.5);previous=app.player.x;}
  assert.ok(Math.abs(app.player.x-DODGE.distance)<.01);assert.equal(app.dodge.active,false);
  assert.equal(app.dodge.trigger(-1),false);
  app.keys.left=false;app.dodge.update(4);app.ui.dom.btnDodge.dispatch('click',{stopPropagation(){}});
  assert.equal(app.dodge.active,true);assert.ok(app.dodge.to<app.dodge.from);
});

test('a real avoided hit grants one precise reward; empty dodges, existing invulnerability and late hits do not farm energy',()=>{
  start();const count=app.player.count;app.skillEnergy=0;
  app.dodge.trigger(1);app.dodge.update(.05);
  assert.equal(app.interactions.damagePlayer(3,'预警攻击'),'dodge');
  assert.equal(app.player.count,count);assert.equal(app.skillEnergy,12);
  app.interactions.damagePlayer(3,'预警攻击');assert.equal(app.skillEnergy,12);assert.equal(app.dodge.perfectCount,1);
  app.dodge.update(4);app.dodge.trigger(-1);app.dodge.update(.16);
  assert.equal(app.interactions.damagePlayer(3),'dodge');assert.equal(app.skillEnergy,12);
  app.dodge.update(.1);assert.equal(app.interactions.damagePlayer(1),true);assert.equal(app.player.count,count-1);
  app.dodge.update(4);app.dodge.trigger(1);app.player.invulnTimer=.5;
  assert.equal(app.interactions.damagePlayer(1),false);assert.equal(app.skillEnergy,12);
});

test('blocked edges reject without spending cooldown; pause, choosing, flight and restart gate or freeze dodge',()=>{
  start();const limit=app.currentChapter.roadWidth/2-Math.min(1.6,app.player.getRadius()*.65);
  app.player.x=app.player.targetX=limit;assert.equal(app.dodge.trigger(1),false);assert.equal(app.dodge.cooldown,0);
  assert.equal(app.dodge.trigger(-1),true);app.dodge.update(.06);
  const elapsed=app.dodge.elapsed,cooldown=app.dodge.cooldown;
  for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);app.dodge.update(5);assert.equal(app.dodge.elapsed,elapsed);assert.equal(app.dodge.cooldown,cooldown);assert.equal(app.dodge.trigger(1),false);}
  app.startChapter(4);app.subFsm.changeState('FLYING');assert.equal(app.dodge.trigger(1),false);
  app.startChapter(1);assert.equal(app.dodge.cooldown,0);assert.equal(app.dodge.perfectCount,0);assert.equal(app.player.dodgeX,null);
});

test('dodging a contact enemy does not instantly kill it, and dodged raids retain the no-hit reward',()=>{
  start();const enemy=app.levels.spawnEnemy('PanHuEnemy',0,0);
  app.dodge.trigger(1);app.interactions.update(.01,5.6);assert.equal(enemy.dead,false);
  const m=app.expedition;app.player.invulnTimer=0;app.skillEnergy=0;
  m.strikes=[{x:app.player.x,z:app.player.z,timer:.01}];m.raidCount=4;m.updateRaid(.02);
  assert.equal(m.hit,false);assert.equal(app.player.count,10);
});
