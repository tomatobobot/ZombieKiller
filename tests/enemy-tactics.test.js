import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { ENEMY_ATTACKS } from '../src/data/enemy-tactics.js';
import { EnemyEntity } from '../src/entities/enemy.js';

installBrowser();const random=Math.random;Math.random=()=>.25;
const app=new GameApp({persist:false,autoStartLoop:false});after(()=>{app.destroy();Math.random=random;});
function arena(chapter=17) {
  app.selectedDifficulty='normal';app.startChapter(chapter);
  for(const key of ['enemies','props','gates','doors','survivors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.boss=null;app.bosses.clear();app.expedition.clear();app.player.x=app.player.targetX=0;app.player.z=0;
  app.player.addUnits(20);app.player.shield=0;app.player.invulnTimer=0;
}
function tick(dt) {app.runTime+=dt;app.enemyAbilities.update(dt);}

test('patrol stones lock the predicted lane, share a cooldown and can be interrupted before release',()=>{
  for(const outcome of ['hit','shield','sidestep','interrupted']) {
    arena(6);
    const p=app.player,a=app.enemyAbilities;
    p.forwardSpeed=10;p.addUnits(80-p.count);app.firepower.tier=2;
    for(const x of [-2,0,2]) {
      const e=app.expedition.route.spawnMember('LittleEnemy',x,36);
      e.abilityCooldown=0;e.spawnFade=1;
    }
    tick(.01);
    const cast=a.pending[0];
    assert.equal(cast.kind,'stone');
    assert.equal(cast.z,p.z+10*cast.total);
    assert.equal(cast.projectile.visible,false);
    if(outcome==='interrupted') cast.source.kill();
    tick(cast.launchDelay+.01);
    if(outcome!=='interrupted') {
      assert.ok(cast.launched && cast.projectile.visible);
      cast.source.kill(); // a thrown rock still lands
    }
    p.z=cast.z;
    if(outcome==='sidestep') p.x=3;
    if(outcome==='shield') p.shield=1;
    tick(cast.flightTime);
    assert.equal(a.stats.byKind.stone,1);
    assert.equal(p.count,outcome==='hit'?77:80,outcome);
    assert.equal(p.shield,0);
    assert.equal(a.pending.length,0);
    assert.equal(a.root.children.length,0);
  }
});

test('ranged specialists delay the next stone against small squads only',()=>{
  for(const size of [24,80]) {
    arena(3);
    const p=app.player,a=app.enemyAbilities;
    p.forwardSpeed=10;p.addUnits(size-p.count);app.firepower.tier=1;
    const spitter=app.levels.spawnEnemy('SpitterEnemy',0,40);
    assert.ok(a.cast(spitter,'spit'));
    spitter.kill();
    const e=app.expedition.route.spawnMember('LittleEnemy',1,32);
    e.abilityCooldown=0;e.spawnFade=1;
    tick(.5);
    assert.equal(a.stats.byKind.stone || 0,size===24?0:1);
    if(size===24) {
      tick(ENEMY_ATTACKS.stone.cooldown);
      assert.equal(a.stats.byKind.stone,1);
    }
  }
});

test('the tutorial, starter patrols, depleted squads and boss fights skip stones',()=>{
  for(const mode of ['tutorial','opening','depleted','boss']) {
    arena(mode==='tutorial'?1:6);
    const p=app.player;
    p.forwardSpeed=10;
    if(mode==='depleted') p.addUnits(5-p.count);
    app.firepower.tier=mode==='opening'?0:2;
    app.bossEngaged=mode==='boss';
    const e=app.expedition.route.spawnMember('LittleEnemy',0,36);
    e.abilityCooldown=0;e.spawnFade=1;
    tick(.01);
    assert.equal(app.enemyAbilities.pending.length,0,mode);
  }
});

test('all monster bodies, including elites and bosses, use contact shadows without permanent colored rings',()=>{
  arena();
  for(const type of Object.keys(app.config.ENEMIES)) for(const elite of [false,true]) {
    const enemy=new EnemyEntity(app.scene,type,0,24,1,null,elite);
    assert.ok(enemy.shadow.visible);
    enemy.group.traverse(node=>assert.ok(!['RingGeometry','CircleGeometry','TorusGeometry'].includes(node.geometry?.type),type));
    assert.equal(enemy.intentRing,undefined);assert.equal(enemy.dangerRing,undefined);
    enemy.dispose();
  }
});

test('residual hazards use atlas patches and release private materials without disposing shared art',()=>{
  for(const [type,kind] of [['SpitterEnemy','spit'],['EmberEnemy','ember'],['HailEnemy','hail'],['VenomEnemy','venom'],['GravityTrapperEnemy','gravityTrap']]) {
    arena();const enemy=app.levels.spawnEnemy(type,0,24);enemy.abilityCooldown=100;
    assert.equal(app.enemyAbilities.cast(enemy,kind),true);
    const cast=app.enemyAbilities.pending[0];assert.equal(cast.marker,undefined);
    app.player.x=4;tick(cast.total+.01);
    const field=app.enemyAbilities.hazards[0].marker;
    assert.equal(field.visible,true);assert.equal(field.userData.patches.length,3);
    let released=0,sharedReleased=0;
    const onSharedDispose=()=>sharedReleased++;
    app.skillFxArt.texture.addEventListener('dispose',onSharedDispose);
    for(const patch of field.userData.patches) {
      assert.equal(patch.geometry.type,'PlaneGeometry');assert.equal(patch.material.map,app.skillFxArt.texture);
      patch.material.addEventListener('dispose',()=>released++);
    }
    const opacity=field.material.opacity;app.fsm.changeState('PAUSED');tick(5);assert.equal(field.material.opacity,opacity);
    app.startChapter(17);assert.equal(released,3);assert.equal(sharedReleased,0);
    app.skillFxArt.texture.removeEventListener('dispose',onSharedDispose);
  }
});

test('ranged enemies engage before the first long-range volley arrives; killing a thrower does not erase the launched projectile',()=>{
  arena();app.player.forwardSpeed=11;
  const enemy=app.levels.spawnEnemy('SpitterEnemy',0,46);
  tick(.14);const cast=app.enemyAbilities.pending.find(c=>c.source===enemy);
  assert.ok(cast?.projectile);assert.ok(cast.z>app.player.z);assert.ok(cast.timer>=1);
  assert.equal(cast.projectile.visible,false);tick(cast.launchDelay+.001);assert.equal(cast.launched,true);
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
  tick(cast.total+.01);assert.ok(app.player.count<afterContact);assert.equal(enemy.dead,false);assert.equal(enemy.attackState,'recover');assert.ok(enemy.recoveryTimer>0);
  tick(.5);assert.equal(enemy.attackState,'ready');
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

test('dashes sweep relative to a moving player and cannot add a body hit during recovery',()=>{
  for(const mode of ['cross','parallel','protected','dodge']) {
    arena();const p=app.player,count=p.count;
    const enemy=app.levels.spawnEnemy('ChargerEnemy',0,14);
    enemy.abilityCooldown=100;
    assert.ok(app.enemyAbilities.cast(enemy,'rush'));
    const cast=app.enemyAbilities.pending[0];tick(cast.total+.01);
    if(mode==='cross' || mode==='parallel') {
      p.z=8;
      app.enemyAbilities.update(cast.total,0,mode==='cross'?0:22);
      assert.equal(p.count<count,mode==='cross');
      continue;
    }
    if(mode==='protected') {
      p.invulnTimer=.02;tick(cast.total*.96);assert.ok(!cast.hit);
      p.invulnTimer=0;tick(cast.total*.05);
      assert.ok(p.count<count);
    } else {
      app.dodge.trigger(1);app.dodge.update(.05);tick(cast.total);
      assert.equal(app.dodge.perfectCount,1);assert.equal(p.count,count);
      app.dodge.update(.3);
    }
    const after=p.count;
    for(let i=0;i<22;i++) {
      p.update(1/60,app.runTime,6,0);
      app.interactions.update(1/60,6);
    }
    assert.equal(p.count,after,mode);
  }
});

test('killing a charging enemy interrupts its attack and releases its movement lock without ground overlays',()=>{
  arena();const enemy=app.levels.spawnEnemy('ChargerEnemy',0,18);app.enemyAbilities.cast(enemy,'rush');
  assert.equal(app.enemyAbilities.root.children.length,0);
  enemy.kill();tick(.1);assert.equal(app.enemyAbilities.pending.length,0);assert.equal(enemy.casting,false);assert.ok(!enemy.movementLocked);
  arena();const shield=app.levels.spawnEnemy('ShieldEnemy',0,0);app.enemyAbilities.cast(shield,'swipe');app.player.enableBulldozer();
  app.interactions.update(.01,6);tick(.01);assert.equal(shield.dead,true);assert.equal(app.enemyAbilities.pending.length,0);
});

test('ranged enemies retreat and strafe, while fast enemies approach through the flank before converging',()=>{
  arena();const caster=app.levels.spawnEnemy('SpitterEnemy',0,18),runner=app.levels.spawnEnemy('RunnerEnemy',0,32);
  caster.update(.2,0,0,0,6,null,11);runner.update(.2,0,0,0,6);
  assert.ok(caster.z>18);assert.ok(Math.abs(caster.x)>.1);assert.ok(runner.z<32 && Math.abs(runner.x)>.1);
});

test('flank waves enter ahead at the bridge edges with dust and a grace period, without entry circles',()=>{
  arena();app.expedition.route.wave=1;app.expedition.route.spawn(52,36);
  const flank=app.enemies.filter(e=>e.flankEntry);assert.equal(flank.length,2);assert.equal(app.enemyAbilities.entries.length,2);
  for(const enemy of flank) {assert.ok(enemy.z>=app.player.z+24);assert.ok(Math.abs(enemy.x)>3);assert.ok(enemy.entryTimer>=.9);}
  tick(.4);assert.ok(flank.every(e=>!e.casting));assert.ok(app.enemyAbilities.entries.every(e=>e.enemy.entryTimer>0 && !e.marker));
  assert.ok(app.vfx.particles.active.length>0);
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
  tick(.5);
  app.player.invulnTimer=0;app.player.addShield(1);app.enemyAbilities.cast(enemy,'slam');tick(1.1);assert.equal(app.player.count,89);assert.equal(app.player.shield,0);
  tick(.5);
  app.enemyAbilities.cast(enemy,'slam');const waiting=app.enemyAbilities.pending[0];app.player.count=0;tick(2);assert.equal(waiting.timer,waiting.total);
  app.startChapter(17);assert.equal(app.enemyAbilities.pending.length,0);assert.equal(app.enemyAbilities.root.children.length,0);assert.equal(app.enemyAbilities.stats.started,0);
});

test('a prepared chapter 17 squad loses substantially more troops standing still than avoiding actual warnings, while active play stays within 2–3 minutes',()=>{
  const samples=[];
  for(const active of [false,true]) {
    // Use equal reserves across runs. Single-gate rows no longer stack rewards,
    // so the stationary squad needs enough bodies to measure 50+ losses.
    app.selectedDifficulty='normal';app.startChapter(17);app.player.addUnits(40-app.player.count);app.player.addShield(8);app.player.setWeapon('Gatlin');
    let frames=0;
    while(frames++<6500 && !['VICTORY','DEFEAT'].includes(app.fsm.currentStateId)) {
      if(app.fsm.currentStateId==='CHOOSING') {app.expedition.choose(app.expedition.pendingChoices[0]);continue;}
      if(app.skillEnergy>=100) app.combat.activateSkill();
      if(active) {
        const p=app.player,options=[-3.6,-1.8,0,1.8,3.6];
        const phase=app.bosses.phase;
        const danger=x=>app.enemyAbilities.pending.reduce((sum,c)=>sum+(Math.abs(x-c.x)<ENEMY_ATTACKS[c.kind].radius+.4 && Math.abs(p.z+p.forwardSpeed*c.timer-c.z)<5?10:0),Math.abs(x)*.01)
          +app.enemyAbilities.hazards.reduce((sum,h)=>sum+(Math.hypot(x-h.x,p.z-h.z)<2?10:0),0)
          + (phase?.zones?.some(z=>Math.abs(x-z.x)<z.width/2+.2)?10:0)
          + (phase?.shots?.some(s=>!s.landed && Math.abs(x-s.x)<1.6)?10:0);
        p.targetX=options.sort((a,b)=>danger(a)-danger(b))[0];
      }
      app.fsm.update(1/30);
    }
    samples.push({lost:app.enemyAbilities.stats.squadLost,started:app.enemyAbilities.stats.started,state:app.fsm.currentStateId,time:app.runTime});
  }
  assert.ok(samples[0].started>=30);assert.ok(samples[0].lost>=50);
  assert.ok(samples[1].lost<samples[0].lost*.4);assert.equal(samples[1].state,'VICTORY');assert.ok(samples[1].time>=120 && samples[1].time<=180);
});

test('ordinary flankers can intercept a running squad through automatic fire, with a fixed and avoidable aim',()=>{
  for(const mode of ['straight','steer','shield','interrupt','boost']) {
    arena(1);
    app.countdown=0;
    const p=app.player;
    p.addUnits(16-p.count);
    if(mode==='shield') p.shield=1;
    if(mode==='boost') p.boostTimer=3;
    const enemy=app.levels.spawnEnemy('LittleEnemy',4,mode==='boost'?26:22);
    let attack;
    for(let frame=0;frame<108;frame++) {
      app.fsm.update(1/60);
      if(!attack && enemy.casting) {
        attack=app.enemyAbilities.pending.find(c=>c.source===enemy);
        assert.equal(attack.kind,'intercept');
        assert.ok(attack.z>p.z && attack.z<=enemy.z);
        assert.ok(Math.hypot(enemy.x-attack.x,enemy.z-attack.z)<=ENEMY_ATTACKS.intercept.range);
        assert.ok(attack.total>=.62);
        if(mode==='steer') p.targetX=-3;
        if(mode==='interrupt') enemy.kill();
      }
    }
    assert.ok(attack,mode);
    assert.equal(attack.x,0);
    const hit=mode==='straight' || mode==='boost';
    assert.equal(p.count,hit?15:16,mode);
    assert.equal(p.shield,0);
    assert.equal(app.enemyAbilities.stats.landed,hit || mode==='shield'?1:0,mode);
    if(mode==='interrupt') assert.equal(app.enemyAbilities.stats.interrupted,1);
  }
});

test('ordinary interceptions are staggered, pause with the game and respect a perfect dodge through recovery',()=>{
  arena();
  const p=app.player;
  p.forwardSpeed=11;
  for(const x of [1,-1,2,-2]) app.levels.spawnEnemy('LittleEnemy',x,13).abilityCooldown=0;
  tick(.01);tick(.4);
  assert.equal(app.enemyAbilities.pending.length,1);
  const [cast]=app.enemyAbilities.pending,timer=cast.timer;
  app.fsm.changeState('PAUSED');tick(1);
  assert.equal(cast.timer,timer);
  app.fsm.changeState('PLAYING');
  for(const e of app.enemies) if(e!==cast.source) e.kill();
  tick(timer+.001);
  assert.equal(cast.phase,'dash');
  const before=p.count;
  p.z=cast.z;
  assert.ok(app.dodge.trigger(-1));
  tick(cast.total+.001);
  assert.equal(app.dodge.perfectCount,1);
  app.dodge.update(.3);
  app.interactions.update(.3,6);
  assert.equal(p.count,before);
  assert.ok(cast.source.contactCooldown>0);
});

test('a second flanker waits after interruption and a narrow road limits the reach of the lunge',()=>{
  arena(2);
  const p=app.player,system=app.enemyAbilities;
  p.forwardSpeed=10;
  const far=app.levels.spawnEnemy('LittleEnemy',0,14.2);
  assert.equal(system.cast(far,'intercept'),false);
  const first=app.levels.spawnEnemy('LittleEnemy',2,12);
  const next=app.levels.spawnEnemy('LittleEnemy',-2,12);
  assert.ok(system.cast(first,'intercept'));
  first.kill();
  tick(.5);
  assert.equal(system.pending.length,0);
  assert.equal(system.cast(next,'intercept'),false);
  tick(ENEMY_ATTACKS.intercept.cooldown);
  assert.equal(system.pending.length,1);
  assert.equal(system.pending[0].source,next);
  arena(2);
  assert.equal(system.nextInterceptAt,0);
});
