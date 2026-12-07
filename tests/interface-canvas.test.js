import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {interfaceLayout,interfaceHit} from '../src/ui/interface-layout.js';

const browser=installBrowser(),app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
const view=app.ui.interface,canvas=view.canvas;
canvas.focus=()=>{document.activeElement=canvas;};canvas.closest=()=>null;
canvas.getBoundingClientRect=()=>({left:20,top:30,width:canvas.clientWidth*.5,height:canvas.clientHeight*.5});
function size(w=390,h=844) {canvas.clientWidth=w;canvas.clientHeight=h;view.resize();view.render();}
function hit(id) {view.render();const h=view.hits.find(h=>h.id===id);assert.ok(h,id);return h;}
function eventAt(h,pointerId=8,extra={}) {
  const r=canvas.getBoundingClientRect();return {target:canvas,button:0,pointerId,pointerType:'touch',isPrimary:true,
    clientX:r.left+(h.x+h.w/2)/view.width*r.width,clientY:r.top+(h.y+h.h/2)/view.height*r.height,
    preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;},...extra};
}
function pointer(type,h,id=8,extra={}) {
  const e=eventAt(h,id,extra);canvas.dispatch(type,e);
  if(!e.stopped && type==='pointerdown') app.ui.dom.shell.dispatch(type,e);
  if(!e.stopped && type==='pointerup') browser.target.dispatch(type,e);
  return e;
}
function tap(id) {const h=hit(id);pointer('pointerdown',h);pointer('pointerup',h);}
const key=(code,extra={})=>browser.target.dispatch('keydown',{code,preventDefault(){},...extra});
const overlaps=(a,b)=>a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y;

test('entry HTML contains canvases and a startup fallback rather than game HUD/menu markup',()=>{
  const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.match(html,/<canvas id="interface-canvas"/);assert.match(html,/id="three-error-banner"/);
  assert.doesNotMatch(html,/<header|id="start-overlay"|id="pause-modal"|id="result-modal"|id="skill-dock"/);
  assert.ok(html.split('\n').length<65);
});

test('desktop, portrait and short landscape keep settings and menu hit areas visible and separate',()=>{
  for(const [w,h] of [[320,568],[390,844],[800,600],[1440,900],[568,320],[844,390]]) {
    const l=interfaceLayout(w,h,{top:8,bottom:12,left:4,right:4});
    const screens=[l.actions,l.dock,[l.lobby.start,l.lobby.mute,...l.lobby.difficulty,...l.lobby.quality],
      [...l.pause.buttons,...l.pause.quality],l.result.buttons];
    for(const group of screens) for(const [i,r] of group.entries()) {
      assert.ok(r.x>=0 && r.y>=0 && r.x+r.w<=w && r.y+r.h<=h,`${w}x${h} ${JSON.stringify(r)}`);
      assert.ok(r.w>=44 && r.h>=44);
      for(const other of group.slice(i+1)) assert.equal(overlaps(r,other),false);
    }
    for(const metric of l.result.metrics) for(const button of l.result.buttons) assert.equal(overlaps(metric,button),false);
  }
});

test('painted lobby controls select real difficulty and quality, start, pause, resume and return home',()=>{
  app.fsm.changeState('LOBBY');size();tap('difficulty-hard');assert.equal(app.selectedDifficulty,'hard');assert.equal(app.fsm.currentStateId,'LOBBY');
  tap('quality-low');assert.equal(app.quality.mode,'low');
  tap('btnStartSelected');assert.equal(app.fsm.currentStateId,'PLAYING');assert.equal(app.activeDiff.id,'hard');
  tap('btnPause');assert.equal(app.fsm.currentStateId,'PAUSED');
  const z=app.player.z,t=app.runTime,chapter=app.currentChapter;
  tap('quality-high');app.fsm.update(3);assert.equal(app.currentChapter,chapter);assert.equal(app.player.z,z);assert.equal(app.runTime,t);
  tap('btnResume');assert.equal(app.fsm.currentStateId,'PLAYING');tap('btnHome');assert.equal(app.fsm.currentStateId,'LOBBY');
});

test('painted attack and dodge controls invoke actual combat, respect cooldown/energy and keep DPR-independent hits',()=>{
  globalThis.devicePixelRatio=3;app.startChapter(1);size();assert.equal(view.dpr,2);assert.equal(canvas.width,780);
  app.skillEnergy=0;tap('btnSkill');assert.equal(app.pendingAirstrikes.length,0);
  app.skillEnergy=100;tap('btnSkill');assert.ok(app.skillEnergy<100,'orbital fire consumes energy; immediate kills can recharge part of it');assert.equal(app.pendingAirstrikes.length,4);
  tap('btnDodge');assert.equal(app.dodge.active,true);const cooldown=app.dodge.cooldown;
  tap('btnDodge');assert.equal(app.dodge.cooldown,cooldown);globalThis.devicePixelRatio=1;
});

test('a second finger can dodge while the movement finger retains control, without releasing or hijacking it',()=>{
  app.startChapter(1);size();const blank={x:90,y:350,w:1,h:1};
  pointer('pointerdown',blank,7);assert.equal(app.pointerActive,true);assert.equal(app.movePointerId,7);
  const dodge=hit('btnDodge');pointer('pointerdown',dodge,8,{isPrimary:false});pointer('pointerup',dodge,8,{isPrimary:false});
  assert.equal(app.dodge.active,true);assert.equal(app.pointerActive,true);assert.equal(app.movePointerId,7);
  const x=app.player.targetX;
  browser.target.dispatch('pointermove',{pointerId:8,clientX:900});assert.equal(app.player.targetX,x);
  browser.target.dispatch('pointermove',{pointerId:7,clientX:160});assert.notEqual(app.player.targetX,x);
  browser.target.dispatch('pointerup',{pointerId:7});assert.equal(app.pointerActive,false);
});

test('dragging, resize, cancellation and stale screen gestures do not activate a painted menu button',()=>{
  app.fsm.changeState('LOBBY');size();let h=hit('btnStartSelected');pointer('pointerdown',h);pointer('pointermove',{...h,x:h.x+30});pointer('pointerup',{...h,x:h.x+30});
  assert.equal(app.fsm.currentStateId,'LOBBY');
  pointer('pointerdown',h);pointer('pointercancel',h);pointer('pointerup',h);assert.equal(app.fsm.currentStateId,'LOBBY');
  pointer('pointerdown',h);view.resize();pointer('pointerup',h);assert.equal(app.fsm.currentStateId,'LOBBY');
  pointer('pointerdown',h);app.fsm.changeState('PAUSED');pointer('pointerup',h);assert.equal(app.fsm.currentStateId,'PAUSED');
});

test('keyboard menu focus uses real actions; final result navigation wraps to 1 and defeat retries the same chapter',()=>{
  app.fsm.changeState('LOBBY');size();key('Tab');assert.equal(view.focused,'btnStartSelected');key('Enter');assert.equal(app.fsm.currentStateId,'PLAYING');
  key('KeyP');key('Tab');assert.equal(view.focused,'btnResume');key('Enter');assert.equal(app.fsm.currentStateId,'PLAYING');
  app.startChapter(app.config.TOTAL_CHAPTERS);app.fsm.changeState('VICTORY');tap('btnNextLevel');assert.equal(app.currentChapter.id,1);
  app.fsm.changeState('DEFEAT');tap('btnRetry');assert.equal(app.currentChapter.id,1);assert.equal(app.fsm.currentStateId,'PLAYING');
});

test('canvas updates HUD/notifications from gameplay and leaves frozen previews free of pause overlays',()=>{
  app.startChapter(1);size();const ctx=view.ctx,texts=[];
  view.ctx=new Proxy(ctx,{get(t,k){return k==='fillText'?value=>texts.push(String(value)):Reflect.get(t,k);}});
  try {
    app.runGold=321;app.ui.showRadio(app.survivors[0],true);view.render();assert.ok(texts.some(t=>t.includes('321')));assert.ok(texts.some(t=>t.includes('医疗兵')));
    const count=texts.length;view.render();assert.equal(texts.length,count,'unchanged UI does not repaint');
    app.fsm.changeState('PAUSED');app.ui.dom.pauseModal.classList.add('hidden');view.render();assert.equal(view.hits.length,0);
    app.ui.dom.pauseModal.classList.remove('hidden');view.render();assert.ok(view.hits.some(h=>h.id==='btnResume'));
    assert.ok(texts.includes('游戏暂停'));
  } finally {view.ctx=ctx;}
});
