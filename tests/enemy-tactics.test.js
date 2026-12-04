import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { ENEMY_ATTACKS } from '../src/data/enemy-tactics.js';

installBrowser();const random=Math.random;Math.random=()=>.25;
const app=new GameApp({persist:false,autoStartLoop:false});after(()=>{app.destroy();Math.random=random;});
function arena(chapter=17) {
  app.selectedDifficulty='normal';app.startChapter(chapter);
  for(const key of ['enemies','props','gates','doors','survivors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.boss=null;app.bosses.clear();app.expedition.clear();app.player.x=app.player.targetX=0;app.player.z=0;
  app.player.addUnits(20);app.player.shield=0;app.player.invulnTimer=0;
}
function tick(dt) {app.runTime+=dt;app.enemyAbilities.update(dt);}

test('ranged enemies engage before the first long-range volley arrives; killing a thrower does not erase the launched projectile',()=>{
  arena();app.player.forwardSpeed=11;
  const enemy=app.levels.spawnEnemy('SpitterEnemy',0,46);
  tick(.14);const cast=app.enemyAbilities.pending.find(c=>c.source===enemy);
  assert.ok(cast?.projectile);assert.ok(cast.z>app.player.z);assert.ok(cast.timer>=1);
  enemy.kill();app.player.z=cast.z;const count=app.player.count;
  tick(cast.timer+.01);assert.ok(app.player.count<count);assert.equal(app.enemyAbilities.hazards.length,1);
});

test('body contact damages without deleting the monster, while its warned skill remains a separate attack',()=>{
  arena();const enemy=app.levels.spawnEnemy('ShieldEnemy',0,0),count=app.player.count;
  enemy.abilityCooldown=100;app.interactions.update(.01,6);
  assert.equal(enemy.dead,false);assert.equal(app.player.count,count-enemy.spec.contactDamage);
  const afterContact=app.player.count;
  enemy.abilityCooldown=0;tick(.01);const cast=app.enemyAbilities.pending[0];
  assert.equal(cast.kind,'swipe');assert.equal(enemy.attackState,'windup');assert.equal(app.player.count,afterContact);
  app.player.update(cast.total+.01,app.runTime,6,0);
  tick(cast.total+.01);assert.ok(app.player.count<afterContact);assert.equal(enemy.dead,false);assert.equal(enemy.attackState,'ready');assert.ok(enemy.recoveryTimer>0);
  app.interactions.update(.2,6);assert.ok(enemy.z>app.player.z,'contact recoil and melee recovery keep the monster in front where return fire can reach it');
});

test('committed dashes keep their warning target, use swept collision and can be sidestepped or precisely dodged',()=>{
  for(const mode of ['sidestep','dodge','hit']) {
    arena();const enemy=app.levels.spawnEnemy('ChargerEnemy',0,14);enemy.abilityCooldown=100;
    app.enemyAbilities.cast(enemy,'rush');const cast=app.enemyAbilities.pending[0],target=cast.x,count=app.player.count;
    tick(cast.total+.01);assert.equal(cast.phase,'dash');
    if(mode==='sidestep') app.player.x=3.6;
    if(mode==='dodge') {app.skillEnergy=0;app.dodge.trigger(1);app.dodge.update(.05);}
    tick(cast.total+.01);assert.equal(cast.x,target);
    if(mode==='hit') assert.ok(app.player.count<count);
    else assert.equal(app.player.count,count);
    if(mode==='dodge') {assert.equal(app.skillEnergy,12);assert.equal(app.enemyAbilities.stats.dodged,1);}
  }
});

test('killing a charging enemy interrupts its attack and releases its markers and movement lock',()=>{
  arena();const enemy=app.levels.spawnEnemy('ChargerEnemy',0,18);app.enemyAbilities.cast(enemy,'rush');
  const cast=app.enemyAbilities.pending[0];let disposed=0;cast.marker.geometry.addEventListener('dispose',()=>disposed++);
  enemy.kill();tick(.1);assert.equal(app.enemyAbilities.pending.length,0);assert.equal(enemy.casting,false);assert.ok(!enemy.movementLocked);assert.equal(disposed,1);
  arena();const shield=app.levels.spawnEnemy('ShieldEnemy',0,0);app.enemyAbilities.cast(shield,'swipe');app.player.enableBulldozer();
  app.interactions.update(.01,6);tick(.01);assert.equal(shield.dead,true);assert.equal(app.enemyAbilities.pending.length,0);
});

test('ranged enemies retreat and strafe, while fast enemies approach through the flank before converging',()=>{
  arena();const caster=app.levels.spawnEnemy('SpitterEnemy',0,18),runner=app.levels.spawnEnemy('RunnerEnemy',0,32);
  caster.update(.2,0,0,0,6,null,11);runner.update(.2,0,0,0,6);
  assert.ok(caster.z>18);assert.ok(Math.abs(caster.x)>.1);assert.ok(runner.z<32 && Math.abs(runner.x)>.1);
});

test('flank waves enter ahead at the bridge edges with a grace period and visible entry markers',()=>{
  arena();app.expedition.route.wave=1;app.expedition.route.spawn(52,36);
  const flank=app.enemies.filter(e=>e.flankEntry);assert.equal(flank.length,2);assert.equal(app.enemyAbilities.entries.length,2);
  for(const enemy of flank) {assert.ok(enemy.z>=app.player.z+24);assert.ok(Math.abs(enemy.x)>3);assert.ok(enemy.entryTimer>=.9);}
  tick(.4);assert.ok(flank.every(e=>!e.casting));assert.ok(app.enemyAbilities.entries.every(e=>e.marker.visible));
});

test('difficulty controls simultaneous attack slots and warning times; overlapping attacks retain an escape lane and ignore graphics quality',()=>{
  for(const [id,slots] of [['normal',2],['hard',3],['nightmare',4]]) {
    arena();app.activeDiff=app.config.DIFFICULTIES[id];
    for(let i=0;i<8;i++) app.enemyAbilities.cast(app.levels.spawnEnemy('SpitterEnemy',0,40),'spit');
    assert.equal(app.enemyAbilities.pending.length,slots);assert.ok(app.enemyAbilities.pending.every(c=>c.total>=.62));
  }
  arena();app.activeDiff=app.config.DIFFICULTIES.hard;
  for(const x of [0,4]) {app.player.x=x;assert.equal(app.enemyAbilities.cast(app.levels.spawnEnemy('SpitterEnemy',x,30),'spit'),true);}
  app.player.x=-4;assert.equal(app.enemyAbilities.cast(app.levels.spawnEnemy('SpitterEnemy',-4,30),'spit'),false,'a third zone would cover every safe lane');
  const targets=app.enemyAbilities.pending.map(c=>[c.x,c.z,c.total]);app.quality.setMode('low');
  assert.deepEqual(app.enemyAbilities.pending.map(c=>[c.x,c.z,c.total]),targets);
  arena();for(let i=0;i<4;i++) {const e=app.levels.spawnEnemy('SpitterEnemy',0,40);e.abilityCooldown=0;}
  tick(.01);assert.equal(app.enemyAbilities.stats.started,1);tick(.1);assert.equal(app.enemyAbilities.stats.started,1);tick(.3);assert.equal(app.enemyAbilities.stats.started,2);
});

test('area attacks remain consequential for large squads, while shields, pause, death and restart retain their protections',()=>{
  arena();app.player.addUnits(100-app.player.count);const enemy=app.levels.spawnEnemy('PanHuEnemy',0,3);enemy.abilityCooldown=100;
  app.enemyAbilities.cast(enemy,'slam');const cast=app.enemyAbilities.pending[0];
  for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);app.enemyAbilities.update(5);assert.equal(cast.timer,cast.total);}
  app.fsm.changeState('PLAYING');tick(cast.total+.01);assert.equal(app.player.count,89);assert.equal(app.enemyAbilities.stats.squadLost,11);
  app.player.invulnTimer=0;app.player.addShield(1);app.enemyAbilities.cast(enemy,'slam');tick(1.1);assert.equal(app.player.count,89);assert.equal(app.player.shield,0);
  app.enemyAbilities.cast(enemy,'slam');const waiting=app.enemyAbilities.pending[0];app.player.count=0;tick(2);assert.equal(waiting.timer,waiting.total);
  app.startChapter(17);assert.equal(app.enemyAbilities.pending.length,0);assert.equal(app.enemyAbilities.root.children.length,0);assert.equal(app.enemyAbilities.stats.started,0);
});

test('a prepared chapter 17 squad loses substantially more troops standing still than avoiding actual warnings, while active play stays within 2–3 minutes',()=>{
  const samples=[];
  for(const active of [false,true]) {
    app.selectedDifficulty='normal';app.startChapter(17);app.player.addUnits(18);app.player.addShield(8);app.player.setWeapon('Gatlin');
    let frames=0;
    while(frames++<6500 && !['VICTORY','DEFEAT'].includes(app.fsm.currentStateId)) {
      if(app.fsm.currentStateId==='CHOOSING') {app.expedition.choose(app.expedition.pendingChoices[0]);continue;}
      if(app.skillEnergy>=100) app.combat.activateSkill();
      if(active) {
        const p=app.player,options=[-3.6,-1.8,0,1.8,3.6];
        const danger=x=>app.enemyAbilities.pending.reduce((sum,c)=>sum+(Math.abs(x-c.x)<ENEMY_ATTACKS[c.kind].radius+.4 && Math.abs(p.z+p.forwardSpeed*c.timer-c.z)<5?10:0),Math.abs(x)*.01)
          +app.enemyAbilities.hazards.reduce((sum,h)=>sum+(Math.hypot(x-h.x,p.z-h.z)<2?10:0),0);
        p.targetX=options.sort((a,b)=>danger(a)-danger(b))[0];
      }
      app.fsm.update(1/30);
    }
    samples.push({lost:app.enemyAbilities.stats.squadLost,started:app.enemyAbilities.stats.started,state:app.fsm.currentStateId,time:app.runTime});
  }
  assert.ok(samples[0].started>=30);assert.ok(samples[0].lost>=50);
  assert.ok(samples[1].lost<samples[0].lost*.4);assert.equal(samples[1].state,'VICTORY');assert.ok(samples[1].time>=120 && samples[1].time<=180);
});
