import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {BOSS_THEMES} from '../src/data/bosses.js';
import {normalizeSave} from '../src/platform/save-store.js';

const browser=installBrowser(),app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function arena() {
  app.startChapter(1);
  for(const key of ['enemies','props','gates','doors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.boss=null;app.bosses.clear();app.expedition.clear();app.performance.clear();
  app.player.addUnits(12-app.player.count);app.player.shield=0;app.player.update(.3,0,6,0);
}
function volley() {app.bullets.clear();app.player.fireTimer=0;app.combat.updateShooting(0);return [...app.bullets.pool.active];}
function bossArena(biome) {
  const chapter=CONFIG.CHAPTERS.find(ch=>ch.biome===biome);app.startChapter(chapter.id);
  app.bossEngaged=true;app.player.z=app.boss.z-12;app.player.addUnits(20);app.player.shield=0;
  return app.boss;
}

test('formations change coverage and armour penetration with one shared switch cooldown',()=>{
  arena();const original=Math.random;Math.random=()=>.5;
  try {
    const circle=volley();assert.ok(circle.some(b=>b.vx<0) && circle.some(b=>b.vx>0));
    assert.equal(app.player.toggleFormation(),'triangle');assert.equal(app.player.toggleFormation(),'triangle');
    const triangle=volley();assert.ok(triangle.every(b=>b.vx===0 && b.armorPierce===.35));
    const normal=app.levels.spawnEnemy('ShieldEnemy',0,8),focused=app.levels.spawnEnemy('ShieldEnemy',0,8);
    app.combat.damageEnemy(normal,100);app.combat.damageEnemy(focused,100,1,0,triangle[0].armorPierce);
    assert.ok(focused.hp<normal.hp);assert.ok(focused.armor>normal.armor,'focused shots bypass some absorption rather than granting free armour removal');
    app.player.update(1.2,1.2,6,0);assert.equal(app.player.toggleFormation(),'circle');
  } finally {Math.random=original;}
});

test('only a real perfect dodge arms one stronger piercing volley, which expires and resets without farming',()=>{
  arena();app.dodge.trigger(1);assert.equal(app.dodge.counterTimer,0);
  const plain=volley()[0].dmg;app.interactions.damagePlayer(1);assert.ok(app.dodge.counterTimer>0);
  const armed=app.dodge.counterTimer;app.fsm.changeState('PAUSED');app.dodge.update(3);assert.equal(app.dodge.counterTimer,armed);
  app.fsm.changeState('PLAYING');const shots=volley();assert.ok(shots.every(b=>b.counter && b.knockback===1.2));
  assert.ok(Math.abs(shots[0].dmg-plain*1.5)<1e-8);assert.equal(shots[0].pierceLeft,2);assert.equal(app.dodge.counterVolleys,1);
  assert.ok(volley().every(b=>!b.counter && b.knockback===0));
  const target=app.levels.spawnEnemy('PanHuEnemy',0,8);app.builds.hit(target,{dmg:1,knockback:1.2});assert.equal(target.z,9.2);
  app.dodge.update(4);app.dodge.trigger(-1);app.interactions.damagePlayer(1);app.dodge.update(2);
  assert.equal(app.dodge.counterTimer,0);assert.equal(app.player.counterReady,false);
  app.startChapter(1);assert.equal(app.dodge.counterVolleys,0);
});

test('elite defeats grant immediate supplies once, while bypassing enemies grants no kill or extra reward',()=>{
  arena();const elite=app.levels.spawnMiniBoss(0,8,1);const baseGold=elite.gold;
  app.combat.damageEnemy(elite,100000);assert.equal(app.performance.elites,1);assert.equal(app.player.shield,1);
  assert.equal(app.runGold,baseGold+30);assert.equal(app.skillEnergy,30);
  app.combat.damageEnemy(elite,100000);assert.equal(app.runGold,baseGold+30);
  const passed=app.levels.spawnEnemy('LittleEnemy',0,-20);app.performance.observe(passed);passed.kill();
  assert.equal(app.performance.defeated,1);assert.equal(app.performance.snapshot(true).killRate,50);
});

test('ratings reward engagement/rescues and penalise real hits, with best records isolated by chapter and difficulty',()=>{
  arena();app.rescuedRoles=app.survivors.map(n=>n.role);app.expedition.stages=[{},{}];app.expedition.completed=2;
  for(let i=0;i<10;i++) app.combat.damageEnemy(app.levels.spawnEnemy('LittleEnemy',0,8),10000);
  assert.equal(app.performance.finish(true).grade,'S');assert.equal(app.saveData.bestRatings['1:normal'],100);
  app.performance.hurt(3);assert.equal(app.performance.hits,1);
  app.performance.finish(true);assert.equal(app.saveData.bestRatings['1:normal'],100);
  const save=normalizeSave({...app.saveData,bestRatings:{'1:normal':100,'2:hard':77,'501:normal':90,[`${app.config.TOTAL_CHAPTERS+1}:normal`]:90,'1:invalid':95}});
  assert.deepEqual(save.bestRatings,{'1:normal':100,'2:hard':77,'501:normal':90});assert.equal(browser.storage.size,0);
  arena();for(let i=0;i<10;i++) app.performance.observe(app.levels.spawnEnemy('LittleEnemy',0,8));
  assert.notEqual(app.performance.snapshot(true).grade,'S');assert.equal(app.performance.finish(false).grade,'D');
});

test('automatic rewards complete an existing build and keep both evolution paths reachable',()=>{
  for(const [seed,evolution] of [[0,'absoluteZero'],[3,'thunderhead']]) {
    arena();app.expedition.seed=seed;app.builds.acquire('frostCore');
    assert.ok(app.expedition.grantUpgrade());assert.ok(app.builds.has('stormLink'));
    assert.ok(app.expedition.grantUpgrade());assert.ok(app.builds.has(evolution));
    assert.equal(app.builds.modules.size,3);
  }
});

test('all map themes have distinct attacks, clear windups and bounded fields which freeze and dispose',()=>{
  for(const [biome,theme] of Object.entries(BOSS_THEMES)) {
    const boss=bossArena(biome),system=app.bosses;assert.equal(boss.displayName,theme.name);
    for(const attack of [0,1]) {
      system.attackIndex=attack;system.begin(boss);const phase=system.phase;
      assert.ok(phase.duration>=1 && phase.duration<=1.15 && phase.zones.length>=1);
      if(theme.patterns) assert.equal(phase.kind,theme.patterns[attack]);
      app.fsm.changeState('PAUSED');system.update(4);assert.equal(phase.elapsed,0);app.fsm.changeState('PLAYING');
      system.update(1.4);assert.ok(system.hazards.length<=4);
      if(system.phase) {system.phase.markers.forEach(m=>system.remove(m));system.phase.balls.forEach(m=>system.remove(m));system.phase=null;}
    }
    const root=system.root;boss.kill();system.update(.05);assert.equal(system.root,null);assert.equal(root.parent,null);assert.equal(system.covers.length,0);
  }
});

test('desert cover blocks the storm, takes real damage and breaks before the next covered lane is used',()=>{
  const boss=bossArena('desert_ruins'),system=app.bosses;system.begin(boss);
  const cover=system.covers[0],count=app.player.count;app.player.x=app.player.targetX=cover.x;
  let disposed=0;cover.mesh.geometry.addEventListener('dispose',()=>disposed++);
  system.update(1.4);assert.equal(app.player.count,count);assert.equal(cover.hp,1);assert.ok(boss.vulnerableTimer>0);
  system.begin(boss);system.update(1.4);assert.equal(cover.hp,0);assert.equal(disposed,1);assert.equal(system.covers.length,1);
});

test('lava safety lanes move between phases, gravity resists movement only inside its field, and drain requires an actual hit',()=>{
  let boss=bossArena('lava_foundry'),system=app.bosses;system.attackIndex=1;system.begin(boss);
  const phase=system.phase,laneW=app.currentChapter.roadWidth/app.currentChapter.lanes;
  const safe=Array.from({length:app.currentChapter.lanes},(_,i)=>-app.currentChapter.roadWidth/2+(i+.5)*laneW).find(x=>phase.zones.every(z=>Math.abs(x-z.x)>z.width/2+.2));
  assert.notEqual(safe,undefined);app.player.x=safe;const count=app.player.count;system.update(1.4);system.update(.1);assert.equal(app.player.count,count);
  app.player.x=phase.zones[0].x;system.update(.1);assert.equal(app.player.count,count-2);
  boss=bossArena('orbital_deck');system=app.bosses;system.attackIndex=1;system.begin(boss);const zone=system.phase.zones[0];system.update(1.4);
  app.player.x=zone.x+.2;app.player.targetX=zone.x+1;system.update(.1);assert.ok(app.player.targetX<zone.x+1);
  boss=bossArena('toxic_swamp');system=app.bosses;boss.hp=boss.maxHp*.5;system.attackIndex=1;system.begin(boss);app.player.x=system.phase.zones[0].x;
  const hp=boss.hp;app.player.shield=1;system.update(1.4);system.update(.1);assert.equal(boss.hp,hp);
  app.player.invulnTimer=0;system.update(.9);assert.ok(boss.hp>hp);
});
