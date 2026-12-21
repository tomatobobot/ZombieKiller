import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {encounterMembers} from '../src/data/enemy-encounters.js';
import {patrolAdjustment,ROUTE_BUDGET} from '../src/data/route-packs.js';

installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());

function arena(chapter=17) {
  app.startChapter(chapter);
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

test('chapter 6 patrols stay close from 40% under evolved plasma fire at 30 and 60 Hz',()=>{
  const random=Math.random;
  try {
    for(const hz of [30,60]) {
      let seed=500;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      arena(6);
      const p=app.player,route=app.expedition.route;
      route.restTimer=0;
      p.z=app.currentChapter.length*.4;
      p.addUnits(180-p.count);p.shield=0;
      p.setWeapon('PlasmaRailgun');p.damageMult=1.4;p.fireRateMult=1.65;
      app.kills=75;app.firepower.tier=2;
      let empty=0,total=0,gap=0,longest=0;
      for(let i=0;i<hz*24;i++) {
        app.fsm.update(1/hz);
        if(i<hz*2) continue;
        const count=app.enemies.filter(e=>e.routeEnemy && !e.dead && e.typeId==='LittleEnemy' && e.z>=p.z && e.z<=p.z+24).length;
        if(!count) empty++;
        gap=count?0:gap+1;
        longest=Math.max(longest,gap);
        total+=count;
      }
      assert.ok(app.performance.damageSources.get('丧尸投石')>0,'straight running should cost troops at '+hz+' Hz');
      assert.ok(total/(hz*22)>=3 && empty/(hz*22)<.2,'patrol density at '+hz+' Hz');
      assert.ok(longest<hz*2,'no prolonged gaps within 24 m');
      assert.ok(route.maxAlive<=ROUTE_BUDGET.maxAlive);
    }
  } finally {Math.random=random;}
});

test('large evolved squads retain damage growth and full boss power within the same shot budget',()=>{
  arena(6);
  const p=app.player;
  p.addUnits(180-p.count);p.setWeapon('PlasmaRailgun');app.firepower.tier=2;
  function volley(fraction) {
    p.z=app.currentChapter.length*fraction;
    app.bullets.clear();p.fireTimer=0;app.firepower.volley=0;
    app.combat.updateShooting(0);
    const shots=app.bullets.pool.active.filter(b=>b.source===p.weaponId);
    return {count:shots.length,damage:shots.reduce((sum,b)=>sum+b.dmg,0)};
  }
  const before=volley(.399),mid=volley(.4);
  assert.equal(before.count,16);
  assert.equal(mid.count,16);
  assert.ok(mid.damage<before.damage*.8);
  app.bossEngaged=true;
  const boss=volley(.95);
  assert.equal(boss.count,16);
  assert.ok(boss.damage>before.damage);
  app.bossEngaged=false;
  let last=0;
  for(let n=1;n<=220;n++) {
    p.addUnits(n-p.count);
    const {damage}=volley(.6);
    assert.ok(damage>last,'total damage must grow at '+n);
    last=damage;
  }
});

test('stacked speed bonuses leave distinct volleys at 30 and 60 Hz including boss fights',()=>{
  for(const hz of [30,60]) for(const boss of [false,true]) {
    arena(6);
    const p=app.player;
    p.addUnits(180-p.count);p.setWeapon('Gatlin');
    p.z=app.currentChapter.length*.6;
    p.fireRateMult=2.6;p.overdriveTimer=10;p.boostTimer=10;p.fireTimer=0;
    app.firepower.tier=2;app.firepower.fastUntil=10;app.bossEngaged=boss;
    let last=-hz,volleys=0;
    for(let frame=0;frame<2*hz;frame++) {
      app.combat.updateShooting(1/hz);
      const shots=app.bullets.pool.active;
      if(!shots.length) continue;
      assert.equal(shots.length,16);
      assert.ok((frame-last)/hz>=1/15,'at least one empty frame even at 30 Hz');
      assert.ok(shots[0].halo.scale.x<.3);
      last=frame;volleys++;app.bullets.clear();
    }
    assert.equal(volleys,28);
  }
});

test('compact shot art and glow reset on reuse and rate upgrades retain a damage benefit',()=>{
  arena(6);
  const pool=app.bullets;
  const small=pool.spawn({x:0,y:1,z:0,shotStyle:'storm',compact:true});
  assert.ok(small.element.scale.y<=.52 && small.mesh.scale.z<1);
  pool.clear();
  const normal=pool.spawn({x:0,y:1,z:0,shotStyle:'storm'});
  assert.equal(normal,small);
  assert.equal(normal.mesh.scale.z,1);
  assert.equal(normal.halo.scale.x,.65);
  assert.equal(normal.halo.material.opacity,.72);
  assert.ok(normal.element.scale.y>1);
  const p=app.player;
  p.setWeapon('Gatlin');
  let previous=0;
  for(const rate of [1,1.25,1.5,2,2.6]) {
    pool.clear();p.fireTimer=0;p.fireRateMult=rate;
    app.combat.updateShooting(0);
    const dps=pool.pool.active.reduce((sum,b)=>sum+b.dmg,0)/p.fireTimer;
    assert.ok(dps>previous);
    previous=dps;
  }
});

test('reserve fire grows with squad size and the late campaign and bosses keep full strength',()=>{
  arena(6);
  const p=app.player,efficiency=1-.45*patrolAdjustment(app);
  let previous=0;
  for(let n=1;n<=220;n++) {
    p.addUnits(n-p.count);
    const power=p.getPowerScale(efficiency)*Math.min(n,16);
    assert.ok(power>previous);
    if(n<=24) assert.equal(p.getPowerScale(efficiency),p.getPowerScale());
    else assert.ok(p.getPowerScale(efficiency)<p.getPowerScale());
    previous=power;
  }
  app.bossEngaged=true;
  assert.equal(patrolAdjustment(app),0);
  arena(100);
  assert.equal(patrolAdjustment(app),0);
});

test('late common patrols yield less orbital energy, with no change to early or special kills',()=>{
  arena(6);
  const p=app.player,route=app.expedition.route;
  for(const [fraction,type,gain] of [[.399,'LittleEnemy',4],[.4,'LittleEnemy',1],[.6,'LittleEnemy',1],[.6,'RunnerEnemy',4]]) {
    p.z=app.currentChapter.length*fraction;
    app.skillEnergy=0;
    const e=route.spawnMember(type,0,p.z+36);
    app.combat.damageEnemy(e,e.maxHp);
    assert.equal(app.skillEnergy,gain);
  }
});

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
