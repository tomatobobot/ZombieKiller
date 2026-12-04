import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FakeTarget, installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { UPGRADES } from '../src/data/expeditions.js';
import { SKILL_VISUALS } from '../src/data/skill-visuals.js';
import { ASSET_MANIFEST } from '../src/assets/manifest.js';
import { floaterLabel } from '../src/ui/combat-feedback.js';

const browser=installBrowser();
function track(node) {
  if(node.children) return node;
  node.children=[];node.appendChild=child=>node.children.push(child);
  Object.defineProperty(node,'innerHTML',{set(){node.children=[];}});
  node.focus=()=>{document.activeElement=node;};return node;
}
const getNode=document.getElementById.bind(document);
document.getElementById=id=>track(getNode(id));
document.createElement=()=>track(new FakeTarget());
const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());

test('all 21 upgrades display their own atlas image, concise effect and visible evolution cost',()=>{
  const png=fs.readFileSync(new URL(ASSET_MANIFEST.skill_icons_v1.url));
  assert.equal(png.readUInt32BE(16)/6,256);assert.equal(png.readUInt32BE(20)/4,256);
  assert.equal(new Set(Object.keys(UPGRADES).map(id=>SKILL_VISUALS[id].cell)).size,21);
  app.startChapter(1);
  for(const id of Object.keys(UPGRADES)) {
    app.ui.showUpgrades([id],'图片验收');
    assert.equal(document.activeElement,app.ui.dom.upgradeModal,'opening the tray does not favor one card');
    const option=app.ui.dom.upgradeChoices.children[0],button=option.children[0],info=option.children[1];
    assert.equal(button.children[1].dataset.skillArt,id);
    assert.ok(button.children[1].style.backgroundImage.includes(ASSET_MANIFEST.skill_icons_v1.url));
    assert.equal(button.children[2].children[1].textContent,SKILL_VISUALS[id].summary);
    assert.ok(button.ariaLabel.includes(UPGRADES[id].description),'screen readers retain the full rules');
    assert.ok(SKILL_VISUALS[id].summary.length<=14,'default cards show one short effect');
    const detail=document.getElementById('upgrade-detail');
    assert.equal(detail.classList.contains('hidden'),true);
    assert.equal(info.ariaExpanded,'false');
    info.dispatch('click',{});
    assert.equal(info.ariaExpanded,'true');assert.equal(detail.classList.contains('hidden'),false);
    assert.equal(document.getElementById('upgrade-detail-description').textContent,UPGRADES[id].description);
    assert.equal(button.children[2].children.length,SKILL_VISUALS[id].cost?3:2);
  }
});

test('details remain separate from selection; mouse and numeric keys grant exactly one real reward, with keyboard access to details',()=>{
  app.startChapter(1);app.expedition.offerBonus('精英路线胜利');
  const options=app.ui.dom.upgradeChoices.children,button=options[0].children[0],toggle=options[0].children[1];
  const selected=app.expedition.pendingChoices[0];
  toggle.dispatch('click',{});assert.equal(app.fsm.currentStateId,'CHOOSING');assert.equal(app.expedition.bonusSelected.length,0);
  button.focus();app.ui.dom.upgradeModal.dispatch('keydown',{key:'Tab',preventDefault(){}});
  assert.equal(document.activeElement,toggle);
  app.ui.dom.upgradeModal.dispatch('keydown',{key:'Tab',shiftKey:true,preventDefault(){}});assert.equal(document.activeElement,button);
  button.dispatch('click',{});assert.equal(app.fsm.currentStateId,'PLAYING');assert.deepEqual(app.expedition.bonusSelected,[selected]);
  button.dispatch('click',{});assert.equal(app.expedition.bonusSelected.length,1);
  app.startChapter(1);app.expedition.offerBonus('精英路线胜利');
  const id=app.expedition.pendingChoices[1];
  browser.target.dispatch('keydown',{code:'Digit2',repeat:false,preventDefault(){}});
  assert.equal(app.fsm.currentStateId,'PLAYING');assert.deepEqual(app.expedition.bonusSelected,[id]);
});

test('one shared detail panel switches content, closes with Escape and resets on the next offer',()=>{
  app.startChapter(1);app.expedition.offerBonus('精英路线胜利');
  const options=app.ui.dom.upgradeChoices.children,first=options[0].children[1],second=options[1].children[1];
  const detail=document.getElementById('upgrade-detail');
  first.dispatch('click',{});second.dispatch('click',{});
  assert.equal(first.ariaExpanded,'false');assert.equal(second.ariaExpanded,'true');
  assert.equal(document.getElementById('upgrade-detail-name').textContent,UPGRADES[app.expedition.pendingChoices[1]].name);
  app.ui.dom.upgradeModal.dispatch('keydown',{key:'Escape',preventDefault(){}});
  assert.equal(detail.classList.contains('hidden'),true);assert.equal(document.activeElement,second);
  assert.equal(app.fsm.currentStateId,'CHOOSING');assert.equal(app.expedition.bonusSelected.length,0);
  second.dispatch('click',{});second.dispatch('click',{});assert.equal(detail.classList.contains('hidden'),true);
  first.dispatch('click',{});app.ui.showUpgrades(app.expedition.pendingChoices,'下一次');
  assert.equal(detail.classList.contains('hidden'),true);assert.equal(document.getElementById('upgrade-detail-description').textContent,'');
  first.dispatch('click',{});assert.equal(detail.classList.contains('hidden'),true,'old offers release info listeners');
  document.activeElement=null;app.ui.dom.upgradeModal.dispatch('keydown',{key:'Tab',shiftKey:true,preventDefault(){}});
  assert.equal(document.activeElement,app.ui.dom.upgradeChoices.children.at(-1).children[1]);
});

test('choosing disables background HUD controls and restores them on selection',()=>{
  app.startChapter(1);app.expedition.offerBonus('补给');
  const hud=[app.ui.dom.topHud,app.ui.dom.expeditionHud,app.ui.dom.supportRoster];
  assert.ok(hud.every(n=>n.inert));
  app.ui.dom.upgradeChoices.children[0].children[0].dispatch('click',{});
  assert.ok(hud.every(n=>!n.inert));assert.equal(app.fsm.currentStateId,'PLAYING');
});

test('duplicate notices stay quiet, while rescue and pickup feedback share one compact location and timers freeze',()=>{
  app.startChapter(1);app.toastTimer=0;
  for(const badge of ['流派联动','威胁识别','强化已装配','补给路线','精英路线','遭遇 1/3']) app.ui.showToast(badge,'冗余文字','长篇说明');
  assert.equal(app.toastTimer,0);assert.equal(app.ui.dom.weaponToast.classList.contains('hidden'),true);
  app.ui.showRadio(app.survivors[0],false);assert.equal(app.radioTimer,1.1);
  app.ui.showToast('武器解锁','获得 极寒冰枪','附带减速');
  assert.equal(app.radioTimer,0);assert.equal(app.ui.dom.radio.classList.contains('hidden'),true);assert.equal(app.toastTimer,1.25);
  app.ui.showRadio(app.survivors[0],true);assert.equal(app.toastTimer,0);assert.equal(app.ui.dom.weaponToast.classList.contains('hidden'),true);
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
  assert.equal(floaterLabel('护盾格挡!'),'◇');assert.equal(floaterLabel('精准闪避 +12充能'),'↔+12ϟ');
  assert.equal(floaterLabel('腐蚀喷吐 -2人'),'👥 -2');
});
