import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { UPGRADES } from '../src/data/expeditions.js';
import { SKILL_VISUALS } from '../src/data/skill-visuals.js';
import { ASSET_MANIFEST } from '../src/assets/manifest.js';
import { floaterLabel } from '../src/ui/combat-feedback.js';

installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());

test('all 21 upgrades have distinct atlas cells for the HUD',()=>{
  const png=fs.readFileSync(new URL(ASSET_MANIFEST.skill_icons_v1.url));
  assert.equal(png.readUInt32BE(16)/6,256);assert.equal(png.readUInt32BE(20)/4,256);
  assert.equal(new Set(Object.keys(UPGRADES).map(id=>SKILL_VISUALS[id].cell)).size,21);
});

test('automatic upgrades leave HUD controls live and never open a dialog',()=>{
  app.startChapter(1);
  const ui=app.ui;
  assert.ok(app.expedition.grantUpgrade());
  assert.equal(ui.screen,'playing');assert.ok(!ui.interface.canvas.inert);
  assert.ok(!ui.dom.topHud.inert);assert.equal(app.toastTimer,0);
  app.fsm.changeState('PAUSED');
  assert.equal(app.expedition.grantUpgrade(),false);
  assert.equal(app.expedition.bonusSelected.length,1);
});

test('duplicate notices stay quiet, while rescue and pickup feedback share one compact location and timers freeze',()=>{
  app.startChapter(1);app.toastTimer=0;
  for(const badge of ['流派联动','威胁识别','强化已装配','补给路线','精英路线','遭遇 1/3']) app.ui.showToast(badge,'冗余文字','长篇说明');
  assert.equal(app.toastTimer,0);assert.equal(app.ui.toastNotice,null);
  app.ui.showRadio(app.survivors[0],false);assert.equal(app.radioTimer,1.1);
  app.ui.showToast('武器解锁','获得 极寒冰枪','附带减速');
  assert.equal(app.radioTimer,0);assert.equal(app.ui.radioNotice,null);assert.equal(app.toastTimer,1.25);
  app.ui.showRadio(app.survivors[0],true);assert.equal(app.toastTimer,0);assert.equal(app.ui.toastNotice,null);
  const timer=app.radioTimer;app.fsm.changeState('PAUSED');app.fsm.update(5);assert.equal(app.radioTimer,timer);
});

test('floating feedback merges rapid hits, bounds damage labels and keeps concise damage and shield signals',()=>{
  const h=app.hud;h.clear();
  for(let i=0;i<100;i++) h.spawnFloater(0,2,4,'12');
  assert.equal(h.floaters.length,1);assert.equal(h.floaters[0].text,'1200');
  for(let i=0;i<100;i++) h.spawnFloater(i*2,2,4,'12');
  assert.equal(h.floaters.length,6);
  for(let i=0;i<30;i++) h.spawnFloater(i*2,2,i*3,'护盾 +2层!');
  assert.ok(h.floaters.length<=14);assert.ok(h.floaters.every(f=>f.text.length<=12));
  assert.equal(floaterLabel('医疗兵归队!'),null);assert.equal(floaterLabel('霜电连锁'),null);
  assert.equal(floaterLabel('护盾格挡!'),'护盾 −1');assert.equal(floaterLabel('精准闪避 +12充能'),'↔+12ϟ');
  assert.equal(floaterLabel('腐蚀喷吐 -2人'),'👥 -2');
});
