import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { readRgbaPng } from './helpers/png.js';
import { GameApp } from '../src/app/game-app.js';
import { UPGRADES } from '../src/data/expeditions.js';
import { CONFIG } from '../src/data/config.js';
import { SHOT_STYLES } from '../src/data/skill-effects.js';
import { grantSupport } from '../src/systems/support-rewards.js';
import { Assets } from '../src/assets/asset-store.js';
import { SkillFxArt } from '../src/rendering/skill-fx-art.js';
import { BulletPool } from '../src/entities/bullet-pool.js';
import { THREE } from '../src/engine/three.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function arena() {
  app.startChapter(1);
  for(const key of ['enemies','gates','doors','props']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.boss=null;app.expedition.clear();app.player.x=0;app.player.z=0;
}
function equip(...ids) {for(const id of ids) assert.equal(grantSupport(app,UPGRADES[id].effects),true);}
function volley() {app.player.fireTimer=0;app.bullets.clear();app.combat.updateShooting(.01);return app.bullets.pool.active.find(b=>!b.isDroneBolt);}

test('generated effects are genuinely transparent, with separate projectile, impact and evolved-drone cells',()=>{
  const png=readRgbaPng(new URL('../assets/skill_fx_v1.png',import.meta.url));
  assert.ok(png.ratio>.25 && png.opaqueRatio>.15);
  assert.ok(png.corners.every(alpha=>alpha<5));
  assert.ok(png.width/4>=192 && png.height/4>=192);
  for(let row=0;row<4;row++) for(let col=0;col<4;col++) {
    const left=Math.ceil(col*png.width/4),top=Math.ceil(row*png.height/4);
    const bounds=png.bounds(left,top,Math.floor(png.width/4)-2,Math.floor(png.height/4)-2);
    assert.ok(bounds && bounds.width>20 && bounds.height>60,`empty effect cell ${row*4+col}`);
  }
});

test('real primary volleys and muzzle flashes follow the selected core and evolution while retaining gun mechanics',()=>{
  const cases=[
    [['frostCore'],'frost'],[['frostCore','stormLink'],'frostArc'],
    [['frostCore','stormLink','absoluteZero'],'blizzard'],[['frostCore','stormLink','thunderhead'],'storm'],
    [['pyroCore'],'fire'],[['pyroCore','fuelCatalyst','wildfire'],'wildfire'],
    [['pyroCore','fuelCatalyst','deepEmbers'],'embers'],[['frostCore','pyroCore'],'hybrid']
  ];
  for(const [cards,expected] of cases) {
    arena();equip(...cards);const b=volley(),spec=SHOT_STYLES[expected];
    assert.equal(b.shotStyle,expected);assert.equal(b.element.visible,true);assert.equal(b.core.visible,false);
    assert.equal(b.element.geometry,app.skillFxArt.geometries[spec.cell]);
    assert.equal(b.element.material.map.source,Assets.textures.skill_fx_v1.source);
    assert.equal(b.sheathMat.color.getHexString(),new THREE.Color(spec.color).getHexString());
    assert.equal(app.player.muzzleSprite.material.color.getHexString(),new THREE.Color(spec.color).getHexString());
    const dmg=b.dmg;app.player.setWeapon('Gatlin');const changed=volley();
    assert.equal(changed.shotStyle,expected);assert.notEqual(changed.dmg,dmg);
    assert.ok(app.bullets.pool.active.length>1,'gun pellets and cadence remain meaningful');
  }
});

test('the normal encounter reward path changes the very next live volley to the chosen core',()=>{
  for(const [core,expected] of [['frostCore','frost'],['pyroCore','fire'],['droneCore',null]]) {
    app.startChapter(1);const mission=app.expedition;
    mission.begin(mission.stages[0]);mission.complete();
    assert.equal(app.fsm.currentStateId,'CHOOSING');assert.ok(mission.pendingChoices.includes(core));
    assert.equal(mission.choose(core),true);assert.equal(app.builds.has(core),true);
    const b=volley();assert.equal(b.shotStyle,expected);
    if(core==='droneCore') assert.ok(app.bullets.pool.active.some(b=>b.isDroneBolt && b.shotStyle==='drone'));
    assert.equal(mission.choose(core),false);
  }
});

test('pooled projectiles hit, apply both actual statuses and render the matching impacts; a reused normal shot has no leftover element',()=>{
  arena();equip('frostCore','pyroCore');const e=app.levels.spawnEnemy('PanHuEnemy',0,10);
  const b=app.bullets.spawn({x:0,y:1,z:8,vz:100,dmg:4,...app.builds.projectile(CONFIG.WEAPONS.PuTongiNanAK)});
  app.combat.updateBullets(.025);app.skillFx.update(.01);
  assert.equal(b.shotStyle,'hybrid');assert.ok(e.slowTimer>=2);assert.ok(app.builds.effects.get(e).burn>0);
  const status=app.skillFx.statuses.get(e);assert.equal(status.cold.visible,true);assert.equal(status.fire.visible,true);
  assert.ok(app.skillFx.bursts.active.some(effect=>effect.mesh.geometry===app.skillFxArt.geometries[9]));
  assert.ok(app.skillFx.bursts.active.some(effect=>effect.mesh.geometry===app.skillFxArt.geometries[10]));
  app.startChapter(1);const normal=volley();assert.equal(normal.shotStyle,null);assert.equal(normal.element.visible,false);assert.equal(normal.core.visible,true);
  assert.equal(app.skillFx.statuses.size,0);assert.equal(app.skillFx.bursts.active.length,0);
});

test('support and assault evolutions change actual drones and their separate bolts, without converting the rifle into a drone weapon',()=>{
  for(const [evolution,kind] of [['supplyWing','supply'],['assaultWing','assault']]) {
    arena();equip('droneCore','droneRelay',evolution);const primary=volley();
    assert.equal(primary.shotStyle,null);
    const bolts=app.bullets.pool.active.filter(b=>b.isDroneBolt);assert.equal(bolts.length,2);
    assert.ok(bolts.every(b=>b.shotStyle===kind && b.electric));
    app.player.update(.3,0,6,0);
    for(const drone of app.player.drones) {
      const {droneKind,art}=drone.userData;
      assert.equal(droneKind,kind);
      assert.equal(art.figure.visible,true);
      assert.ok(art.material.isMeshStandardMaterial && art.figure.geometry.boundingBox.max.z>.5);
    }
  }
});

test('effects respect low quality budgets, freeze when choosing/paused and release shared atlas resources once at shutdown',()=>{
  arena();app.quality.setMode('low');
  for(let i=0;i<100;i++) app.skillFx.spawn(10,0,1,5);
  assert.equal(app.skillFx.bursts.active.length,12);
  const effect=app.skillFx.bursts.active[0],life=effect.life;
  for(const state of ['CHOOSING','PAUSED']) {app.fsm.changeState(state);app.skillFx.update(1);assert.equal(effect.life,life);}
  app.fsm.changeState('PLAYING');app.skillFx.update(1);assert.equal(app.skillFx.bursts.active.length,0);
  let textureDisposals=0,geometryDisposals=0;
  app.skillFxArt.texture.addEventListener('dispose',()=>textureDisposals++);
  app.skillFxArt.geometries[0].addEventListener('dispose',()=>geometryDisposals++);
  app.startChapter(1);assert.equal(textureDisposals,0);assert.equal(geometryDisposals,0);
  app.destroy();app.destroy();assert.equal(textureDisposals,1);assert.equal(geometryDisposals,1);
});

test('late atlas loading keeps a visible tinted fallback and switches to the real effect without allocating per-shot textures',()=>{
  const loaded=Assets.loadedKeys.skill_fx_v1,base=Assets.textures.skill_fx_v1;
  delete Assets.loadedKeys.skill_fx_v1;
  const art=new SkillFxArt(),scene=new THREE.Scene(),pool=new BulletPool(scene,art);
  try {
    const b=pool.spawn({x:0,y:1,z:0,shotStyle:'fire'});
    assert.equal(b.core.visible,true);assert.equal(b.element.visible,false);
    for(const callback of [...Assets.listeners.get('skill_fx_v1')]) callback(base);
    pool.updateVisual(b,new THREE.PerspectiveCamera());assert.equal(b.element.visible,true);assert.equal(b.core.visible,false);
    const other=pool.spawn({x:1,y:1,z:0,shotStyle:'frost'});
    assert.equal(other.element.material.map,b.element.material.map);
  } finally {art.dispose();if(loaded) Assets.loadedKeys.skill_fx_v1=loaded;}
  assert.equal(Assets.listeners.has('skill_fx_v1'),false);
});
