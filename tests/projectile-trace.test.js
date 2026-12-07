import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {BuffGate} from '../src/entities/gate.js';
import {DoorEntity} from '../src/entities/door.js';
import {sweptHit,sweptHitTime} from '../src/core/swept-hit.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function arena() {
  app.startChapter(1);
  for(const key of ['gates','doors','props','enemies','survivors']) {for(const e of app[key]) e.dispose();app[key]=[];}
  app.boss=null;app.bosses.clear();app.expedition.clear();app.expedition.route.restTimer=1000;
}
const fire=(opts={})=>app.bullets.spawn({x:0,y:1,z:0,vz:400,dmg:1000,life:1,...opts});

test('contact time matches swept hits for diagonal, reverse, stationary and boundary segments',()=>{
  assert.equal(sweptHitTime(0,0,0,20,0,10,1,1),.45);
  assert.equal(sweptHitTime(-5,0,5,20,0,10,.5,.5),.475);
  assert.equal(sweptHitTime(0,20,0,0,0,10,1,1),.45);
  assert.equal(sweptHitTime(0,0,0,0,0,0,1,1),0);
  for(let i=0;i<1000;i++) {
    const values=[Math.sin(i)*5,i%13,Math.cos(i*3)*5,i%13+Math.sin(i*7)*20,Math.sin(i*11)*4,i%19,.3+i%3,.4+i%4];
    assert.equal(Number.isFinite(sweptHitTime(...values)),sweptHit(...values));
  }
});

test('nearest enemies win regardless of source order, index density or a farther screw gate category',()=>{
  for(const dense of [false,true]) {
    arena();const far=app.levels.spawnEnemy('LittleEnemy',0,14),near=app.levels.spawnEnemy('LittleEnemy',0,8);
    if(dense) for(let i=0;i<90;i++) app.levels.spawnEnemy('LittleEnemy',5,i*.2);
    const gate=new BuffGate(app.scene,{x:0,z:18,width:2,hasScrew:true});app.gates.push(gate);
    fire();app.combat.updateBullets(.05);
    assert.equal(near.dead,true);assert.equal(far.dead,false);assert.equal(gate.hitAccum,0);
    assert.equal(app.combat.index.enemies.linear,!dense);
  }
});

test('closer doors block enemies and moving objectives; objectives no longer take priority through a wall',()=>{
  for(const kind of ['supply','nest','crystals']) {
    arena();const system=app.expedition.events,event={kind,lane:0,index:0,z:0,state:'pending'};
    system.events.push(event);system.begin(event);event.target.x=0;event.target.z=14;const hp=event.target.hp;
    const door=new DoorEntity(app.scene,{x:0,z:8,hp:100});app.doors.push(door);
    const enemy=app.levels.spawnEnemy('LittleEnemy',0,18);fire();app.combat.updateBullets(.05);
    assert.equal(door.dead,true);assert.equal(enemy.dead,false);assert.equal(event.target.hp,hp,kind);
  }
});

test('penetration follows the actual distance order and a later solid obstacle still stops the round',()=>{
  arena();const rear=app.levels.spawnEnemy('LittleEnemy',0,12),front=app.levels.spawnEnemy('LittleEnemy',0,8);
  const door=new DoorEntity(app.scene,{x:0,z:16,hp:100});app.doors.push(door);
  fire({dmg:1,pierce:3});app.combat.updateBullets(.05);
  assert.equal(front.hp,front.maxHp-1);assert.equal(rear.hp,rear.maxHp-1);assert.equal(door.hp,99);
  assert.equal(app.bullets.pool.active.length,0);assert.ok(app.combat.trace.records.every(r=>r.entity===null));
});

test('splash and explosion visuals originate at contact rather than the end of a fast segment',()=>{
  arena();const target=app.levels.spawnEnemy('LittleEnemy',0,10),nearby=app.levels.spawnEnemy('LittleEnemy',1.8,10),far=app.levels.spawnEnemy('LittleEnemy',0,20);
  const explode=app.vfx.explode;let point;
  app.vfx.explode=(x,y,z)=>{point={x,z};};
  try {
    fire({dmg:10,splashRadius:2});app.combat.updateBullets(.05);
    assert.equal(target.hp,target.maxHp-10);assert.equal(nearby.hp,nearby.maxHp-6.5);assert.equal(far.hp,far.maxHp);
    assert.ok(Math.abs(point.z-9.2)<1e-6);assert.equal(point.x,0);
  } finally {app.vfx.explode=explode;}
});

test('the final partial lifetime still collides, while targets beyond the real remaining range stay unharmed',()=>{
  arena();const near=app.levels.spawnEnemy('LittleEnemy',0,2.4),far=app.levels.spawnEnemy('LittleEnemy',0,4);
  fire({vz:100,life:.025});app.combat.updateBullets(.05);
  assert.equal(near.dead,true);assert.equal(far.dead,false);assert.equal(app.bullets.pool.active.length,0);
  arena();const target=app.levels.spawnEnemy('LittleEnemy',0,4);fire({vz:100,life:.025});app.combat.updateBullets(.05);
  assert.equal(target.dead,false);assert.equal(app.bullets.pool.active.length,0);
});
