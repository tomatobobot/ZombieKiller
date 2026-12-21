import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { CONFIG } from '../src/data/config.js';
import { readRgbaPng } from './helpers/png.js';

installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());
function arena(biome) {
  const chapter=CONFIG.CHAPTERS.find(ch=>ch.biome===biome);
  app.startChapter(chapter.id);app.bossEngaged=true;
  app.player.z=app.boss.z-12;app.player.x=app.player.targetX=0;app.player.addUnits(15);app.player.shield=0;
  return app.boss;
}
function tick(seconds) {for(let i=0;i<Math.ceil(seconds/.05);i++) app.bosses.update(.05);}

test('two themed bosses use genuine transparent four-frame generated sprites',()=>{
  for(const [biome,file,name] of [['harbor','boss_harbor_sheet_v1','锈潮舰长'],['arctic_glacier','boss_glacier_sheet_v1','霜脊巨擘']]) {
    const boss=arena(biome),png=readRgbaPng(new URL(`../assets/${file}.png`,import.meta.url));
    assert.ok(png.ratio>.15);assert.ok(png.opaqueRatio>.2);
    assert.equal(boss.displayName,name);assert.equal(boss.frames,4);assert.equal(boss.movementLocked,true);
    assert.equal(boss.sheetTex.image.width,png.width);assert.equal(boss.sheetTex.image.height,png.height);
    assert.equal(boss.spec,CONFIG.ENEMIES.BOSSEnemy);
  }
});

test('harbor cannon locks lanes before firing, permits a safe dodge and exposes a damage window',()=>{
  const boss=arena('harbor'),system=app.bosses;
  system.begin(boss);const phase=system.phase,zone={...phase.zones[0]};
  assert.ok(phase.duration>=1 && phase.duration<1.2);assert.equal(phase.kind,'cannon');
  const count=app.player.count;
  app.player.x=app.currentChapter.roadWidth/2-.4;
  assert.equal(system.contains(zone),false);tick(.7);
  assert.deepEqual(phase.zones[0],zone,'target does not follow the player');
  tick(phase.duration-phase.elapsed+.01);assert.equal(app.player.count,count);assert.equal(system.phase,null);assert.ok(boss.vulnerableTimer>0);
  const hp=boss.hp;app.combat.damageEnemy(boss,10);assert.ok(Math.abs(hp-boss.hp-12)<.001);
  system.begin(boss);assert.equal(system.phase.kind,'chain');
  app.player.x=system.phase.zones[0].x;tick(1.4);assert.equal(app.player.count,count-2);
});

test('glacier charge commits to its telegraphed corridor, returns continuously and cannot track a dodge',()=>{
  const boss=arena('arctic_glacier'),system=app.bosses;
  system.begin(boss);const target={...system.phase.target},count=app.player.count;
  app.player.x=app.currentChapter.roadWidth/2-.4;
  tick(system.phase.duration);assert.deepEqual(system.phase.target,target);assert.equal(system.phase.dashing,true);
  let previous=boss.z,maxStep=0;
  for(let i=0;i<60 && system.phase;i++) {system.update(.05);maxStep=Math.max(maxStep,Math.abs(boss.z-previous));previous=boss.z;}
  assert.ok(maxStep<2,'dash and recovery positions remain continuous');
  assert.equal(system.phase,null);assert.equal(app.player.count,count);assert.ok(boss.z>app.player.z+10);
  system.begin(boss);assert.equal(system.phase.kind,'fissure');
  app.player.x=system.phase.zones[0].x;app.player.shield=1;tick(1.4);assert.ok(system.hazards.length>0);
  system.update(.05);assert.equal(system.chill,0,'shield prevents chill');
  app.player.invulnTimer=0;system.update(.95);assert.ok(system.chill>0);assert.equal(app.player.count,count-1);
  app.player.x=100;tick(3);assert.equal(system.hazards.length,0);
});

test('chapter 11 charge resolves once inside the warning lane and fissure consumes a shield before costing troops',()=>{
  app.startChapter(11);
  const {boss,player,bosses:system}=app;
  for(const enemy of app.enemies) if(enemy!==boss) enemy.dispose();
  app.enemies=[boss];
  for(const key of ['props','doors','gates','survivors']) {
    app[key].forEach(entity=>entity.dispose());
    app[key]=[];
  }
  app.expedition.clear();app.expedition.route.restTimer=1000;
  player.z=boss.z-11.5;
  player.addUnits(15);
  player.fireTimer=1000;
  app.bossEngaged=true;
  system.begin(boss);
  const charge=system.phase;
  assert.equal(charge.kind,'charge');
  const count=player.count;
  while(!charge.dashing) app.fsm.update(1/60);
  // A preceding hit grants brief invulnerability. Contact that is still
  // ongoing once that protection expires must remain capable of hitting.
  player.invulnTimer=.54;
  while(charge.dashing) app.fsm.update(1/60);
  assert.equal(player.count,count-3);
  while(system.phase) app.fsm.update(1/60);
  assert.equal(player.count,count-3,'the retreat cannot hit again');

  player.addShield(1);
  system.begin(boss);
  assert.equal(system.phase.kind,'fissure');
  while(system.phase) app.fsm.update(1/60);
  app.fsm.update(1/60);
  assert.equal(player.shield,0);
  assert.equal(player.count,count-3);
  assert.ok(app.hud.floaters.some(floater=>floater.text==='护盾 −1'));
  for(let i=0;i<60;i++) app.fsm.update(1/60);
  assert.equal(player.count,count-4);
});

test('enraged attacks retain at least one safe lane and all threats pause, interrupt and dispose',()=>{
  for(const biome of ['harbor','arctic_glacier']) {
    const boss=arena(biome),system=app.bosses;
    boss.hp=boss.maxHp*.4;system.attackIndex=1;system.begin(boss);
    const phase=system.phase;
    const safe=Array.from({length:app.currentChapter.lanes},(_,i)=>-app.currentChapter.roadWidth/2+(i+.5)*app.currentChapter.roadWidth/app.currentChapter.lanes)
      .some(x=>phase.zones.every(z=>Math.abs(x-z.x)>z.width/2+.2));
    assert.equal(safe,true);
    for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);system.update(4);assert.equal(phase.elapsed,0);}
    app.fsm.changeState('PLAYING');
    const root=system.root;let disposed=0;phase.markers[0].children[0].geometry.addEventListener('dispose',()=>disposed++);
    boss.kill();system.update(.05);assert.equal(system.root,null);assert.equal(app.scene.children.includes(root),false);assert.equal(disposed,1);
    app.startChapter(8);assert.equal(system.hazards.length,0);assert.equal(system.phase,null);assert.equal(system.chill,0);
  }
});
