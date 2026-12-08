import {after,test} from 'node:test';
import assert from 'node:assert/strict';
import {GameApp} from '../src/app/game-app.js';
import {attackKind} from '../src/data/enemy-tactics.js';
import {installBrowser} from './helpers/browser.js';

installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());

function openRoute(id,kind) {
  app.startChapter(id);
  for(const key of ['enemies','props','gates','doors','survivors']) {
    for(const entity of app[key]) entity.dispose();
    app[key]=[];
  }
  app.boss=null;
  app.bosses.clear();
  const system=app.expedition.events,event=system.events.find(entry=>entry.kind===kind);
  assert.ok(event);
  app.player.z=event.z;
  system.update(0);
  assert.equal(system.active,event);
  return {system,event,player:app.player};
}

test('ice crossings reward alternating ground lanes, while missing a marker leaves travel active',()=>{
  let {system,event,player}=openRoute(801,'iceCrossing');
  assert.ok(app.world.river);
  assert.equal(app.scenery.depth.emplacements.length,4);
  assert.notEqual(event.pads[0].x,event.pads[1].x);
  const units=player.count;
  const step=1/60;
  for(let frame=0;frame<480 && system.active;frame++) {
    player.z+=app.currentChapter.moveSpeed*step;
    const target=event.pads[event.passed];
    player.x+=Math.max(-9*step,Math.min(9*step,target.x-player.x));
    system.update(step);
  }
  assert.equal(event.state,'completed');
  assert.equal(player.count,units+5);
  assert.equal(player.shield,3);
  assert.equal(system.finish(true),false);

  ({system,event,player}=openRoute(900,'iceCrossing'));
  player.x=event.pads[1].x;
  player.z=event.pads[0].z+4;
  system.update(.1);
  assert.equal(event.state,'missed');
  assert.equal(app.fsm.currentStateId,'PLAYING');
  assert.equal(system.hint(),null);
});

test('orbital relay rejects shots before its access strip and then accepts swept fire',()=>{
  const {system,event,player}=openRoute(1000,'relayBreach');
  assert.equal(app.world.river,null);
  assert.equal(app.scenery.depth.emplacements.length,3);
  assert.notEqual(event.target.x,event.pads[0].x);
  const {x,z}=event.target;
  const fire=()=>app.bullets.spawn({x,y:1.4,z:z-2,vz:100,dmg:99999,life:1});
  fire();app.combat.updateBullets(.05);
  assert.equal(event.target.hp,event.target.maxHp);
  assert.equal(system.view.objective.shield.visible,true);
  player.x=event.pads[0].x;player.z=event.pads[0].z;player.y=2;
  system.update(.02);assert.equal(event.passed,0);
  player.y=0;system.update(.02);assert.equal(event.passed,1);
  assert.equal(system.view.objective.shield.visible,false);
  app.bullets.clear();
  fire();app.combat.updateBullets(.05);
  assert.equal(event.state,'completed');
  assert.equal(app.skillEnergy,45);
});

test('endgame enemy hits deal damage, apply debuffs, and leave their specified fields',()=>{
  const cases=[
    ['IceSniperEnemy',801,e=>assert.ok(e.player.chillTimer>2)],
    ['GlacierRamEnemy',801,e=>assert.ok(e.enemyAbilities.hazards.some(field=>field.kind==='iceRam'))],
    ['RelayJammerEnemy',901,e=>{assert.equal(e.skillEnergy,45);assert.ok(e.dodge.cooldown>1);}],
    ['SiegeSentinelEnemy',901,e=>assert.ok(e.enemyAbilities.hazards.some(field=>field.kind==='siegeShell'))]
  ];
  for(const [id,chapter,check] of cases) {
    openRoute(chapter,chapter===801?'iceCrossing':'relayBreach');
    const player=app.player,enemy=app.levels.spawnEnemy(id,0,25);
    Object.assign(player,{x:0,z:0,forwardSpeed:0,invulnTimer:0});
    enemy.abilityCooldown=99;
    app.skillEnergy=60;app.dodge.cooldown=0;
    const initialCount=player.count;
    assert.ok(app.enemyAbilities.cast(enemy,attackKind(enemy)));
    for(let i=0;app.enemyAbilities.pending.length && i<180;i++) app.enemyAbilities.update(1/60);
    assert.ok(player.count<initialCount,id);
    check(app);
  }
});
