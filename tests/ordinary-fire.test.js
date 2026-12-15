import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {encounterMembers} from '../src/data/enemy-encounters.js';

installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());

function arena() {
  app.startChapter(17);
  for(const key of ['enemies','props','gates','doors','survivors']) {
    for(const entity of app[key]) entity.dispose();
    app[key]=[];
  }
  app.boss=null;
  app.bosses.clear();
  app.expedition.clear();
  app.expedition.route.restTimer=100;
  Object.assign(app.player,{x:0,targetX:0,z:0});
}

test('ordinary patrols get a visible approach through sustained fire without spawn immunity',()=>{
  const random=Math.random;
  try {
    for(const hz of [30,60]) {
      let seed=500;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      arena();
      const p=app.player;
      p.addUnits(80-p.count);
      p.setWeapon('PlasmaRailgun');
      p.damageMult=1.4;p.fireRateMult=1.65;
      for(let i=0;i<hz*1.5;i++) app.fsm.update(1/hz);
      const wave=Array.from({length:9},(_,i)=>{
        const e=app.levels.spawnEnemy('LittleEnemy',(i%3-1)*2.8,p.z+44+3*Math.floor(i/3),app.currentChapter.hpScale*.72);
        e.spawnFade=0;e.expedition=e.routeEnemy=true;
        return e;
      });
      const start=wave.map(e=>e.z);
      for(let i=0;i<hz;i++) app.fsm.update(1/hz);
      assert.ok(wave.some(e=>e.hp<e.maxHp),'incoming shots still deal damage');
      assert.ok(wave.filter((e,i)=>!e.dead && e.spawnFade===1 && start[i]-e.z>4).length>=7);
      for(let i=0;i<hz*2;i++) app.fsm.update(1/hz);
      assert.ok(wave.every(e=>e.combatDefeated),'strong upgrades still clear the patrol');
    }
  } finally {Math.random=random;}
});

test('ranged focus is shared by direct and secondary hits per target and recovers with game time',()=>{
  arena();
  const spawn=()=>app.levels.spawnEnemy('LittleEnemy',0,44);
  const a=spawn(),b=spawn(),c=spawn();
  const shot={dmg:10};
  app.builds.hit(a,shot);
  assert.equal(a.hp,a.maxHp-10);
  app.builds.hit(a,shot,.5,true);
  app.builds.hit(a,shot,.5,true);
  app.builds.hit(b,{dmg:20});
  assert.ok(Math.abs(b.hp-a.hp)<1e-8);
  const hp=a.hp;
  app.builds.hit(a,shot);
  assert.ok(hp-a.hp>0 && hp-a.hp<1);
  app.runTime+=1;
  const before=a.hp;
  app.builds.hit(a,shot);
  assert.equal(a.hp,before-10);
  app.builds.hit(c,{dmg:100,counter:true});
  assert.ok(c.combatDefeated);
});

test('close hits, specials and short shots from a recycled projectile retain their full strength',()=>{
  arena();
  for(const [type,z] of [['LittleEnemy',12],['PanHuEnemy',50],['RunnerEnemy',32]]) {
    const enemy=app.levels.spawnEnemy(type,0,z);
    app.builds.hit(enemy,{dmg:30});
    assert.equal(enemy.hp,enemy.maxHp-30);
    enemy.kill();
  }
  const shot=app.bullets.spawn({x:0,y:1,z:0});
  app.bullets.clear();
  const close=app.bullets.spawn({x:0,y:1,z:41,dmg:70,vz:60});
  assert.equal(shot,close);
  const target=app.levels.spawnEnemy('LittleEnemy',0,44);
  app.combat.updateBullets(.1);
  assert.ok(target.combatDefeated);
});

test('encounter melee starts ahead of the old firing line and in front of the back row',()=>{
  const plan=encounterMembers(app.currentChapter,0,8);
  const melee=plan.filter(m=>m.role==='melee');
  assert.ok(melee.length>0 && melee.every(m=>m.distance>=34 && m.distance<=38));
  assert.ok(plan.filter(m=>['support','ranged'].includes(m.role)).every(m=>m.distance>38));
});
