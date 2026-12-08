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

test('all 21 upgrades paint their atlas cell, short effect and evolution cost on canvas',()=>{
  const png=fs.readFileSync(new URL(ASSET_MANIFEST.skill_icons_v1.url));
  assert.equal(png.readUInt32BE(16)/6,256);assert.equal(png.readUInt32BE(20)/4,256);
  assert.equal(new Set(Object.keys(UPGRADES).map(id=>SKILL_VISUALS[id].cell)).size,21);
  app.startChapter(1);const picker=app.ui.upgradePicker,original=picker.ctx;
  const images=[],texts=[];
  picker.ctx=new Proxy(original,{get(target,key){
    if(key==='drawImage') return (...args)=>images.push(args);
    if(key==='fillText') return text=>texts.push(text);
    return Reflect.get(target,key);
  }});
  try {for(const id of Object.keys(UPGRADES)) {
    images.length=texts.length=0;app.ui.showUpgrades([id],'图片验收');picker.render(.2);
    assert.equal(document.activeElement,app.ui.dom.upgradeModal);assert.equal(picker.focused,-1);
    const cell=SKILL_VISUALS[id].cell;
    assert.ok(images.some(args=>args[1]===cell%6*256 && args[2]===Math.floor(cell/6)*256));
    assert.ok(texts.includes(UPGRADES[id].name));assert.ok(texts.includes(SKILL_VISUALS[id].summary));
    if(SKILL_VISUALS[id].cost) assert.ok(texts.join('').includes(SKILL_VISUALS[id].cost));
    assert.equal(picker.detailIndex,-1);assert.ok(SKILL_VISUALS[id].summary.length<=14);
    assert.ok(picker.controls[0].ariaLabel.includes(UPGRADES[id].description),'canvas fallback retains complete rules');
  }} finally {picker.ctx=original;}
});

test('canvas info remains separate from rewards, while keyboard and accessible actions grant once',()=>{
  app.startChapter(1);app.expedition.offerBonus('精英路线胜利');const p=app.ui.upgradePicker;
  const selected=app.expedition.pendingChoices[0];p.controls[1].dispatch('click',{});
  assert.equal(app.fsm.currentStateId,'CHOOSING');assert.equal(app.expedition.bonusSelected.length,0);
  assert.equal(p.detailIndex,0);assert.equal(p.controls[1].ariaExpanded,'true');
  const key=code=>browser.target.dispatch('keydown',{code,preventDefault(){}});
  key('Escape');assert.equal(p.detailIndex,-1);
  p.focused=0;key('Tab');assert.equal(p.focused,1);
  browser.target.dispatch('keydown',{code:'Tab',shiftKey:true,preventDefault(){}});assert.equal(p.focused,0);
  const old=p.controls[0];old.dispatch('click',{});
  assert.equal(app.fsm.currentStateId,'PLAYING');assert.deepEqual(app.expedition.bonusSelected,[selected]);
  old.dispatch('click',{});assert.equal(app.expedition.bonusSelected.length,1);
  app.startChapter(1);app.expedition.offerBonus('精英路线胜利');const id=app.expedition.pendingChoices[1];
  key('Digit2');assert.equal(app.fsm.currentStateId,'PLAYING');assert.deepEqual(app.expedition.bonusSelected,[id]);
});

test('shared canvas detail switches, closes, resets and releases old listeners on the next offer',()=>{
  app.startChapter(1);app.expedition.offerBonus('精英路线胜利');const p=app.ui.upgradePicker;
  const first=p.controls[1],second=p.controls[3];first.dispatch('click',{});second.dispatch('click',{});
  assert.equal(first.ariaExpanded,'false');assert.equal(second.ariaExpanded,'true');
  assert.equal(p.detailIndex,1);
  assert.ok(document.getElementById('upgrade-detail').textContent.includes(UPGRADES[app.expedition.pendingChoices[1]].description));
  p.handleKey({code:'Escape',preventDefault(){}});assert.equal(p.detailIndex,-1);assert.equal(app.fsm.currentStateId,'CHOOSING');
  second.dispatch('click',{});second.dispatch('click',{});assert.equal(p.detailIndex,-1);
  first.dispatch('click',{});app.ui.showUpgrades(app.expedition.pendingChoices,'下一次');
  assert.equal(p.detailIndex,-1);assert.equal(document.getElementById('upgrade-detail').textContent,'');
  first.dispatch('click',{});assert.equal(p.detailIndex,-1);
  p.handleKey({code:'Tab',shiftKey:true,preventDefault(){}});assert.equal(p.focused,p.ids.length*2-1);
});

test('choosing disables background controls, then clears the canvas and restores the HUD',()=>{
  app.startChapter(1);app.expedition.offerBonus('补给');const p=app.ui.upgradePicker;
  const hud=[app.ui.dom.topHud,app.ui.dom.expeditionHud,app.ui.dom.supportRoster];
  assert.ok(hud.every(n=>n.inert));assert.equal(p.active,true);
  p.activate(0);assert.ok(hud.every(n=>!n.inert));assert.equal(app.fsm.currentStateId,'PLAYING');
  assert.equal(p.active,false);assert.equal(p.ids.length,0);assert.equal(p.events.cleanups.length,0);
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
  assert.equal(floaterLabel('护盾格挡!'),'护盾 −1');assert.equal(floaterLabel('精准闪避 +12充能'),'↔+12ϟ');
  assert.equal(floaterLabel('腐蚀喷吐 -2人'),'👥 -2');
});
