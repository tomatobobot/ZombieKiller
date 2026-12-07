import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { CONFIG } from '../src/data/config.js';
import { BUILD_CORES, BUILD_PAIRS } from '../src/data/builds.js';
import { UPGRADES, upgradeChoices } from '../src/data/expeditions.js';
import { grantSupport } from '../src/systems/support-rewards.js';

installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());
function arena() {
  app.startChapter(8);
  for(const key of ['enemies','props','gates','doors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.boss=null;app.player.z=0;app.player.x=0;
}
function card(id) {assert.equal(grantSupport(app,UPGRADES[id].effects),true);}

test('every chapter offers three distinct cores, then an unowned matching combination',()=>{
  for(let chapter=1;chapter<=app.config.TOTAL_CHAPTERS;chapter++) for(let seed=0;seed<6;seed++) {
    assert.deepEqual(new Set(upgradeChoices(chapter,0,seed)),new Set(BUILD_CORES));
    for(const core of BUILD_CORES) {
      const hand=upgradeChoices(chapter,1,seed,[core]);
      assert.equal(hand[0],BUILD_PAIRS[core]);assert.equal(new Set(hand).size,3);
      assert.ok(!upgradeChoices(chapter,2,seed,[core,BUILD_PAIRS[core]]).includes(BUILD_PAIRS[core]));
    }
  }
});

test('actual pooled bullets freeze targets and repeated hits trigger bounded frost-electric damage',()=>{
  arena();card('frostCore');card('stormLink');
  const e=app.levels.spawnEnemy('PanHuEnemy',0,10),near=app.levels.spawnEnemy('PanHuEnemy',2,10);
  const fire=()=>{app.bullets.spawn({x:0,y:.8,z:8,vz:100,dmg:4,...app.builds.projectile(CONFIG.WEAPONS.PuTongiNanAK)});app.combat.updateBullets(.05);};
  fire();assert.ok(e.slowTimer>=2);assert.equal(e.slowFactor,.6);
  fire();assert.equal(app.builds.procs.shock,1);
  const hp=near.hp;app.builds.update(.05);assert.ok(near.hp<hp);assert.equal(app.builds.queue.length,0);
  fire();assert.equal(app.builds.procs.shock,1,'same target has a combo cooldown');
  for(let i=0;i<60;i++) app.builds.enqueue('shock',e,1);
  assert.equal(app.builds.queue.length,32);app.builds.update(.05);assert.equal(app.builds.queue.length,26);
});

test('burning kills and the final damage-over-time tick explode exactly once without recursive bursts',()=>{
  arena();card('pyroCore');card('fuelCatalyst');
  const e=app.levels.spawnEnemy('PanHuEnemy',0,10),near=app.levels.spawnEnemy('PanHuEnemy',2,10);
  app.builds.hit(e,{dmg:1,fire:true});
  e.hp=.02;
  app.builds.effects.get(e).burn=.1;
  const gold=app.runGold,hp=near.hp;
  app.builds.update(.1);
  assert.equal(e.dead,true);assert.equal(app.builds.procs.burn,1);assert.ok(app.runGold>gold);assert.ok(near.hp<hp);
  app.builds.update(.1);assert.equal(app.builds.procs.burn,1);
  const fresh=app.levels.spawnEnemy('LittleEnemy',0,14);
  app.builds.hit(fresh,{dmg:100,fire:true});assert.equal(app.builds.procs.burn,2,'a lethal fire hit also ignites');
});

test('drone combination changes real volleys and awards extra skill energy only on drone kills',()=>{
  arena();const before=app.player.droneDamageMult;card('droneCore');card('droneRelay');
  assert.ok(app.player.droneDamageMult>=before+.25);assert.equal(app.player.droneCount,2);
  const e=app.levels.spawnEnemy('LittleEnemy',0,12);
  app.combat.updateShooting(.01);
  const bolts=app.bullets.pool.active.filter(b=>b.isDroneBolt);
  assert.equal(bolts.length,2);assert.ok(bolts.every(b=>b.chainCount===1 && b.electric));
  assert.equal(app.player.droneFireTimer,.30);
  app.skillEnergy=0;app.builds.hit(e,{dmg:100,isDroneBolt:true});
  assert.equal(app.skillEnergy,7);assert.equal(app.builds.procs.drone,1);
  assert.equal(grantSupport(app,UPGRADES.droneCore.effects),false);
  assert.equal(app.player.droneCount,2);
});

test('pause and choosing freeze effects; restart clears modules, DOT and recycled bullet flags',()=>{
  arena();card('pyroCore');const e=app.levels.spawnEnemy('PanHuEnemy',0,10);
  app.builds.hit(e,{dmg:1,fire:true});const hp=e.hp;
  for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);app.builds.update(5);assert.equal(e.hp,hp);}
  app.bullets.spawn({x:0,y:1,z:0,fire:true,cold:true,electric:true});app.bullets.clear();
  const b=app.bullets.spawn({x:0,y:1,z:0});assert.equal(b.fire || b.cold || b.electric,false);
  app.startChapter(8);assert.equal(app.builds.modules.size,0);assert.equal(app.builds.effects.size,0);assert.equal(app.builds.queue.length,0);
});

test('fuel catalyst changes fire-ignited barrels without changing ordinary collisions',()=>{
  arena();card('fuelCatalyst');
  const e=app.levels.spawnEnemy('PanHuEnemy',6.5,10),barrel=app.levels.spawnProp('oilBarrel',0,10);
  const hp=e.hp;app.interactions.breakProp(barrel);assert.equal(e.hp,hp);
  app.interactions.breakProp(barrel,{ignited:true});assert.ok(e.hp<hp);
});
