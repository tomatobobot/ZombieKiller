import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {ENEMIES} from '../src/data/enemies.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function arena(count=24) {
  app.startChapter(17);
  for(const key of ['enemies','props','gates','doors','survivors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.boss=null;app.bosses.clear();app.expedition.clear();
  app.player.addUnits(count-app.player.count);app.player.shield=0;app.player.invulnTimer=0;
  app.player.x=app.player.targetX=app.player.z=0;app.player.fireTimer=100;
}
function enemy(type='LittleEnemy',x=0,z=0) {
  const e=app.levels.spawnEnemy(type,x,z);e.movementLocked=true;e.abilityCooldown=100;return e;
}
function step(dt) {app.player.update(dt,app.runTime,6,0);app.interactions.update(dt,6);}

test('all ordinary monster types inflict configured contact damage, including stationary enemies, without awarding a kill',()=>{
  for(const type of Object.keys(ENEMIES).filter(type=>type!=='BOSSEnemy')) {
    arena();const e=enemy(type),count=app.player.count,gold=app.runGold,kills=app.kills;
    app.interactions.update(.01,6);
    assert.equal(app.player.count,count-(e.spec.contactDamage || 1),type);
    assert.equal(e.dead,false);assert.equal(app.runGold,gold);assert.equal(app.kills,kills);
  }
});

test('a sustained overlap has a per-enemy cooldown, pauses freeze it, and separating then returning can hurt again',()=>{
  arena();const e=enemy();app.interactions.update(.01,6);assert.equal(app.player.count,23);
  for(let i=0;i<10;i++) step(.03);assert.equal(app.player.count,23,'invulnerability ending must not cause frame-by-frame damage');
  const timer=e.contactCooldown;app.fsm.changeState('PAUSED');app.interactions.update(5,6);
  assert.equal(e.contactCooldown,timer);assert.equal(app.player.count,23);
  app.fsm.changeState('PLAYING');step(.61);assert.equal(app.player.count,22);
  e.z=20;step(1);assert.equal(app.player.count,22);e.z=0;step(.01);assert.equal(app.player.count,21);
});

test('shield, precise dodge, flight and entry grace retain their contact protections; a dash uses its own swept attack',()=>{
  for(const mode of ['shield','dodge','flight','entry','dash','invulnerable']) {
    arena();const e=enemy();
    if(mode==='shield') app.player.shield=1;
    if(mode==='dodge') {app.skillEnergy=0;app.dodge.trigger(1);}
    if(mode==='flight') app.player.y=2;
    if(mode==='entry') e.entryTimer=.9;
    if(mode==='dash') {e.casting=true;e.attackState='dash';}
    if(mode==='invulnerable') app.player.invulnTimer=.4;
    app.interactions.update(.01,6);assert.equal(app.player.count,24,mode);assert.equal(e.dead,false);
    if(mode==='shield') assert.equal(app.player.shield,0);
    if(mode==='dodge') {assert.equal(app.skillEnergy,12);assert.equal(app.dodge.perfectCount,1);}
  }
});

test('fast enemies and forward-moving squads use relative swept contact while lateral misses remain safe',()=>{
  arena();let e=enemy('LittleEnemy',0,4);e.movementLocked=false;e.speed=100;
  app.interactions.update(.1,6);assert.ok(e.z<0);assert.equal(app.player.count,23);
  arena();e=enemy('LittleEnemy',0,5);app.player.z=10;
  app.interactions.update(.1,6,0,0);assert.equal(app.player.count,23);
  arena();e=enemy('LittleEnemy',5,5);app.player.z=10;
  app.interactions.update(.1,6,0,0);assert.equal(app.player.count,24);
});

test('bulldozers still defeat contact monsters, dead enemies never hurt, and boss or elite body damage stays bounded',()=>{
  arena();let e=enemy();app.player.enableBulldozer();app.interactions.update(.01,6);
  assert.equal(e.dead,true);assert.equal(app.player.count,24);assert.equal(app.kills,1);
  arena();e=enemy();e.kill();app.interactions.update(.01,6);assert.equal(app.player.count,24);
  arena();e=app.levels.spawnMiniBoss(0,0,1);e.movementLocked=true;app.interactions.update(.01,6);assert.equal(app.player.count,20);
  arena();e=enemy('BOSSEnemy');e.movementLocked=false;e.speed=0;app.interactions.update(.01,6);
  assert.equal(app.player.count,21);assert.ok(e.z>0);
});

test('the real game loop applies contact without a skill cast and immediately ends a zero-member run',()=>{
  arena(1);enemy();app.fsm.update(1/60);
  assert.equal(app.player.count,0);assert.equal(app.fsm.currentStateId,'DEFEAT');assert.equal(app.enemyAbilities.stats.started,0);
});

test('crowds share the existing player invulnerability window and graphics quality never changes contact damage',()=>{
  for(const quality of ['low','high']) {
    arena();app.quality.setMode(quality);
    for(let i=0;i<12;i++) enemy();
    app.interactions.update(.01,6);assert.equal(app.player.count,23);
    step(.1);step(.1);assert.equal(app.player.count,23);
    step(.1);assert.equal(app.player.count,22);
    app.startChapter(1);assert.ok(app.enemies.every(e=>e.contactCooldown===0));
  }
});
