import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {roles} from '../src/data/survivors.js';
import {attackKind,ENEMY_ATTACKS} from '../src/data/enemy-tactics.js';
import {routePack} from '../src/data/route-packs.js';
import {readRgbaPng} from './helpers/png.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
const expanded=Object.values(CONFIG.ENEMIES).filter(e=>e.generation===3);
function arena() {
  app.selectedDifficulty='normal';app.startChapter(500);
  for(const key of ['enemies','props','doors','gates','survivors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.boss=null;app.bosses.clear();app.expedition.clear();app.enemyAbilities.clear();
  Object.assign(app.player,{x:0,targetX:0,z:0,y:0,shield:0,invulnTimer:0,forwardSpeed:0});
  app.player.addUnits(20-app.player.count);app.skillEnergy=50;
}
function spawn(id,x=0,z=22) {const e=app.levels.spawnEnemy(id,x,z);e.abilityCooldown=100;return e;}
function cast(e) {assert.equal(app.enemyAbilities.cast(e,attackKind(e)),true,e.typeId);return app.enemyAbilities.pending.at(-1);}

test('non-boss archetypes exceed the rescue roster; twelve distinct four-frame cutouts are complete',()=>{
  assert.equal(Object.keys(CONFIG.ENEMIES).length,34);assert.equal(expanded.length,12);
  assert.ok(Object.values(CONFIG.ENEMIES).filter(e=>e.id!=='BOSSEnemy').length>Object.keys(roles).length);
  const images=new Map();
  for(const spec of expanded) {
    if(!images.has(spec.atlas.key)) images.set(spec.atlas.key,readRgbaPng(new URL(`../assets/${spec.atlas.key}.png`,import.meta.url)));
    const png=images.get(spec.atlas.key);assert.ok(png.ratio>.45 && png.corners.every(a=>a===0));
    for(const [x,y,w,h] of spec.atlas.frameRects) {
      const b=png.bounds(x,y,w,h,160);assert.ok(b && b.width>90 && b.height>180);
      assert.ok(b.x>=x+3 && b.x+b.width<=x+w-3 && b.y>=y+3 && b.y+b.height<=y+h-3,spec.id);
    }
    app.startChapter(spec.unlock);assert.ok(app.enemies.some(e=>e.typeId===spec.id));
    app.startChapter(spec.unlock-1);assert.ok(app.enemies.every(e=>e.typeId!==spec.id));
  }
});

test('endgame patrol rotation covers every unlocked reinforcement while preserving wave and live limits',()=>{
  for(const id of [500,801,901]) {
    const chapter=CONFIG.CHAPTERS[id-1],seen=new Set();
    for(const difficulty of Object.values(CONFIG.DIFFICULTIES)) for(let wave=0;wave<75;wave++) {
      const pack=routePack(chapter,wave,difficulty);assert.ok(pack.members.length<=14);
      for(const m of pack.members) if(CONFIG.ENEMIES[m.type].reinforcement) seen.add(m.type);
    }
    const available=Object.values(CONFIG.ENEMIES).filter(e=>e.reinforcement && e.unlock<=id && (!e.through || id<=e.through));
    assert.deepEqual(seen,new Set(available.map(e=>e.id)));
  }
});

test('cleaves, heavy slams and narrow dashes have real damage, fixed warning targets and can be sidestepped',()=>{
  for(const id of ['CleaverEnemy','BastionEnemy','LancerEnemy','ReaperEnemy','VoltRunnerEnemy']) for(const avoid of [false,true]) {
    arena();const e=spawn(id,0,6),c=cast(e),point=[c.x,c.z],spec=ENEMY_ATTACKS[c.kind];
    app.player.x=c.x;app.player.z=c.z;if(avoid)app.player.x+=4;
    if(spec.dash) {app.enemyAbilities.update(c.total+.01);assert.equal(c.phase,'dash');}
    app.enemyAbilities.update(c.total+.01);assert.deepEqual([c.x,c.z],point);
    assert.equal(app.player.count<20,!avoid,`${id}/${avoid}`);assert.equal(app.enemyAbilities.pending.length,0);
  }
});

test('frost, arc and sabotage statuses require actual damage and respect every existing protection',()=>{
  for(const id of ['HailEnemy','ArcSentinelEnemy','SaboteurEnemy']) for(const mode of ['hit','shield','flight','invulnerable','dodge','sidestep']) {
    arena();const e=spawn(id),c=cast(e);app.player.overdriveTimer=8;app.player.chillTimer=0;
    app.player.x=c.x;app.player.z=c.z;
    if(mode==='shield')app.player.shield=1;
    if(mode==='flight')app.player.y=3;
    if(mode==='invulnerable')app.player.invulnTimer=3;
    if(mode==='sidestep')app.player.x+=4;
    if(mode==='dodge'){app.dodge.trigger(1);app.dodge.update(.05);}
    const cooldown=app.dodge.cooldown;app.enemyAbilities.update(c.total+.01);
    assert.equal(app.player.count<20,mode==='hit');
    if(id==='HailEnemy')assert.equal(app.player.chillTimer,mode==='hit'?1.8:0);
    if(id==='ArcSentinelEnemy')assert.equal(app.dodge.cooldown,mode==='hit'?1.2:cooldown);
    if(id==='SaboteurEnemy')assert.equal(app.player.overdriveTimer,mode==='hit'?5:8);
  }
});

test('war drums accelerate at most six living nearby allies; the buff expires and the channel is interruptible',()=>{
  for(const interrupt of [false,true]) {
    arena();const drummer=spawn('WarDrummerEnemy'),ally=spawn('LittleEnemy',1,24),far=spawn('LittleEnemy',0,45);
    const dead=spawn('LittleEnemy',0,24);dead.kill();const c=cast(drummer);
    if(interrupt)drummer.kill();app.enemyAbilities.update(c.total+.01);
    assert.equal(ally.hasteTimer,interrupt?0:4);assert.equal(far.hasteTimer,0);assert.equal(dead.hasteTimer,0);
    if(!interrupt) {
      const baseline=spawn('LittleEnemy',1,24);ally.update(.1,0,0,0,6);baseline.update(.1,0,0,0,6);
      assert.ok(24-ally.z>(24-baseline.z)*1.2);assert.equal(ally.spriteMat.color.getHexString(),'ffe0a6');
      app.fsm.changeState('PAUSED');const timer=ally.hasteTimer;app.fsm.update(2);assert.equal(ally.hasteTimer,timer);
      app.fsm.changeState('PLAYING');ally.update(4.1,0,0,0,6);assert.equal(ally.hasteTimer,0);
    }
  }
  arena();const drummer=spawn('WarDrummerEnemy');for(let i=0;i<10;i++)spawn('LittleEnemy',i*.2,24);
  const c=cast(drummer);app.enemyAbilities.update(c.total+.01);assert.equal(app.enemies.filter(e=>e.hasteTimer>0).length,6);
});

test('purifiers heal and remove real slow/burn only inside their channel range, without reviving dead allies',()=>{
  for(const interrupt of [false,true]) {
    arena();const source=spawn('PurifierEnemy'),ally=spawn('LittleEnemy',1,24),far=spawn('LittleEnemy',0,45),dead=spawn('LittleEnemy',0,24);
    ally.hp=far.hp=20;dead.kill();ally.slowTimer=4;ally.slowFactor=.3;
    app.builds.status(ally).burn=3;const c=cast(source);if(interrupt)source.kill();app.enemyAbilities.update(c.total+.01);
    assert.equal(ally.hp,interrupt?20:20+ally.maxHp*.05);assert.equal(ally.slowTimer,interrupt?4:0);
    assert.equal(app.builds.effects.has(ally),interrupt);assert.equal(far.hp,20);assert.equal(dead.hp,0);
  }
});

test('three new fields share a four-field budget; gravity affects lateral intent only and all fields freeze and dispose',()=>{
  for(const id of ['HailEnemy','VenomEnemy','GravityTrapperEnemy']) {
    arena();const e=spawn(id),c=cast(e);app.player.x=4;app.enemyAbilities.update(c.total+.01);
    const h=app.enemyAbilities.hazards[0];assert.equal(h.kind,e.spec.ability);app.player.x=h.x;app.player.z=h.z;app.player.targetX=3;
    const z=app.player.z;app.enemyAbilities.update(.1);
    if(id==='GravityTrapperEnemy'){assert.ok(app.player.targetX<3);assert.equal(app.player.x,h.x);assert.equal(app.player.z,z);}
    for(const state of ['PAUSED','CHOOSING']){app.fsm.changeState(state);const life=h.life;app.enemyAbilities.update(2);assert.equal(h.life,life);}
    let disposed=0;h.marker.material.addEventListener('dispose',()=>disposed++);app.startChapter(1);assert.equal(disposed,1);
  }
  arena();const e=spawn('VenomEnemy');app.player.x=4;
  for(let i=0;i<7;i++){const c=cast(e);c.x=0;app.enemyAbilities.finish(c);app.enemyAbilities.release(c);app.enemyAbilities.pending.pop();e.attackArt.update(.5);}
  assert.equal(app.enemyAbilities.hazards.length,4);
});
