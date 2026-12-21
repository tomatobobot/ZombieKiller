import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CHAPTERS} from '../src/data/campaign.js';
import {BOSS_THEMES,BOSS_WEAPONS} from '../src/data/bosses.js';
import {bossPatternZones,bossLaneZone} from '../src/systems/boss-pattern-zones.js';

const targeted=new Set(['rockfall','meteor','crystalVolley','sporeburst','roots','eruption','sandquake','poison','drain','laser','gravity','powerline']);
const covered=(zones,x)=>zones.some(z=>Math.abs(x-z.x)<z.width/2+.2);

test('all chapter layouts aim at lane seams and retain a usable escape area for every non-cover pattern',()=>{
  for(const ch of CHAPTERS) {
    assert.ok(BOSS_THEMES[ch.biome] && BOSS_WEAPONS[ch.biome]);
    const limit=ch.roadWidth/2-1.6,laneW=ch.roadWidth/ch.lanes;
    const positions=[0,-limit,limit,...Array.from({length:ch.lanes-1},(_,i)=>-ch.roadWidth/2+(i+1)*laneW)];
    for(const x of positions) for(const [i,kind] of (BOSS_THEMES[ch.biome].patterns || []).entries()) {
      const zones=bossPatternZones(ch,kind,i+1,x,0,12);
      if(targeted.has(kind)) assert.equal(covered(zones,x),true,`chapter ${ch.id} ${kind} seam ${x}`);
      if(kind==='sandblast') continue; // Its intentionally full-width attack uses breakable cover.
      const safe=Array.from({length:201},(_,j)=>-limit+2*limit*j/200).filter(sx=>!covered(zones,sx));
      assert.ok(safe.length>=6,`chapter ${ch.id} ${kind} at ${x} must leave more than a hairline gap`);
    }
    for(let lane=0;lane<ch.lanes;lane++) {
      const z=bossLaneZone(ch,lane,0,24),seam=-ch.roadWidth/2+lane*laneW;
      assert.equal(covered([z],seam),true);assert.equal(covered([z],seam+laneW),true);
    }
  }
});

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function arena(chapter,difficulty='normal') {
  app.selectedDifficulty=difficulty;app.startChapter(chapter.id);
  for(const enemy of app.enemies) if(enemy!==app.boss) enemy.dispose();app.enemies=[app.boss];
  for(const key of ['gates','doors','props','survivors']) {for(const entity of app[key]) entity.dispose();app[key]=[];}
  app.expedition.clear();app.expedition.route.restTimer=1000;
  app.player.z=app.boss.z-12;app.player.addUnits(60-app.player.count);app.player.fireTimer=100;
  app.player.shield=0;app.player.invulnTimer=0;return app.boss;
}

test('every theme moves, uses a weapon and both skills, changes body frames and causes real damage on all three difficulties',()=>{
  for(const biome of Object.keys(BOSS_THEMES)) for(const difficulty of ['normal','hard','nightmare']) {
    const boss=arena(CHAPTERS.find(ch=>ch.biome===biome),difficulty);
    const kinds=new Set(),frames=new Set();let minX=0,maxX=0;
    for(let i=0;i<60*30;i++) {
      app.fsm.update(1/60);if(i%2===0) app.renderScene();
      // An undefended squad may now be wiped out during this 30-second drill.
      if(app.fsm.currentStateId==='DEFEAT') {
        assert.equal(app.player.count,0);
        assert.ok(i>=60*15,`${biome}/${difficulty}: no wipe before 15 seconds`);
        break;
      }
      assert.equal(app.fsm.currentStateId,'PLAYING',`${biome}/${difficulty}`);
      if(app.bosses.phase) kinds.add(app.bosses.phase.kind);
      frames.add(boss.lastFrameIdx);minX=Math.min(minX,boss.x);maxX=Math.max(maxX,boss.x);
    }
    assert.ok(kinds.has('weapon') && kinds.size===3,`${biome}/${difficulty}: ${[...kinds]}`);
    assert.ok(frames.size>=12,`${biome}/${difficulty}: body frames`);
    assert.ok(maxX-minX>1,`${biome}/${difficulty}: lateral movement`);
    assert.ok(app.player.count<58,`${biome}/${difficulty}: actual damage`);
  }
});

test('all aimed theme skills hit stationary lane seams, keep their warnings fixed and allow a real lateral escape',()=>{
  for(const biome of Object.keys(BOSS_THEMES)) {
    const chapter=CHAPTERS.find(ch=>ch.biome===biome);
    for(const [attack,kind] of (BOSS_THEMES[biome].patterns || []).entries()) {
      if(!targeted.has(kind)) continue;
      const boss=arena(chapter);const x=-chapter.roadWidth/2+chapter.roadWidth/chapter.lanes;
      app.player.x=app.player.targetX=x;app.bosses.attackIndex=attack;app.bosses.begin(boss);
      const zones=app.bosses.phase.zones.map(z=>({...z}));
      app.bosses.update(1.4);app.bosses.update(.05);
      assert.ok(app.player.count<60,`${biome}/${kind}: seam hit must deal damage`);
      arena(chapter);app.player.x=app.player.targetX=x;app.bosses.attackIndex=attack;app.bosses.begin(app.boss);
      const limit=chapter.roadWidth/2-1.6;
      const escape=Array.from({length:201},(_,j)=>-limit+2*limit*j/200).find(sx=>!covered(zones,sx));
      assert.notEqual(escape,undefined);app.player.x=app.player.targetX=escape;
      assert.deepEqual(app.bosses.phase.zones,zones);app.bosses.update(1.4);app.bosses.update(.05);
      assert.equal(app.player.count,60,`${biome}/${kind}: lateral escape`);
    }
  }
});

test('cyber pulses alternate real lane sets over successive rounds',()=>{
  const ch=CHAPTERS.find(c=>c.biome==='neon_cyber'),boss=arena(ch),sets=[];
  for(const attackIndex of [1,3,5,7]) {
    app.bosses.attackIndex=attackIndex;app.bosses.begin(boss);
    sets.push(app.bosses.phase.zones.map(z=>z.x));
  }
  assert.notDeepEqual(sets[0],sets[1]);assert.deepEqual(sets[0],sets[2]);assert.deepEqual(sets[1],sets[3]);
});

test('a moving squad sees the sweep and its impact at the locked point ahead of its initial position',()=>{
  for(const biome of ['harbor','sunset_canyon','storm_coast']) {
    const boss=arena(CHAPTERS.find(ch=>ch.biome===biome));
    const p=app.player;p.z=boss.z-32;p.forwardSpeed=10;
    app.bosses.attackIndex=biome==='storm_coast'?0:1;
    app.bosses.begin(boss);
    const phase=app.bosses.phase;
    assert.ok(phase.impactZ>p.z+10,biome);
    const original=app.vfx.shockwave;
    const impactPoints=[];
    app.vfx.shockwave=(x,y,z)=>impactPoints.push(z);
    try {
      app.bosses.update(phase.duration);
      assert.deepEqual(impactPoints,phase.zones.map(()=>phase.impactZ),biome);
    } finally {
      app.vfx.shockwave=original;
    }
  }
});
