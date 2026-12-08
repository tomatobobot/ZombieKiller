import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {roles,chapterRoles,survivorArt} from '../src/data/survivors.js';
import {normalizeSave} from '../src/platform/save-store.js';
import {readRgbaPng} from './helpers/png.js';
import {synergyLinks,previewSpec} from '../src/ui/skill-preview.js';
import {ENDGAME_SECTORS} from '../src/data/endgame-sectors.js';
import {TOUR_MAPS} from '../src/data/tour-maps.js';
import {FRONTIER_REGIONS} from '../src/data/frontier-regions.js';
import {encounterPlan,expeditionChapter} from '../src/data/expeditions.js';
import {routeEventPlan,ROUTE_EVENTS} from '../src/data/route-events.js';
import {encounterMembers} from '../src/data/enemy-encounters.js';
import {routePack,ROUTE_BUDGET} from '../src/data/route-packs.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function arena() {
  app.startChapter(1);
  for(const key of ['enemies','gates','doors','props','survivors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.boss=null;app.expedition.events.clear();app.player.addUnits(1-app.player.count);
}
function shot(id) {
  app.bullets.clear();app.player.setWeapon(id);app.player.update(.3,0,6,0);
  app.player.fireTimer=0;app.combat.updateShooting(0);
  const active=app.bullets.pool.active,chosen=active[Math.floor(active.length/2)];
  for(let i=active.length-1;i>=0;i--) if(active[i]!==chosen) app.bullets.pool.releaseAt(i);
  chosen.x=0;chosen.z=0;chosen.prevZ=0;chosen.y=1;chosen.vx=0;chosen.vz=100;
  return chosen;
}

test('old chapter 300, 500 and 800 saves continue onward, with only chapter 1000 wrapping to 1',()=>{
  const old={currentLevel:300,cleared:[100,200,300],totalGold:1234,difficulty:'hard',bestRatings:{'300:hard':91}};
  assert.deepEqual(normalizeSave(old),old);
  const formerFinal={...old,currentLevel:500,cleared:[100,200,300,400,500],bestRatings:{'500:hard':97}};
  assert.deepEqual(normalizeSave(formerFinal),formerFinal);
  const former800={...old,currentLevel:800,cleared:[...old.cleared,800],bestRatings:{'800:hard':98}};
  assert.deepEqual(normalizeSave(former800),{...former800,currentLevel:801});
  assert.equal(normalizeSave({...old,currentLevel:800}).currentLevel,800);
  for(const id of [300,400,499,500,501,599,600,699,700,799,800,801,899,900,901,999,1000]) {
    app.startChapter(id);app.saveData.currentLevel=id;app.fsm.changeState('VICTORY');
    assert.equal(app.saveData.currentLevel,Math.min(CONFIG.TOTAL_CHAPTERS,id+1));
    app.ui.dom.btnNextLevel.dispatch('click');
    assert.equal(app.currentChapter.id,id===CONFIG.TOTAL_CHAPTERS?1:id+1);
  }
  const ratings={'500:nightmare':95,'800:normal':99,'801:hard':98,'1000:hard':97};
  assert.deepEqual(normalizeSave({...old,bestRatings:{...ratings,'1001:hard':96}}).bestRatings,ratings);
  assert.equal(normalizeSave({currentLevel:1001}).currentLevel,1000);
  assert.match(CONFIG.CHAPTERS.at(-1).name,/最终决战/);
  assert.ok(!CONFIG.CHAPTERS[499].name.includes('最终决战'));
  assert.match(CONFIG.CHAPTERS[499].name,/战区决战/);
});

test('chapters 501–800 form three complete sectors with bounded travel and continuing combat growth',()=>{
  const extension=CONFIG.CHAPTERS.slice(500,800);
  assert.equal(extension.length,300);
  assert.deepEqual([...new Set(extension.map(ch=>ch.sector))],[6,7,8]);
  const regions=FRONTIER_REGIONS.flatMap(region=>[region.biome,...region.visits]);
  assert.deepEqual(new Set(extension.map(ch=>ch.biome)),new Set([...regions,...TOUR_MAPS.map(map=>map.biome)]));
  for(const ch of extension) {
    assert.ok(ch.length<=910 && ch.moveSpeed<=14.2);
    assert.ok(ch.hpScale>=CONFIG.CHAPTERS[499].hpScale && Number.isFinite(ch.bossHp));
    assert.ok(ch.startingDamage>=CONFIG.CHAPTERS[499].startingDamage);
    assert.ok(ch.startUnits>=CONFIG.CHAPTERS[499].startUnits);
    if(ch.id%100===0) {assert.equal(ch.biome,ch.region);assert.match(ch.name,/决战/);}
    else if(ch.id%10===0) assert.match(ch.name,/首领要塞/);
  }
  const final=extension.at(-1);
  assert.ok(final.hpScale>CONFIG.CHAPTERS[499].hpScale);
  assert.ok(final.bossHp>CONFIG.CHAPTERS[499].bossHp);
});

test('chapters 801–1000 form two sectors with distinct squads and moving objectives within the existing route budgets',()=>{
  for (const sector of ENDGAME_SECTORS) {
    const chapters=CONFIG.CHAPTERS.slice(sector.from-1,sector.to);
    assert.equal(chapters.length,100);
    assert.equal(chapters.filter(ch=>ch.biome===sector.main.biome).length,70);
    assert.deepEqual(new Set(chapters.map(ch=>ch.biome)),new Set([sector.main,...sector.detours,...TOUR_MAPS].map(route=>route.biome)));
    assert.equal(chapters.at(-1).biome,sector.main.biome);
    assert.match(chapters.at(-1).name,/决战/);
    for(const chapter of [chapters[0],chapters.at(-1)]) {
      app.startChapter(chapter.id);
      assert.equal(app.player.weaponId,sector.startingWeapon);
      assert.ok(CONFIG.WEAPONS[sector.startingWeapon].unlock<=chapter.id);
      const penalty=app.gates.find(gate=>gate.z===24 && gate.op==='subUnit');
      assert.equal(penalty.value,Math.ceil(chapter.startUnits/2));
      assert.ok(app.gates.filter(gate=>gate.op==='subUnit').every(gate=>gate.value<=chapter.startUnits+8));
    }
    for (const base of chapters) {
      const ch=expeditionChapter(base);
      assert.ok(ch.travelSeconds<145);
      const members=encounterMembers(ch,0,6,2);
      assert.ok(members.some(e=>e.role==='flank' && sector.flank.includes(e.type)));
      assert.ok(members.some(e=>e.role==='ranged' && sector.ranged.includes(e.type)));
      assert.ok(members.some(e=>e.role==='support' && sector.support.includes(e.type)));
      for(const difficulty of Object.values(CONFIG.DIFFICULTIES)) {
        const pack=routePack(ch,1,difficulty);
        assert.ok(pack.members.length<=14 && pack.members.length<ROUTE_BUDGET.maxAlive);
        assert.ok(pack.members.some(e=>e.entry==='flank' && sector.flank.includes(e.type)));
      }
      for(let seed=0;seed<6;seed++) {
        const stages=encounterPlan(ch,seed);
        const forks=[.28,.6].map(f=>({z:ch.baseLength-20+(ch.length-ch.baseLength)*f}));
        const events=routeEventPlan(ch,stages,forks,seed);
        const matching=events.filter(event=>event.kind===base.frontierEvent);
        assert.equal(matching.length,1);
        const [event]=matching,end=event.z+ch.moveSpeed*ROUTE_EVENTS[event.kind].duration;
        assert.ok(event.z>=ch.baseLength && end<ch.length-75);
        assert.ok([...stages,...forks].every(point=>end<=point.z-ch.moveSpeed*1.5 || event.z>=point.z+ch.moveSpeed*1.5));
      }
    }
  }
});

test('ten new specialists have real transparent art, debut on unlock and grant their equipment only once',()=>{
  const specialists=Object.entries(roles).filter(([,spec])=>spec.atlas==='specialists_sheet_v2');
  assert.equal(specialists.length,10);
  const png=readRgbaPng(new URL('../assets/specialists_sheet_v2.png',import.meta.url));
  assert.ok(png.ratio>.3);assert.ok(png.corners.every(a=>a===0));
  const checks={
    combatSurgeon:()=>{assert.equal(app.player.shield,2);assert.equal(app.skillEnergy,15);},
    shieldGuardian:()=>assert.equal(app.player.shield,5),
    demolitionist:()=>assert.equal(app.player.overdriveTimer,4),
    railResearcher:()=>assert.equal(app.player.damageMult,1.15),
    iceRanger:()=>assert.equal(app.enemies[0].slowTimer,4),
    fireCommando:()=>assert.equal(app.player.weaponId,'EmberMortar'),
    arcTechnician:()=>assert.equal(app.skillEnergy,25),
    droneCommander:()=>{assert.equal(app.player.droneCount,1);assert.equal(app.player.droneDamageMult,1.35);assert.equal(app.player.shield,2);},
    scavenger:()=>{assert.equal(app.player.magnetTimer,20);assert.equal(app.runGold,180);},
    veteranCommander:()=>assert.equal(app.player.damageMult,1.15)
  };
  for(const [id,spec] of specialists) {
    assert.ok(chapterRoles(CONFIG.CHAPTERS[spec.unlock-1]).includes(id));
    assert.ok(!chapterRoles(CONFIG.CHAPTERS[spec.unlock-2]).includes(id));
    const art=survivorArt(id),x=Math.floor(art.column*png.width/5),y=art.row*png.height/2;
    assert.ok(png.bounds(x,y,Math.floor(png.width/5),png.height/2)?.height>400);
    arena();app.levels.spawnEnemy('PanHuEnemy',0,12);
    const npc=app.rescues.spawn(id,0,0);app.rescues.update(.01);
    assert.equal(npc.rescued,true);assert.equal(app.player.count,1+spec.effects.units);checks[id]();
    if(spec.effects.weapon) {assert.equal(app.player.weaponId,spec.effects.weapon);assert.ok(CONFIG.WEAPONS[spec.effects.weapon].unlock<=spec.unlock);}
    const state=()=>[app.player.count,app.player.shield,app.player.damageMult,app.player.droneDamageMult,app.player.weaponId,app.skillEnergy,app.runGold];
    const once=state();app.rescues.rescue(npc);assert.deepEqual(state(),once);
    assert.equal(npc.figure.geometry.parameters.width,1.95*art.aspect);
  }
});

test('new weapon caches unlock progressively, are reachable and award real loadouts through bullet hits',()=>{
  const weapons=Object.values(CONFIG.WEAPONS).filter(w=>w.unlock);
  assert.equal(weapons.length,6);
  for(const weapon of weapons) {
    app.startChapter(weapon.unlock);
    const crate=app.props.find(p=>p.arsenalCache);assert.ok(crate,weapon.id);assert.equal(crate.weaponId,weapon.id);
    const blockers=[...app.gates,...app.doors,...app.props.filter(p=>p!==crate)];
    assert.equal(blockers.some(b=>Math.abs(b.z-crate.z)<7 && Math.abs(b.x-crate.x)<(b.width?b.width/2+.9:(b.radius || .8)+.9)),false);
    // Isolate the pickup: a living monster in front now correctly intercepts
    // the shot, rather than allowing prop-category priority through its body.
    for(const enemy of app.enemies) enemy.dispose();app.enemies=[];app.boss=null;
    app.bullets.spawn({x:crate.x,y:1,z:crate.z-2,vz:100,dmg:crate.hp+10});app.combat.updateBullets(.03);
    assert.equal(crate.dead,true);assert.equal(app.player.weaponId,weapon.id);
    const art=app.player.visualUnits[0].userData.art;assert.match(art.spec.key,/player_loadouts_[cd]_v1/);
    app.startChapter(weapon.unlock-1);assert.ok(app.props.every(p=>p.weaponId!==weapon.id));
  }
});

test('new guns apply actual knockback, armor penetration, cold, burn, chain and area damage',()=>{
  arena();let enemy=app.levels.spawnEnemy('PanHuEnemy',0,2,30);let b=shot('BreachShotgun');
  assert.equal(b.shotStyle,'shrapnel');app.combat.updateBullets(.02);assert.ok(enemy.z>2 && enemy.hp<enemy.maxHp);
  arena();const row=[2,4,6].map(z=>app.levels.spawnEnemy('ShieldEnemy',0,z,30));b=shot('SiegeRailgun');
  const damage=b.dmg;app.combat.updateBullets(.065);
  assert.ok(row.every(e=>(e.maxHp-e.hp)/damage>.7));assert.equal(b.hitSet.size,3);
  arena();enemy=app.levels.spawnEnemy('PanHuEnemy',0,2,30);b=shot('CryoRepeater');
  assert.equal(b.shotStyle,'frost');app.combat.updateBullets(.02);assert.equal(enemy.slowFactor,.4);assert.equal(enemy.slowTimer,2.4);
  assert.deepEqual(synergyLinks(app,'stormLink'),['frostCore']);assert.equal(previewSpec(app,'stormLink').style,'frostArc');
  arena();enemy=app.levels.spawnEnemy('PanHuEnemy',0,2,30);let neighbor=app.levels.spawnEnemy('PanHuEnemy',2.5,2,30);b=shot('EmberMortar');
  app.combat.updateBullets(.02);assert.ok(neighbor.hp<neighbor.maxHp);const hp=enemy.hp;
  app.builds.update(.3);assert.ok(enemy.hp<hp);assert.deepEqual(synergyLinks(app,'fuelCatalyst'),['pyroCore']);
  arena();const chain=Array.from({length:5},(_,i)=>app.levels.spawnEnemy('PanHuEnemy',i*2,2,30));b=shot('StormCarbine');
  assert.equal(b.shotStyle,'storm');app.combat.updateBullets(.02);assert.ok(chain.every(e=>e.hp<e.maxHp));
  arena();enemy=app.levels.spawnEnemy('ShieldEnemy',0,2,30);neighbor=app.levels.spawnEnemy('PanHuEnemy',1.5,2,30);b=shot('ShardCannon');
  assert.equal(b.shotStyle,'shard');assert.ok(b.armorPierce>=.35);app.combat.updateBullets(.02);assert.ok(neighbor.hp<neighbor.maxHp);
  app.bullets.clear();const plain=app.bullets.spawn({x:0,y:1,z:0,dmg:1});
  assert.equal(plain.shotStyle,null);assert.equal(plain.armorPierce,0);assert.equal(plain.knockback,0);assert.equal(plain.fire,false);
});
