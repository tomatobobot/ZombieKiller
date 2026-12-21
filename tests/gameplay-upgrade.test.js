import {test,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {normalizeSave} from '../src/platform/save-store.js';
import {balance,upgradeBase,crewBonus} from '../src/data/base.js';
import {ROUTE_BUDGET} from '../src/data/route-packs.js';
import {WEAPONS} from '../src/data/weapons.js';
import {evolve} from '../src/systems/firepower.js';
import {dailyPlan} from '../src/systems/challenge.js';

installBrowser();
const g=new GameApp({autoStartLoop:false,persist:false});
after(()=>g.destroy());
beforeEach(()=>{
  g.saveData=normalizeSave({});g.selectedDifficulty='normal';g.departed=false;
  g.fsm.changeState('LOBBY');
});
const frame=()=>g.fsm.update(1/60);
const view=g.ui.interface;
function tap(id) {
  view.render();
  const hit=view.hits.find(h=>h.id===id);
  assert.ok(hit,id);view.activate(hit);view.render();
}

test('first departure guides the medic first even if steering to the +2 lane during the lights',()=>{
  g.depart();
  assert.equal(g.guideTargets[0],g.survivors[0]);
  for(let i=0;i<180+60;i++) {g.keys.right=i<8;frame();}
  assert.deepEqual(g.rescuedRoles,['medic']);
  assert.equal(g.player.count,5);assert.equal(g.player.shield,2);
  for(let i=0;i<43;i++) frame();
  assert.equal(g.player.count,7);
  g.selectedDifficulty='hard';g.startChapter(1);
  assert.equal(g.tutorial,false);assert.equal(g.guideTargets.length,0);
});

test('combat kills unlock both weapon tiers, chain buffs, a drone and overdrive, with bounded volleys',()=>{
  g.startChapter(2);
  for(let n=1;n<=100;n++) {
    const enemy=g.levels.spawnEnemy('LittleEnemy',0,3);
    g.combat.damageEnemy(enemy,1000);
    g.combat.damageEnemy(enemy,1000);
    assert.equal(g.firepower.chain,n);
    if(n===10) assert.equal(g.firepower.fastUntil,5);
    if(n===25) assert.equal(g.firepower.tier,1);
    if(n===30) assert.equal(g.firepower.powerUntil,6);
    if(n===50) assert.equal(g.player.droneCount,1);
  }
  assert.equal(g.firepower.tier,2);assert.equal(g.player.overdriveTimer,8);
  g.player.addUnits(80);g.player.setWeapon('Gatlin');
  assert.equal(g.firepower.weapon.pellets,6);assert.equal(WEAPONS.Gatlin.pellets,2);
  g.combat.updateShooting(.01);
  const shots=g.bullets.pool.active.filter(b=>b.source==='Gatlin');
  assert.equal(shots.length,16);assert.ok(new Set(shots.map(b=>b.vx)).size>=6);
  g.fsm.changeState('PAUSED');g.fsm.update(3);assert.equal(g.firepower.chain,100);
  g.fsm.changeState('PLAYING');g.runTime=2.1;g.firepower.update(.01);
  assert.equal(g.firepower.chain,0);assert.equal(g.firepower.best,100);
  g.restart();assert.equal(g.firepower.tier,0);assert.equal(g.firepower.best,0);
  for(const weapon of Object.values(WEAPONS)) {
    const max=evolve(weapon,2);
    assert.ok(max.dmg>weapon.dmg && max.pellets<=6);
    assert.notEqual(max.name,weapon.name);
  }
});

test('direct shoulder hits interrupt a windup once, and only exposed core shots deal bonus damage',()=>{
  g.startChallenge('rush');
  const b=g.boss,parts=b.parts;
  b.hp=b.maxHp*.69;
  g.bosses.update(.16);assert.equal(g.bosses.phase.kind,'weapon');
  const x=b.x+parts.gun.dx;
  parts.hit({x,dmg:9999,isDroneBolt:true});assert.equal(parts.gun.remaining,1);
  g.bullets.spawn({x,y:1,z:b.z-4,vz:80,dmg:800,source:'Gatlin'});
  g.combat.updateBullets(.1);
  assert.equal(parts.gun.remaining,0);assert.equal(g.bosses.phase,null);
  assert.equal(g.firepower.leader,'加特林机枪 960');
  b.hp=b.maxHp*.34;g.bosses.update(.01);
  assert.equal(parts.hit({x:b.x,dmg:10}),1.5);
  assert.equal(parts.hit({x:b.x,dmg:10,isTankShell:true}),1);
  g.restart();assert.equal(g.boss.parts.phase,1);
  g.startChapter(11);assert.ok(g.boss.shoulder);assert.equal(g.boss.parts,undefined);
});

test('late horde respects enemy budget, marks the threatened side and releases its warning',()=>{
  g.startChapter(6);
  const stand=g.expedition.lastStand;
  g.player.z=g.currentChapter.length-180;
  stand.update(false);
  const count=g.enemies.filter(e=>e.expedition).length;
  assert.ok(count>=8 && count<=ROUTE_BUDGET.maxAlive);
  g.player.z+=10;stand.update(false);const marker=stand.marker;
  assert.ok(marker.parent);assert.equal(stand.kind,'lava');
  g.player.x=stand.zone.x;g.player.z=stand.center;const before=g.player.count;
  stand.update(false);stand.update(false);assert.equal(g.player.count,before-2);
  g.player.z+=8;stand.update(false);assert.equal(marker.parent,null);
  assert.equal(stand.finished,true);
});

test('the last warning covers the center, locks its side and reflects actual damage once',()=>{
  for(const id of [2,6,7]) for(const action of ['hold','steer','shield','fly','blocked','skip']) {
    g.startChapter(id);
    const stand=g.expedition.lastStand,p=g.player,w=g.currentChapter.roadWidth/2;
    p.addUnits(101-p.count);p.z=g.currentChapter.length-180;
    stand.update(false);
    if(action==='skip') {
      p.z=stand.center;stand.update(false);
      assert.ok(stand.finished && !stand.marker);assert.equal(p.count,101);
      continue;
    }
    p.x=action==='steer'?-1:0;
    p.z+=10;stand.update(false);
    const {x,width}=stand.zone;
    assert.ok(Math.abs(x)<width/2);
    assert.ok(Math.abs(Math.abs(x)+width/2-w)<1e-6);
    assert.match(g.expedition.hazardHint,action==='steer'?/向左避开/:/向右避开/);
    if(action==='steer') p.x=p.steeringLimit(w);
    if(action==='shield') p.addShield(1);
    if(action==='fly') p.y=2;
    p.z=stand.center;stand.update(action==='blocked');stand.update(false);
    assert.equal(p.count,action==='hold'?101-(id===6?16:11):101);
    assert.equal(p.shield,0);assert.equal(g.expedition.hazardHint,'');
    assert.ok(stand.finished && !stand.marker);
  }
});

test('a summoned pair cannot overfill the horde even if only one slot is free',()=>{
  g.startChapter(500);
  const source=g.levels.spawnEnemy('SummonerEnemy',0,18);source.expedition=true;
  const count=()=>g.enemies.filter(e=>e.expedition && !e.dead).length;
  while(count()<ROUTE_BUDGET.maxAlive-1) g.levels.spawnEnemy('LittleEnemy',1,12).expedition=true;
  for(let i=0;i<2;i++) g.enemyAbilities.finish({source,kind:'summon',x:0,z:18});
  assert.equal(count(),ROUTE_BUDGET.maxAlive);assert.equal(source.summons,1);
});

test('base purchases never consume veteran credit and selected experts persist through save validation',()=>{
  g.saveData.totalGold=1600;g.saveData.rescues={scout:10,medic:3,engineer:1};
  tap('btnBase');tap('center-action');
  assert.equal(balance(g.saveData),1300);assert.equal(g.veterans,2);
  tap('center-crew');tap('center-action');tap('center-slot1');tap('center-action');
  tap('center-slot2');tap('center-action');
  assert.deepEqual(g.saveData.crew,['scout','medic']);
  assert.equal(crewBonus('scout',10).rank,3);
  g.saveData=normalizeSave(g.saveData);tap('center-back');tap('btnStartSelected');
  assert.equal(g.player.shield,2);assert.equal(g.player.count,5);assert.equal(g.player.fireRateMult,1.15);
  assert.equal(upgradeBase(g,'barracks'),true);assert.equal(upgradeBase(g,'barracks'),false);
  assert.equal(normalizeSave({totalGold:20,base:{lab:3}}).base,undefined);
  assert.deepEqual(normalizeSave({rescues:{scout:2},crew:['scout','scout','constructor']}).crew,['scout']);
});

test('all command center pages fit phone and wide viewports and launch endless play',()=>{
  tap('btnChallenges');
  for(const [w,h] of [[320,568],[390,844],[568,320],[1280,720]]) {
    view.canvas.clientWidth=w;view.canvas.clientHeight=h;view.resize();
    for(const tab of ['base','crew','modes']) {
      tap('center-'+tab);
      for(const [i,r] of view.hits.entries()) {
        assert.ok(r.w>=44 && r.h>=44 && r.x>=0 && r.y>=0 && r.x+r.w<=w && r.y+r.h<=h);
        for(const b of view.hits.slice(i+1)) assert.ok(r.x+r.w<=b.x || b.x+b.w<=r.x || r.y+r.h<=b.y || b.y+b.h<=r.y);
      }
    }
  }
  tap('center-next');tap('center-action');assert.ok(g.endless);
});

test('twenty defensive waves support intermissions without creating a campaign clear',()=>{
  g.startChallenge('defense');
  for(let n=1;n<=20;n++) {
    assert.equal(g.challenge.wave,n);
    for(const enemy of g.enemies) g.combat.damageEnemy(enemy,1e6);
    frame();
    assert.equal(g.expedition.bonusSelected.length,Math.min(3,Math.floor(n/5)));
    if(n<20) assert.equal(g.fsm.currentStateId,'PLAYING');
    for(let i=0;i<90 && g.challenge.wave===n;i++) frame();
  }
  assert.equal(g.fsm.currentStateId,'VICTORY');assert.equal(g.player.z,0);
  assert.deepEqual(g.saveData.cleared,[]);assert.equal(g.saveData.bestRatings,undefined);
  assert.ok(normalizeSave(g.saveData).records['defense:normal']>=1200);
  tap('btnRetry');assert.equal(g.challenge.wave,1);
});

test('rush plays three bosses, carries automatic upgrades across scenes, settles once and isolates campaign progress',()=>{
  g.startChallenge('rush');
  g.keys.left=true;
  for(const id of [1,3,7]) {
    assert.equal(g.currentChapter.id,id);
    g.bosses.engage(g.boss);
    g.combat.damageEnemy(g.boss,1e7,1,0,0,{source:'Gatlin'});
    for(let i=0;i<27 && g.fsm.currentStateId==='PLAYING';i++) frame();
    if(id===7) break;
    assert.equal(g.keys.left,true);
    assert.equal(g.challenge.picks.length,id===1?1:2);
    for(const pick of g.challenge.picks) assert.ok(g.builds.has(pick));
  }
  assert.equal(g.fsm.currentStateId,'VICTORY');assert.equal(g.kills,3);assert.equal(g.performance.result.killRate,100);
  assert.equal(g.saveData.totalGold,g.runGold);assert.equal(g.saveData.currentLevel,1);
  view.render();assert.equal(g.ui.interface.hits.some(h=>h.id==='btnNextLevel'),false);
  tap('btnResultLobby');assert.equal(g.challenge,null);
});

test('route challenges reset their own rules on retry and do not leak into normal chapters',()=>{
  g.saveData.totalGold=7000;
  for(const id of ['solo','legion','vehicle','daily']) {
    g.startChallenge(id);g.restart();
    if(id==='solo') assert.equal(g.player.count,1);
    if(id==='legion') assert.equal(g.player.count,100);
    if(id==='vehicle') assert.equal(g.player.hasTank,true);
    if(id==='daily') assert.equal(g.player.weaponId,dailyPlan().weapon);
    g.fsm.changeState('DEFEAT');assert.equal(g.lossStreak,0);
  }
  g.startChapter(1);assert.equal(g.player.count,5);assert.equal(g.challenge,null);
});
