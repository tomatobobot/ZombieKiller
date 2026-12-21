import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { BUILD_PAIRS, BUILD_EVOLUTIONS } from '../src/data/builds.js';
import { UPGRADES, automaticUpgrade } from '../src/data/expeditions.js';
import { grantSupport } from '../src/systems/support-rewards.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function arena() {
  app.startChapter(1);for(const enemy of app.enemies) enemy.dispose();app.enemies=[];app.boss=null;app.player.x=0;app.player.z=0;
}
function card(id) {assert.equal(grantSupport(app,UPGRADES[id].effects),true);}
function route(core) {card(core);card(BUILD_PAIRS[core]);}

test('both mutually exclusive evolutions are reachable and later rewards never grant a second one',()=>{
  for(let chapter=1;chapter<=app.config.TOTAL_CHAPTERS;chapter++) for(const [core,pair] of Object.entries(BUILD_PAIRS)) {
    const owned=new Set([core,pair]);
    const evolutions=[0,3].map(seed=>automaticUpgrade(chapter,2,seed,owned));
    assert.deepEqual(evolutions,BUILD_EVOLUTIONS[pair]);
    for(const id of evolutions) {
      const reward=automaticUpgrade(chapter,3,0,new Set([core,pair,id]));
      assert.ok(UPGRADES[reward] && !UPGRADES[reward].effects.modules);
    }
  }
  arena();assert.equal(app.builds.canAcquire('toString'),false);
  assert.equal(grantSupport(app,UPGRADES.absoluteZero.effects),false);
  route('frostCore');card('absoluteZero');
  assert.equal(grantSupport(app,UPGRADES.thunderhead.effects),false);
  assert.notEqual(automaticUpgrade(1,2,3,app.builds.modules),'thunderhead');
  assert.match(app.builds.summary(),/绝对零度/);
});

test('frost control extends real blast range and slows more strongly while paying the damage tradeoff',()=>{
  arena();route('frostCore');card('absoluteZero');
  const origin=app.levels.spawnEnemy('PanHuEnemy',0,10),far=app.levels.spawnEnemy('PanHuEnemy',4,10),hp=far.hp;
  app.builds.enqueue('shock',origin,10);app.builds.update(.05);
  assert.ok(Math.abs(hp-far.hp-8)<.001);assert.equal(far.slowFactor,.25);assert.equal(far.slowTimer,2);
  arena();route('frostCore');card('thunderhead');
  const e=app.levels.spawnEnemy('PanHuEnemy',0,10),near=app.levels.spawnEnemy('PanHuEnemy',2,10);
  app.builds.hit(e,{dmg:1,cold:true,electric:true});app.builds.hit(e,{dmg:10,cold:true,electric:true});
  assert.equal(e.comboReadyAt,app.runTime+1.1);const before=near.hp;app.builds.update(.05);assert.ok(Math.abs(before-near.hp-9.9)<.001);
});

test('fire evolutions change actual explosion and burn behavior with their advertised costs',()=>{
  arena();route('pyroCore');card('wildfire');
  const e=app.levels.spawnEnemy('PanHuEnemy',0,10),far=app.levels.spawnEnemy('PanHuEnemy',3.6,10),hp=far.hp;
  app.builds.enqueue('burn',e,10);app.builds.update(.05);assert.ok(Math.abs(hp-far.hp-8)<.001);
  arena();route('pyroCore');card('deepEmbers');
  const target=app.levels.spawnEnemy('PanHuEnemy',0,10),outside=app.levels.spawnEnemy('LittleEnemy',3.3,10);
  app.builds.hit(target,{dmg:10,fire:true});const status=app.builds.effects.get(target);
  assert.equal(status.burn,4);assert.ok(Math.abs(status.dps-6.12)<.001);
  const health=outside.hp;app.builds.enqueue('burn',target,10);app.builds.update(.05);assert.equal(outside.hp,health);
});

test('drone rear support grants real energy and shield, while assault changes live bullet damage and cadence',()=>{
  arena();route('droneCore');card('supplyWing');app.player.shield=0;app.skillEnergy=0;
  for(let i=0;i<8;i++) app.builds.hit(app.levels.spawnEnemy('LittleEnemy',0,10),{dmg:100,isDroneBolt:true});
  assert.equal(app.player.shield,1);assert.equal(app.builds.supplyKills,8);
  assert.equal(app.skillEnergy,96);assert.equal(app.builds.droneDamage(),.8);
  arena();route('droneCore');card('assaultWing');app.skillEnergy=0;
  app.combat.updateShooting(.01);const bolt=app.bullets.pool.active.find(b=>b.isDroneBolt);
  assert.ok(Math.abs(bolt.dmg-22*app.player.damageMult*app.player.droneDamageMult*1.6)<.001);
  assert.equal(app.player.droneFireTimer,.36);
  app.builds.hit(app.levels.spawnEnemy('LittleEnemy',0,10),{dmg:100,isDroneBolt:true});assert.equal(app.skillEnergy,5);
});
