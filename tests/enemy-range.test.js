import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {ENEMY_ATTACKS,ENEMY_PRESSURE,ENEMY_ENGAGEMENT,isRangedAttack,attackKind,enemyAwakeDistance} from '../src/data/enemy-tactics.js';

installBrowser();const originalRandom=Math.random;Math.random=()=>.25;
const app=new GameApp({persist:false,autoStartLoop:false});after(()=>{app.destroy();Math.random=originalRandom;});
const shooters=Object.values(CONFIG.ENEMIES).filter(e=>isRangedAttack(e.ability));
function arena() {
  app.selectedDifficulty='normal';app.startChapter(500);
  for(const key of ['enemies','props','doors','gates','survivors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.boss=null;app.bosses.clear();app.expedition.clear();app.expedition.route.restTimer=100;
  app.player.addUnits(20-app.player.count);Object.assign(app.player,{x:0,targetX:0,z:0,y:0,shield:0,invulnTimer:0,forwardSpeed:0});
}

test('every ranged monster can actually acquire a target at its extended range, with a strict radial limit',()=>{
  assert.equal(shooters.length,11);
  for(const spec of shooters) for(const inside of [true,false]) {
    arena();const range=ENEMY_ATTACKS[spec.ability].range;
    assert.ok(range>=50 && range<=82);assert.ok(range<ENEMY_ENGAGEMENT.visibleAhead);
    const enemy=app.levels.spawnEnemy(spec.id,0,range+(inside?-1:1));enemy.abilityCooldown=0;
    app.enemyAbilities.update(.01);
    assert.equal(app.enemyAbilities.pending.length,inside?1:0,spec.id);
    assert.ok(enemyAwakeDistance(enemy)>=range && enemyAwakeDistance(enemy)<=ENEMY_ENGAGEMENT.far);
  }
  arena();const e=app.levels.spawnEnemy('SpitterEnemy',5,63.9);e.abilityCooldown=0;
  app.enemyAbilities.update(.01);assert.equal(app.enemyAbilities.pending.length,0,'distance includes the lateral offset');
});

test('a ranged enemy returns fire beyond 52m before the moving squad first lands a long-range shot',()=>{
  arena();app.player.setWeapon('Gatlin');const enemy=app.levels.spawnEnemy('SpitterEnemy',0,62);
  let firstShot=null,firstHit=null;const original=app.combat.damageEnemy.bind(app.combat);
  app.combat.damageEnemy=(target,...args)=>{if(target===enemy && firstHit===null)firstHit=app.runTime;return original(target,...args);};
  try {
    for(let i=0;i<150 && app.fsm.currentStateId==='PLAYING';i++) {
      app.fsm.update(1/60);
      if(firstShot===null && enemy.casting) firstShot={time:app.runTime,distance:enemy.z-app.player.z};
    }
    assert.ok(firstShot && firstShot.distance>52,JSON.stringify(firstShot));
    assert.ok(firstHit!==null && firstShot.time<firstHit);
    assert.ok(app.enemyAbilities.stats.started>=1);assert.ok(app.enemyAbilities.stats.landed>=1);
  } finally {app.combat.damageEnemy=original;}
});

test('far projectiles add reaction time, lead forward travel once and preserve dodges, shields and flight',()=>{
  for(const mode of ['hit','sidestep','shield','flight','dodge']) {
    arena();app.player.forwardSpeed=14;const enemy=app.levels.spawnEnemy('MortarEnemy',0,80);enemy.abilityCooldown=100;
    app.enemyAbilities.cast(enemy,'mortar');const c=app.enemyAbilities.pending[0],point=[c.x,c.z];
    assert.ok(c.total>ENEMY_ATTACKS.mortar.windup);assert.ok(c.total<=ENEMY_ATTACKS.mortar.windup+.45);
    assert.equal(c.z,14*c.total);app.player.z=c.z;app.enemyAbilities.update(c.total/2);
    assert.equal(app.player.count,20,'the long shot cannot hit before its warning finishes');
    if(mode==='sidestep')app.player.x=4;
    if(mode==='shield')app.player.addShield(1);
    if(mode==='flight')app.player.y=3;
    if(mode==='dodge'){app.dodge.trigger(1);app.dodge.update(.05);}
    app.enemyAbilities.update(c.timer+.01);assert.deepEqual([c.x,c.z],point);
    assert.equal(app.player.count<20,mode==='hit',mode);
  }
});

test('hidden, fading and out-of-view actors cannot start attacks; melee actors keep their near activation window',()=>{
  for(const mode of ['hidden','fading','distant']) {
    arena();const e=app.levels.spawnEnemy('MortarEnemy',0,mode==='distant'?90:72);e.abilityCooldown=0;
    if(mode==='hidden')e.group.visible=false;
    if(mode==='fading')e.spawnFade=.5;
    app.enemyAbilities.update(1);assert.equal(app.enemyAbilities.pending.length,0,mode);
    if(mode!=='distant') {
      e.group.visible=true;e.spawnFade=1;app.enemyAbilities.update(.01);assert.equal(app.enemyAbilities.pending.length,1);
    }
  }
  arena();const melee=app.levels.spawnEnemy('LittleEnemy',0,70),ranged=app.levels.spawnEnemy('MortarEnemy',2,70);
  melee.update(.1,0,0,0,6);ranged.update(.1,0,0,0,6);
  assert.equal(melee.z,70);assert.ok(ranged.z<70);assert.equal(enemyAwakeDistance(melee),52);
});

test('expanded engagement uses the original attack slots in every difficulty and freezes long-shot timers on menus',()=>{
  for(const difficulty of Object.keys(ENEMY_PRESSURE)) {
    arena();app.activeDiff=CONFIG.DIFFICULTIES[difficulty];
    for(let i=0;i<8;i++)app.enemyAbilities.cast(app.levels.spawnEnemy('SpitterEnemy',0,62),'spit');
    assert.equal(app.enemyAbilities.pending.length,ENEMY_PRESSURE[difficulty].slots);
    const c=app.enemyAbilities.pending[0],timer=c.timer;
    for(const state of ['PAUSED','CHOOSING']){app.fsm.changeState(state);app.enemyAbilities.update(3);assert.equal(c.timer,timer);}
    let disposed=0;c.projectile.userData.trail.geometry.addEventListener('dispose',()=>disposed++);
    app.startChapter(1);assert.equal(disposed,1);assert.equal(app.enemyAbilities.pending.length,0);
  }
});

test('the player retains the real railgun range while enemies never fire from beyond their visible engagement cap',()=>{
  arena();const enemy=app.levels.spawnEnemy('MortarEnemy',0,100);enemy.abilityCooldown=0;
  const gun=CONFIG.WEAPONS.SiegeRailgun;app.player.setWeapon(gun.id);app.player.update(.3,0,6,0);
  app.player.fireTimer=0;app.combat.updateShooting(0);
  for(const b of app.bullets.pool.active){b.x=0;b.vx=0;}
  for(let i=0;i<74;i++){app.enemyAbilities.update(1/60);app.combat.updateBullets(1/60);}
  assert.ok(enemy.hp<enemy.maxHp);assert.equal(app.enemyAbilities.stats.started,0);
  assert.equal(gun.bulletSpeed,85);assert.equal(gun.life || 1.25,1.25);
});
