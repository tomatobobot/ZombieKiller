import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {ENEMY_ATTACKS,attackKind} from '../src/data/enemy-tactics.js';
import {routePack,ROUTE_BUDGET} from '../src/data/route-packs.js';
import {readRgbaPng} from './helpers/png.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
const newTypes=Object.values(CONFIG.ENEMIES).filter(e=>e.atlas?.key==='zombie_variants_v2');
function arena() {
  app.selectedDifficulty='normal';app.startChapter(500);
  for(const key of ['enemies','props','doors','gates','survivors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.boss=null;app.bosses.clear();app.expedition.clear();app.enemyAbilities.clear();
  Object.assign(app.player,{x:0,targetX:0,z:0,y:0,shield:0,invulnTimer:0,forwardSpeed:0});
  app.player.addUnits(20-app.player.count);app.skillEnergy=70;
}
function caster(type) {const enemy=app.levels.spawnEnemy(type,0,22);enemy.abilityCooldown=100;return enemy;}
function cast(enemy) {assert.equal(app.enemyAbilities.cast(enemy,attackKind(enemy)),true);return app.enemyAbilities.pending.at(-1);}

test('six new monster types have complete alpha cutouts, gated introductions and recurring patrol appearances',()=>{
  assert.equal(newTypes.length,6);assert.equal(Object.keys(CONFIG.ENEMIES).length,34);
  const png=readRgbaPng(new URL('../assets/zombie_variants_v2.png',import.meta.url));
  assert.ok(png.ratio>.45);assert.ok(png.corners.every(a=>a===0));
  for(const spec of newTypes) for(const [col,rect] of spec.atlas.frameRects.entries()) {
    const [x,y,w,h]=rect,b=png.bounds(x,y,w,h,160);
    assert.ok(b && b.height>180 && b.width>90);
    assert.ok(b.x>=x+4 && b.x+b.width<=x+w-4 && b.y>=y+3 && b.y+b.height<=y+h-3,`${spec.id}/${col} clipped`);
  }
  for(const spec of newTypes) {
    app.startChapter(spec.unlock);assert.ok(app.enemies.some(e=>e.typeId===spec.id));
    app.startChapter(spec.unlock-1);assert.ok(app.enemies.every(e=>e.typeId!==spec.id));
  }
  const seen=new Set();
  for(const chapter of CONFIG.CHAPTERS) for(let wave=0;wave<12;wave++) {
    const pack=routePack(chapter,wave,CONFIG.DIFFICULTIES.nightmare);
    assert.ok(pack.members.length<=14);
    for(const member of pack.members) {const spec=CONFIG.ENEMIES[member.type];assert.ok(!spec.unlock || spec.unlock<=chapter.id);if(newTypes.some(e=>e.id===spec.id))seen.add(spec.id);}
  }
  assert.deepEqual(seen,new Set(newTypes.map(e=>e.id)));
});

test('new projectiles lock warned positions; damage and theft respect sidesteps, flight, shields, invulnerability and precise dodge',()=>{
  for(const type of ['EmberEnemy','MortarEnemy','LeechEnemy','DisruptorEnemy']) for(const mode of ['hit','sidestep','flight','shield','invulnerable','dodge']) {
    arena();const enemy=caster(type);enemy.hp=enemy.maxHp*.4;const beforeHp=enemy.hp;
    app.player.forwardSpeed=10;const pending=cast(enemy),point=[pending.x,pending.z];
    assert.ok(pending.projectile && pending.total>=1.1);
    app.player.z=pending.z;app.player.x=pending.x;
    if(mode==='sidestep') app.player.x+=4;
    if(mode==='flight') app.player.y=3;
    if(mode==='shield') app.player.addShield(1);
    if(mode==='invulnerable') app.player.invulnTimer=3;
    if(mode==='dodge') {app.dodge.trigger(1);app.dodge.update(.05);}
    app.enemyAbilities.update(pending.total+.01);
    assert.deepEqual([pending.x,pending.z],point);
    assert.equal(app.player.count<20,mode==='hit',`${type}/${mode}`);
    assert.equal(enemy.hp>beforeHp,type==='LeechEnemy' && mode==='hit');
    if(type==='DisruptorEnemy') assert.equal(app.skillEnergy,mode==='hit'?52:mode==='dodge'?82:70);
  }
});

test('new casts launch automatically, share difficulty attack slots and do not create a separate damage loop',()=>{
  for(const difficulty of ['normal','hard','nightmare']) {
    arena();app.activeDiff=CONFIG.DIFFICULTIES[difficulty];
    for(let i=0;i<8;i++) {const e=caster(['EmberEnemy','MortarEnemy','LeechEnemy','DisruptorEnemy'][i%4]);e.abilityCooldown=0;}
    app.enemyAbilities.update(.01);assert.equal(app.enemyAbilities.stats.started,1);
    app.runTime+=.4;app.enemyAbilities.update(.01);assert.equal(app.enemyAbilities.stats.started,2);
    const p=app.enemyAbilities.pressure;assert.ok(app.enemyAbilities.pending.length<=p.slots);
    assert.ok(app.enemyAbilities.pending.every(c=>c.total>=.62));
  }
});

test('ember pools persist after the thrower dies, tick within the warning, freeze on menus and release on restart',()=>{
  arena();const enemy=caster('EmberEnemy'),pending=cast(enemy);app.enemyAbilities.update(pending.launchDelay+.001);enemy.kill();
  app.player.x=4;app.enemyAbilities.update(pending.total+.01);
  assert.equal(app.enemyAbilities.hazards.length,1);const hazard=app.enemyAbilities.hazards[0];
  assert.equal(hazard.kind,'ember');app.player.x=hazard.x;app.player.z=hazard.z;
  app.enemyAbilities.update(.71);assert.ok(app.player.count<20);
  for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);const life=hazard.life;app.enemyAbilities.update(5);assert.equal(hazard.life,life);}
  let disposed=0;hazard.marker.material.addEventListener('dispose',()=>disposed++);
  app.startChapter(1);assert.equal(disposed,1);assert.equal(app.enemyAbilities.hazards.length,0);assert.equal(app.enemyAbilities.root.children.length,0);
});

test('ward armor is capped, excludes dead/far/boss targets, absorbs actual bullets and its channel can be interrupted',()=>{
  for(const interrupted of [false,true]) {
    arena();const source=caster('AegisEnemy'),ally=app.levels.spawnEnemy('LittleEnemy',3,24),far=app.levels.spawnEnemy('LittleEnemy',0,40);
    const dead=app.levels.spawnEnemy('LittleEnemy',0,24);dead.kill();
    const boss=app.levels.spawnEnemy('BOSSEnemy',0,24);boss.isBoss=true;
    const pending=cast(source);if(interrupted) source.kill();app.enemyAbilities.update(pending.total+.01);
    assert.equal(ally.armor>0,!interrupted);assert.equal(far.armor,0);assert.equal(dead.armor,0);assert.equal(boss.armor,0);
    if(!interrupted) {
      ally.update(0,0,0,0,6);assert.equal(ally.spriteMat.color.getHexString(),'b4dcff');
      app.enemyAbilities.update(.5);
      const next=cast(source);app.enemyAbilities.update(next.total+.01);assert.equal(ally.armor,ally.maxHp*.2);
      // The ally's lane is clear of caster/boss footprints; trace tests cover
      // interception separately, while this shot checks actual armor damage.
      const before=ally.hp;app.bullets.spawn({x:ally.x,y:1,z:ally.z-2,vz:100,dmg:10});app.combat.updateBullets(.02);
      assert.ok(before-ally.hp<10);assert.ok(ally.armor<ally.maxHp*.2);
    } else assert.equal(app.enemyAbilities.stats.interrupted,1);
  }
});

test('weapon kills split once with entry grace and shared budgets; bypass, cleanup and offscreen deaths never spawn children',()=>{
  for(const living of [0,35,36]) {
    arena();for(let i=0;i<living;i++) {const e=app.levels.spawnEnemy('LittleEnemy',3,40);e.expedition=true;}
    const source=caster('SplitterEnemy');source.expedition=source.routeEnemy=true;
    app.combat.damageEnemy(source,source.hp+1);const children=app.enemies.filter(e=>e.splitOffspring);
    assert.equal(children.length,Math.min(2,Math.max(0,ROUTE_BUDGET.maxAlive-living)));
    assert.ok(children.every(e=>e.entryTimer>=.9 && e.expedition && e.routeEnemy && e.gold===0 && e.z>=4.5));
    app.enemyAbilities.onDefeated(source);assert.equal(app.enemies.filter(e=>e.splitOffspring).length,children.length);
  }
  for(const mode of ['cleanup','offscreen','markersFull']) {
    arena();const source=caster('SplitterEnemy');
    if(mode==='markersFull') for(let i=0;i<8;i++) app.enemyAbilities.armEntry(app.levels.spawnEnemy('RunnerEnemy',3,30));
    if(mode==='cleanup') {source.kill();app.enemyAbilities.onDefeated(source);}
    else {if(mode==='offscreen') source.z=-8;app.combat.damageEnemy(source,source.hp+1);}
    assert.equal(app.enemies.some(e=>e.splitOffspring),false);
  }
});
