import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {BOSS_THEMES,BOSS_WEAPONS,BOSS_COMBAT} from '../src/data/bosses.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());
function arena(biome='harbor',distance=12,count=40) {
  app.startChapter(CONFIG.CHAPTERS.find(ch=>ch.biome===biome).id);
  for(const e of app.enemies) if(e!==app.boss) e.dispose();app.enemies=[app.boss];
  app.expedition.clear();app.expedition.route.restTimer=1000;
  for(const key of ['props','gates','doors','survivors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.player.z=app.boss.z-distance;app.player.x=app.player.targetX=0;
  app.player.addUnits(count-app.player.count);app.player.shield=0;app.player.invulnTimer=0;
  return app.boss;
}
function tick(seconds) {for(let t=0;t<seconds-1e-6;t+=.025) app.bosses.update(.025);}
function weapon() {app.bosses.update(BOSS_COMBAT.opening+.01);if(app.bosses.enrageTimer>0) tick(.7);assert.equal(app.bosses.phase.kind,'weapon');return app.bosses.phase;}

test('the real battle loop lets a distant boss fire before the rifle reaches it',()=>{
  const boss=arena('harbor',70,20);let firstHit=null,fired=null;
  for(let i=0;i<360 && !boss.dead && (!firstHit || !fired);i++) {
    app.fsm.update(1/60);
    if(firstHit===null && boss.hp<boss.maxHp) firstHit={engaged:app.bossEngaged,time:app.runTime,distance:boss.z-app.player.z};
    if(!fired && app.bosses.phase?.kind==='weapon' && app.bosses.phase.fired) fired={time:app.runTime,distance:boss.z-app.player.z};
  }
  assert.ok(firstHit && firstHit.engaged && firstHit.distance>28);
  assert.ok(fired && fired.time<1.2 && fired.distance>45);
  assert.ok(fired.time<firstHit.time);
});

test('offscreen bosses stay inactive, and damage in visible combat range wakes them immediately',()=>{
  const boss=arena('toxic_swamp',150);
  app.combat.damageEnemy(boss,1);tick(1);assert.equal(app.bossEngaged,false);assert.equal(app.bosses.phase,null);
  app.player.z=boss.z-60;app.combat.damageEnemy(boss,1);assert.equal(app.bossEngaged,true);
  tick(.4);assert.equal(app.bosses.phase.kind,'weapon');
});

test('weapon lead respects the real arena deceleration instead of overshooting a squad entering the boss fight',()=>{
  const boss=arena('toxic_swamp',30,40);boss.hp=boss.maxHp=1e6;let fired=false;
  const count=app.player.count;
  for(let i=0;i<180;i++) {
    app.fsm.update(1/60);const phase=app.bosses.phase;
    if(phase?.kind==='weapon') {fired=true;assert.ok(phase.shots.every(s=>s.z<=boss.z-11.5));}
    if(fired && !phase) break;
  }
  assert.equal(app.player.count,count-4);
});

test('a stationary 100-unit squad takes the opening shot by 1.2 s at both frame rates',()=>{
  for(const hz of [30,60]) {
    arena('lava_foundry',84,100);
    app.player.fireTimer=10;
    for(let i=0;i<hz*1.2 && app.player.count===100;i++) app.fsm.update(1/hz);
    assert.equal(app.player.count,88);
    assert.ok(app.runTime>=1.05 && app.runTime<=1.2);
  }
});

test('fortified squads draw a staggered pair with separate locked leads and only one shield charge per volley',()=>{
  const boss=arena('neon_cyber',70,100),p=app.player;
  p.shield=8;p.forwardSpeed=10;
  const phase=weapon(),[first,second]=phase.shots;
  assert.equal(phase.shots.length,2);
  assert.ok(Math.abs(second.z-first.z-p.forwardSpeed*second.delay)<1e-6);
  p.z=first.z;p.x=first.x;
  tick(BOSS_COMBAT.windup+phase.flight+.01);
  assert.equal(p.shield,6);assert.equal(p.count,100);
  assert.ok(app.hud.floaters.some(f=>f.text.includes('护盾 −2')));
  p.z=second.z;p.x=second.x;p.invulnTimer=0;
  tick(second.delay+.03);
  assert.equal(p.shield,6);
  assert.equal(app.bosses.phase,null);
  assert.ok(!boss.dead);
  arena('sunset_canyon',70,100);app.player.shield=8;
  assert.equal(weapon().shots.length,1,'keep a clear lane on a two-lane road');
});

test('a direct eruption breaks up to three shields, while later entry takes only field damage',()=>{
  for(const shields of [0,1,2,3,8]) {
    const boss=arena('lava_foundry',12,100),p=app.player,system=app.bosses;
    p.shield=shields;system.begin(boss);
    tick(system.phase.duration+.01);
    assert.equal(p.count,shields?100:84);
    assert.equal(p.shield,Math.max(0,shields-3));
    p.invulnTimer=0;tick(.3);
    assert.equal(p.count,shields?100:84,'no duplicate field hit');
    tick(.5);
    assert.equal(p.count,shields>3?100:shields?92:77);
    assert.equal(p.shield,Math.max(0,shields-4));
  }
  const boss=arena('lava_foundry',12,100),p=app.player,system=app.bosses;
  system.begin(boss);p.x=4;
  tick(system.phase.duration+.01);assert.equal(p.count,100);
  p.x=0;tick(.05);assert.equal(p.count,92);
});

test('every theme fires promptly on approach and rotates through both skills in the real loop',()=>{
  for(const biome of Object.keys(BOSS_THEMES)) {
    const boss=arena(biome,70,20);boss.hp=boss.maxHp=1e6;app.player.invulnTimer=60;
    let volleys=0,previous=null,firstRelease=null,followUp=null;const skills=new Set();
    for(let i=0;i<30*28;i++) {
      app.fsm.update(1/30);const phase=app.bosses.phase;
      assert.equal(app.fsm.currentStateId,'PLAYING');
      if(phase && phase!==previous) {
        if(volleys===1) followUp ??=app.runTime;
        if(phase.kind==='weapon') {
          volleys++;assert.equal(phase.spec,BOSS_WEAPONS[biome]);assert.ok(phase.shots.length<=2);
          for(const shot of phase.shots) assert.equal(shot.projectile.userData.figure.geometry,app.bossFxArt.geometries[BOSS_WEAPONS[biome].cell]);
        }
        else skills.add(phase.kind);
      }
      if(phase?.kind==='weapon' && phase.fired) firstRelease ??=app.runTime;
      previous=phase;
    }
    assert.ok(firstRelease>=.45 && firstRelease<.55,`${biome}: first release`);
    assert.ok(followUp>firstRelease && followUp<1.35,`${biome}: opening follow-up`);
    assert.ok(volleys>=2,`${biome}: weapon must recur`);
    assert.ok(skills.size>=2,`${biome}: both skills must run without manually calling begin()`);
    assert.equal(app.bossEngaged,true);
  }
});

test('close-range volleys chain into skills faster after enrage without cutting the dodge window',()=>{
  function cycle(enraged) {
    const boss=arena('harbor');
    if(enraged) boss.hp=boss.maxHp*.4;
    app.player.fireTimer=app.player.invulnTimer=10;
    const starts=[];let previous=null;
    for(let i=0;i<60*6 && starts.length<3;i++) {
      app.fsm.update(1/60);
      const phase=app.bosses.phase;
      if(phase && phase!==previous) starts.push({time:app.runTime,phase});
      previous=phase;
    }
    assert.deepEqual(starts.map(s=>s.phase.kind),['weapon','cannon','weapon']);
    const [first,skill,next]=starts;
    assert.equal(first.phase.shots.length,enraged?2:1);
    assert.ok(first.phase.shots.every(shot=>shot.landed));
    assert.ok(first.phase.duration>=.75 && first.phase.duration<.9 && skill.phase.duration>=1);
    assert.ok(boss.vulnerableTimer>0,'the counterattack bonus continues into the next windup');
    return {follow:skill.time-first.time,round:next.time-first.time};
  }
  const normal=cycle(false),rage=cycle(true);
  assert.ok(normal.round<2.45);
  assert.ok(rage.follow<normal.follow && rage.round<normal.round-.2);
});

test('weapon aim stays fixed; standing still takes meaningful damage while moving, flight, shields and precise dodges work',()=>{
  for(const defense of ['stand','move','flight','shield','dodge']) {
    arena();const phase=weapon(),shot=phase.shots[0],target={x:shot.x,z:shot.z},count=app.player.count;
    tick(.4);assert.equal(phase.fired,false);
    if(defense==='move') app.player.x=app.currentChapter.roadWidth/2-.4;
    if(defense==='flight') app.player.y=2;
    if(defense==='shield') app.player.shield=1;
    tick(phase.duration-phase.elapsed-.05);
    assert.equal(phase.fired,true);assert.deepEqual({x:shot.x,z:shot.z},target);
    if(defense==='dodge') {assert.equal(app.dodge.trigger(1),true);app.dodge.update(.02);}
    tick(.08);
    assert.equal(app.bosses.phase,null);
    assert.equal(app.player.count,defense==='stand'?count-4:count,defense);
    if(defense==='shield') assert.equal(app.player.shield,0);
    if(defense==='dodge') assert.equal(app.dodge.perfectCount,1);
  }
});

test('enraged volleys keep an escape lane, field damage clears before the next volley and glacier charges stay within range',()=>{
  for(const biome of Object.keys(BOSS_THEMES)) {
    const boss=arena(biome);boss.hp=boss.maxHp*.4;const phase=weapon();assert.equal(phase.shots.length,app.currentChapter.lanes>=3?2:1,biome);
    const w=app.currentChapter.roadWidth,laneW=w/app.currentChapter.lanes,r=Math.min(1.15,laneW*.28)+app.player.getRadius()*.18;
    assert.ok(Array.from({length:app.currentChapter.lanes},(_,i)=>-w/2+(i+.5)*laneW).some(x=>phase.shots.every(s=>Math.abs(x-s.x)>r)));
  }
  let boss=arena('arctic_glacier',65);app.bosses.weaponNext=false;app.bosses.update(.4);
  assert.equal(app.bosses.phase.kind,'weapon');assert.equal(boss.z,app.currentChapter.length);
  boss=arena('lava_foundry');app.bosses.attackIndex=1;app.bosses.begin(boss);tick(1.425);
  assert.ok(app.bosses.hazards.length>0);app.bosses.cooldown=0;
  tick(.3);assert.equal(app.bosses.phase,null,'do not cover the remaining safe lane with another volley');
  for(let i=0;i<80 && !app.bosses.phase;i++)tick(.025);
  const next=app.bosses.phase;
  assert.equal(next?.kind,'weapon');
  assert.ok(app.bosses.hazards.length>0,'lingering field and weapon preparation can briefly overlap');
  assert.ok(app.bosses.hazards.every(field=>field.life<=BOSS_COMBAT.fieldWindupOverlap));
  tick(BOSS_COMBAT.windup+.025);
  assert.equal(next.fired,true);
  assert.equal(app.bosses.hazards.length,0);
});

test('boss attack frames, charge and projectile buffers freeze in menus, keep essential visuals at low quality and release on death or restart',()=>{
  let boss=arena();const system=app.bosses,phase=weapon();
  boss.update(.01,0,0,app.player.z,5,app.vfx);const firstFrame=boss.art.pose;
  tick(.4);boss.update(.01,.4,0,app.player.z,5,app.vfx);assert.notEqual(boss.art.pose,firstFrame);
  const elapsed=phase.elapsed,scale=phase.charge.scale.clone();
  for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);system.update(5);assert.equal(phase.elapsed,elapsed);assert.deepEqual(phase.charge.scale,scale);}
  app.fsm.changeState('PLAYING');tick(.15);assert.equal(phase.fired,true);
  app.quality.setMode('low');assert.equal(phase.shots[0].projectile.visible,true);
  const position=phase.shots[0].projectile.position.clone();app.fsm.changeState('PAUSED');system.update(2);assert.deepEqual(phase.shots[0].projectile.position,position);
  app.fsm.changeState('PLAYING');
  let trail=0,material=0,shared=0;
  const shot=phase.shots[0],geometry=shot.projectile.userData.trail.geometry,map=app.skillFxArt.texture;
  geometry.addEventListener('dispose',()=>trail++);shot.projectile.userData.figure.material.addEventListener('dispose',()=>material++);
  const onShared=()=>shared++;map.addEventListener('dispose',onShared);
  boss.kill();system.update(.01);assert.equal(system.root,null);assert.deepEqual([trail,material,shared],[1,1,0]);map.removeEventListener('dispose',onShared);
  boss=arena();const charge=weapon().charge;let released=0;charge.material.addEventListener('dispose',()=>released++);
  app.startChapter(8);assert.equal(released,1);assert.equal(system.phase,null);
});
