import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {upgradeLayout,upgradeHit} from '../src/ui/upgrade-layout.js';

const browser=installBrowser(),app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
const canvas=app.ui.dom.upgradeModal;
canvas.focus=()=>{document.activeElement=canvas;};
canvas.getBoundingClientRect=()=>({left:20,top:30,width:canvas.clientWidth*.5,height:canvas.clientHeight*.5});
function offer(width=390,height=844) {
  canvas.clientWidth=width;canvas.clientHeight=height;
  app.startChapter(1);app.expedition.offerBonus('Canvas 验收');
  const p=app.ui.upgradePicker;p.render(.2);return p;
}
function pointer(type,rect,id=7,overrides={}) {
  const box=canvas.getBoundingClientRect();
  canvas.dispatch(type,{pointerId:id,pointerType:'touch',button:0,isPrimary:true,
    clientX:box.left+(rect.x+rect.w/2)/canvas.clientWidth*box.width,
    clientY:box.top+(rect.y+rect.h/2)/canvas.clientHeight*box.height,
    preventDefault(){},...overrides});
}
function tap(rect) {pointer('pointerdown',rect);pointer('pointerup',rect);}

test('all visible reinforcement UI lives in a canvas, with accessible fallback actions',()=>{
  const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.match(html,/<canvas id="upgrade-modal"/);assert.doesNotMatch(html,/class="upgrade-panel"|class="upgrade-card"/);
  const p=offer();assert.equal(p.controls.length,6);assert.ok(p.controls.every(c=>c.ariaLabel));
});

test('portrait, landscape and desktop geometry contains three cards and shared detail, with distinct info targets',()=>{
  for(const [w,h] of [[320,568],[390,844],[768,1024],[1440,900],[844,390],[568,320]]) for(const detail of [0,100]) {
    const safe=w===844?{left:52,right:16,bottom:21}:h===844?{top:59,bottom:34}:{bottom:12};
    const l=upgradeLayout(w,h,3,detail,safe);assert.ok(l.header.y>=(safe.top || 0));
    for(let i=0;i<3;i++) {
      const c=l.cards[i];assert.ok(c.x>=(safe.left || 0) && c.y>=(safe.top || 0) && c.x+c.w<=w-(safe.right || 0) && c.y+c.h<=h-safe.bottom);
      assert.equal(upgradeHit(l,c.x+c.w/2,c.y+c.h-20),i*2);
      assert.equal(upgradeHit(l,c.info.x+22,c.info.y+22),i*2+1);
      assert.ok(c.info.w>=44 && c.info.h>=44);
      if(i) assert.ok(l.cards[i-1].x+l.cards[i-1].w<c.x);
    }
    if(detail) assert.ok(l.detail.y+l.detail.h<=h-safe.bottom);
    assert.equal(upgradeHit(l,0,0),-1);
  }
});

test('scaled canvas and high DPR map physical pointer hits to the same painted card, without duplicate rewards',()=>{
  globalThis.devicePixelRatio=3;
  const p=offer(),id=p.ids[2];assert.equal(p.dpr,2);assert.equal(canvas.width,780);
  const c=p.layout.cards[2],body={x:c.x,y:c.y+c.h-30,w:c.w,h:20};
  tap(body);assert.equal(app.fsm.currentStateId,'PLAYING');assert.deepEqual(app.expedition.bonusSelected,[id]);
  tap(body);assert.equal(app.expedition.bonusSelected.length,1);
  globalThis.devicePixelRatio=1;
});

test('info hit regions only disclose rules; dragging between cards, cancellation, and secondary fingers never select',()=>{
  const p=offer();document.activeElement=null;tap(p.layout.cards[0].info);
  assert.equal(document.activeElement,canvas,'touch/click retains keyboard focus inside the game iframe');
  assert.equal(p.detailIndex,0);assert.equal(app.fsm.currentStateId,'CHOOSING');
  p.render(.2);const a=p.layout.cards[0],b=p.layout.cards[1];
  const body=c=>({x:c.x,y:c.y+c.h-25,w:c.w,h:15});
  pointer('pointerdown',body(a));pointer('pointermove',body(b));pointer('pointerup',body(b));
  assert.equal(app.expedition.bonusSelected.length,0);
  pointer('pointerdown',body(a));pointer('pointercancel',body(a));pointer('pointerup',body(a));
  assert.equal(app.fsm.currentStateId,'CHOOSING');
  pointer('pointerdown',body(a));pointer('pointerdown',body(b),8,{isPrimary:false});pointer('pointerup',body(b),8);
  assert.equal(app.fsm.currentStateId,'CHOOSING');pointer('pointercancel',body(a));
  pointer('pointerdown',body(a));p.resize();pointer('pointerup',body(a));assert.equal(app.fsm.currentStateId,'CHOOSING');
});

test('keyboard arrows, disclosure and Enter use the same real reward path and paused simulation stays frozen',()=>{
  const p=offer(),time=app.runTime,z=app.player.z;
  const key=(code,extra={})=>browser.target.dispatch('keydown',{code,preventDefault(){},...extra});
  key('Enter');assert.equal(app.fsm.currentStateId,'CHOOSING','no accidental default selection');
  key('ArrowRight');key('ArrowRight');assert.equal(p.focused,2);
  key('KeyI');assert.equal(p.detailIndex,1);key('Escape');assert.equal(p.detailIndex,-1);
  for(let i=0;i<30;i++) {app.fsm.update(.05);p.render(.05);}
  assert.equal(app.runTime,time);assert.equal(app.player.z,z);
  const id=p.ids[1];key('ArrowLeft');key('ArrowRight');key('Enter');
  assert.equal(app.fsm.currentStateId,'PLAYING');assert.deepEqual(app.expedition.bonusSelected,[id]);
});

test('settled canvas stops repainting; restart removes offer listeners and pending touches',()=>{
  const p=offer(),original=p.ctx;let paints=0;
  p.ctx=new Proxy(original,{get(t,key){return key==='clearRect'?()=>paints++:Reflect.get(t,key);}});
  try {
    p.dirty=true;p.render(1.2);const count=paints;
    for(let i=0;i<30;i++) p.render(.05);assert.equal(paints,count);
    pointer('pointerdown',p.layout.cards[0]);app.startChapter(2);
    assert.equal(p.active,false);assert.equal(p.pressed,null);assert.equal(p.events.cleanups.length,0);
    assert.equal(canvas.classList.contains('hidden'),true);
  } finally {p.ctx=original;}
});
