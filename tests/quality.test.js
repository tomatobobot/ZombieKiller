import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { QualityController } from '../src/platform/quality-controller.js';
import { QUALITY_KEY, initialQuality } from '../src/data/quality.js';

const browser=installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());

test('automatic defaults account for screen and device memory while manual quality persists separately',()=>{
  assert.equal(initialQuality({width:390}),'high');assert.equal(initialQuality({width:1200}),'high');
  assert.equal(initialQuality({width:1200,memory:2}),'low');
  app.quality.setMode('low');assert.equal(browser.storage.size,0,'preview must never write preferences');
  const game={renderer:app.renderer};
  const quality=new QualityController(game,{storage:localStorage});game.quality=quality;
  quality.setMode('medium');assert.equal(browser.storage.get(QUALITY_KEY),'medium');assert.equal(browser.storage.size,1);
  assert.equal(new QualityController(game,{storage:localStorage}).mode,'medium');
  assert.equal(quality.setMode('ultra'),false);
  const blocked=new QualityController(game,{storage:{getItem(){throw Error('denied');},setItem(){throw Error('denied');}}});
  assert.doesNotThrow(()=>blocked.setMode('high'));
});

test('live quality switches resize reflection/shadows and bound decoration without restarting combat',()=>{
  app.quality.setMode('high');app.startChapter(1);
  const p=app.player,boss=app.boss,river=app.world.river,chapter=app.currentChapter;
  const hp=boss.hp,z=p.z,count=app.enemies.length;
  for(const [mode,size,weather,shadow] of [['low',256,30,false],['medium',512,56,true],['high',1024,56,true]]) {
    app.quality.setMode(mode);
    assert.equal(river.water.getRenderTarget().width,size);assert.equal(app.renderer.shadowMap.enabled,shadow);
    assert.equal(app.scenery.particles.geometry.drawRange.count,weather);
    assert.equal(app.player===p && app.boss===boss && app.currentChapter===chapter,true);
    assert.equal(boss.hp,hp);assert.equal(p.z,z);assert.equal(app.enemies.length,count);assert.equal(app.fsm.currentStateId,'PLAYING');
  }
  app.quality.setMode('low');app.vfx.clear();
  for(let i=0;i<30;i++) app.vfx.burst(0,1,0,'#FFF',40);
  assert.ok(app.vfx.particles.active.length<=90);
  app.bossEngaged=true;app.bosses.begin(boss);
  assert.ok(app.bosses.phase.markers.every(m=>m.visible),'essential boss warnings survive low quality');
  app.startChapter(3);assert.equal(app.world.river.water.getRenderTarget().width,256,'new world inherits chosen quality');
});

test('auto adjusts cadence before reducing fidelity, with cooldown; manual and hidden windows stay put',()=>{
  app.quality.setMode('auto');app.quality.cooldown=0;
  for(let i=0;i<360;i++) app.quality.sample(1/30);
  assert.equal(app.quality.level,'high');assert.equal(app.quality.profile.fps,30);assert.ok(app.quality.stats.fps>29 && app.quality.stats.fps<31);
  assert.ok(app.quality.stats.p95>33 && app.quality.stats.p95<34);
  for(let i=0;i<360;i++) app.quality.sample(1/30);
  assert.equal(app.quality.level,'high','stable 30 fps does not lower visual quality');
  app.quality.setMode('high');
  for(let i=0;i<1500;i++) app.quality.sample(1/20);
  assert.equal(app.quality.level,'high');
  app.quality.setMode('auto');document.hidden=true;
  for(let i=0;i<400;i++) app.quality.sample(1/30);
  assert.equal(app.quality.level,'high');assert.equal(app.quality.frames.length,0);document.hidden=false;
  app.quality.sample(5);assert.equal(app.quality.frames.length,0);
});
