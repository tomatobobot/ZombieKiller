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
  assert.doesNotMatch(html,/upgrade-modal|upgrade-choices/);
  assert.match(html,/<canvas id="interface-canvas"/);assert.match(html,/id="three-error-banner"/);
  assert.doesNotMatch(html,/<header|id="start-overlay"|id="pause-modal"|id="result-modal"|id="skill-dock"/);
  assert.ok(html.split('\n').length<65);
});

test('desktop, portrait and short landscape keep settings and menu hit areas visible and separate',()=>{
  for(const [w,h,safe] of [[320,568,{}],[390,844,{top:59,bottom:34}],[800,600,{}],[1440,900,{}],[568,320,{}],[844,390,{left:52,right:16,bottom:21}]]) {
    const l=interfaceLayout(w,h,safe);
    const screens=[l.actions,l.dock,[l.lobby.start,l.lobby.mute,l.lobby.replay,...l.lobby.difficulty,...l.lobby.quality],
      [l.campaign.back,...l.campaign.cells],[...l.pause.buttons,...l.pause.quality],l.result.buttons];
    for(const group of screens) for(const [i,r] of group.entries()) {
      assert.ok(r.x>=(safe.left || 0) && r.y>=(safe.top || 0) && r.x+r.w<=w-(safe.right || 0) && r.y+r.h<=h-(safe.bottom || 0),`${w}x${h} ${JSON.stringify(r)}`);
      assert.ok(r.w>=44 && r.h>=44);
      for(const other of group.slice(i+1)) assert.equal(overlaps(r,other),false);
    }
    if(l.stats) {
      assert.ok(l.stats.h<=66 && l.objective.y-l.top<=74);
      for(const action of l.actions) {
        assert.equal(overlaps(l.stats,action),false);
        assert.equal(overlaps(l.objective,action),false);
      }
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

test('drag reverses at the rail immediately, and pause releases capture and queued steering',()=>{
  app.startChapter(1);size();
  const shell=app.ui.dom.shell,blank={x:90,y:350,w:1,h:1},player=app.player;
  let captured;
  shell.setPointerCapture=id=>{captured=id;};
  shell.hasPointerCapture=id=>captured===id;
  shell.releasePointerCapture=()=>{captured=undefined;};
  const move=x=>browser.target.dispatch('pointermove',{pointerId:7,clientX:x});
  try {
    pointer('pointerdown',blank,7,{button:2,pointerType:'mouse'});assert.equal(app.pointerActive,false);
    pointer('pointerdown',blank,7);assert.equal(captured,7);
    move(1000);const edge=-player.steeringLimit(app.currentChapter.roadWidth/2);
    assert.equal(player.targetX,edge);
    move(992);assert.ok(player.targetX>edge,'a small reversal works before the next simulation step');
    app.fsm.update(1/60);
    tap('btnPause');assert.equal(captured,undefined);assert.equal(player.targetX,player.x);
    tap('btnResume');move(550);assert.equal(player.targetX,player.x);
    pointer('pointerdown',blank,7);move(0);
    shell.dispatch('lostpointercapture',{target:canvas,pointerId:7});assert.equal(app.pointerActive,true);
    captured=undefined;shell.dispatch('lostpointercapture',{target:shell,pointerId:7});
    assert.equal(app.pointerActive,false);assert.equal(player.targetX,player.x);
  } finally {
    delete shell.setPointerCapture;delete shell.hasPointerCapture;delete shell.releasePointerCapture;
  }
});

test('continuous steering and HUD hover reuse the viewport dimensions',()=>{
  app.startChapter(1);size(1024,768);
  const shell=app.ui.dom.shell,readBounds=canvas.getBoundingClientRect;
  const width=Object.getOwnPropertyDescriptor(shell,'clientWidth');
  let reads=0;
  canvas.getBoundingClientRect=()=>{reads++;return readBounds();};
  Object.defineProperty(shell,'clientWidth',{configurable:true,get(){reads++;return width.value;}});
  try {
    const blank={x:90,y:350,w:1,h:1};
    const down=pointer('pointerdown',blank,7);
    reads=0;
    const start=app.player.targetX;
    for(let i=1;i<=30;i++) {
      const move={...down,clientX:down.clientX+i};
      canvas.dispatch('pointermove',move);browser.target.dispatch('pointermove',move);
    }
    const expected=start-30*app.currentChapter.roadWidth/(view.width*.56);
    assert.ok(Math.abs(app.player.targetX-expected)<1e-9);
    assert.equal(reads,0);
    browser.target.dispatch('pointerup',down);

    size(390,844);
    const hover=eventAt(hit('btnPause'),7,{pointerType:'mouse'});
    reads=0;
    for(let i=0;i<30;i++) canvas.dispatch('pointermove',hover);
    assert.equal(view.hovered,'btnPause');
    assert.equal(reads,1,'the resized canvas refreshes its bounds on the first hover');
  } finally {
    browser.target.dispatch('pointerup',{pointerId:7});
    canvas.getBoundingClientRect=readBounds;
    Object.defineProperty(shell,'clientWidth',width);
  }
});

test('the same touch keeps steering across a mission reward without a new pointerdown',()=>{
  app.startChapter(2);size();
  const m=app.expedition,stage=m.stages[0];
  m.begin(stage);
  const down=pointer('pointerdown',{x:90,y:350,w:1,h:1},7);
  const move=dx=>browser.target.dispatch('pointermove',{pointerId:7,clientX:down.clientX+dx});
  move(12);
  const target=app.player.targetX,focus=document.activeElement;
  m.complete();
  assert.equal(app.ui.screen,'playing');assert.equal(document.activeElement,focus);
  assert.equal(app.movePointerId,7);assert.equal(app.player.targetX,target);
  move(24);assert.ok(app.player.targetX<target);
  browser.target.dispatch('pointerup',{pointerId:7});assert.equal(app.pointerActive,false);
});

test('keyboard aliases stay independent and a held direction carries through an upgrade',()=>{
  app.startChapter(1);size();
  key('ArrowLeft');key('KeyA');
  browser.target.dispatch('keyup',{code:'ArrowLeft'});assert.equal(app.keys.left,true);
  key('KeyD',{metaKey:true});assert.equal(app.keys.right,false);
  app.fsm.update(1/60);
  assert.ok(app.player.targetX>app.player.x);
  const target=app.player.targetX;
  assert.equal(app.expedition.grantUpgrade(),true);
  assert.equal(app.keys.left,true);assert.equal(app.player.targetX,target);
  key('KeyA',{repeat:true});assert.equal(app.keys.left,true);
  browser.target.dispatch('keyup',{code:'KeyA'});assert.equal(app.keys.left,false);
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

test('the Canvas replay map opens cleared sectors and chapters without changing the campaign destination',()=>{
  const original=app.saveData;
  app.saveData={...original,currentLevel:112,cleared:[2,111],bestRatings:{'111:normal':94}};
  app.selectedDifficulty='normal';app.fsm.changeState('LOBBY');size();
  try {
    tap('btnCampaign');assert.equal(app.ui.screen,'campaign');
    assert.equal(hit('campaign-cell-9').disabled,true);
    tap('campaign-cell-9');assert.equal(app.ui.campaign.sector,null);
    tap('campaign-cell-1');assert.equal(app.ui.campaign.sector,100);
    tap('campaign-cell-1');assert.equal(app.ui.campaign.group,110);
    assert.equal(hit('campaign-cell-0').label,'111 · S');
    tap('campaign-cell-1');assert.equal(app.fsm.currentStateId,'LOBBY','a locked chapter cannot launch');
    key('Escape');assert.equal(app.ui.campaign.group,null);
    tap('campaign-cell-1');tap('campaign-cell-0');
    assert.equal(app.currentChapter.id,111);assert.equal(app.fsm.currentStateId,'PLAYING');
    assert.equal(app.saveData.currentLevel,112);
  } finally {app.saveData=original;app.fsm.changeState('LOBBY');}
});

test('defeat records cumulative actual squad losses by source and the number of perfect dodges',()=>{
  app.startChapter(2);size();const p=app.player;
  p.addUnits(10);p.shield=0;
  app.interactions.damagePlayer(2,'腐蚀毒液');p.invulnTimer=0;
  app.interactions.damagePlayer(1,'撞击');p.invulnTimer=0;
  app.interactions.damagePlayer(2,'腐蚀毒液');
  p.invulnTimer=0;assert.equal(app.dodge.trigger(),true);
  assert.equal(app.interactions.damagePlayer(10,'首领攻击'),'dodge');
  app.fsm.changeState('DEFEAT');view.render();
  assert.deepEqual(app.ui.resultView.rating.mainLoss,{source:'腐蚀毒液',units:4});
  assert.equal(app.ui.resultView.rating.perfectDodges,1);
  assert.match(app.ui.dom.resultBox.ariaLabel,/主要减员 腐蚀毒液 4 人/);
});

test('canvas updates HUD/notifications from gameplay and leaves frozen previews free of pause overlays',()=>{
  app.startChapter(1);size();const ctx=view.ctx,texts=[];
  view.ctx=new Proxy(ctx,{get(t,k){return k==='fillText'?value=>texts.push(String(value)):Reflect.get(t,k);}});
  try {
    app.runGold=321;app.ui.showRadio(app.survivors[0],true);view.render();assert.ok(texts.some(t=>t.includes('321')));assert.ok(texts.some(t=>t.includes('医疗兵')));
    const count=texts.length;view.render();assert.equal(texts.length,count,'unchanged UI does not repaint');
    app.fsm.changeState('PAUSED');app.ui.setPreviewHidden('pause');view.render();assert.equal(view.hits.length,0);
    app.ui.setPreviewHidden('pause',false);view.render();assert.ok(view.hits.some(h=>h.id==='btnResume'));
    assert.ok(texts.includes('游戏暂停'));
  } finally {view.ctx=ctx;}
});

test('supply forks and cargo use graphics in the objective panel while retaining accessible instructions',()=>{
  app.startChapter(1);
  const {expedition,player,ui}=app,branches=expedition.branches;
  const choice=branches.choices[0];player.z=choice.z-18;
  const ctx=view.ctx,texts=[];
  view.ctx=new Proxy(ctx,{get(t,k){return k==='fillText'?(value,x,y)=>texts.push({value,x,y}):Reflect.get(t,k);}});
  function verify(expected) {
    expedition.syncHud();
    assert.equal(ui.expeditionView.routeVisual,expected);
    for(const [w,h] of [[390,844],[1280,720]]) {
      texts.length=0;size(w,h);
      const r=view.layout.objective;
      assert.equal(texts.some(({x,y})=>x>=r.x && x<=r.x+r.w && y>=r.y && y<r.y+90),false);
    }
  }
  try {
    verify('fork');
    assert.match(ui.dom.expeditionHud.ariaLabel,/向左补给/);
    assert.equal(choice.marker.children.filter(mesh=>mesh.material.map).length,2);
    player.z=choice.z;player.x=2;branches.update();
    verify('reward');
    const events=expedition.events,event=events.events.find(entry=>entry.kind==='supply');
    player.z=event.z;assert.equal(events.begin(event),true);
    verify('cargo');
    assert.match(ui.dom.expeditionHud.ariaLabel,/货箱射击/);
    const reticle=events.view.reticle;
    assert.equal(reticle.material.map.userData.levelOwned,true);
    assert.ok(reticle.position.y>events.view.cargo.getWorldPosition(reticle.position.clone()).y);
  } finally {view.ctx=ctx;}
});

test('combat steps avoid HUD DOM access and canvas redraws publish only changed accessibility values',()=>{
  app.startChapter(1);size();
  for(const key of ['enemies','gates','doors','props','survivors']) {
    for(const entity of app[key]) entity.dispose();
    app[key]=[];
  }
  app.boss=null;app.expedition.stages=[];app.expedition.branches.choices=[];
  app.expedition.route.restTimer=100;
  const events=app.expedition.events,event=events.events.find(item=>item.kind==='supply');
  assert.equal(events.begin(event),true);
  view.render();
  const access=[],restore=[];
  for(const node of Object.values(app.ui.dom)) {
    for(const key of ['textContent','ariaLabel','disabled','title']) {
      const original=Object.getOwnPropertyDescriptor(node,key);
      let value=node[key];
      Object.defineProperty(node,key,{configurable:true,get(){access.push(`read ${key}`);return value;},
        set(next){access.push(`write ${key}`);value=next;}});
      restore.push(()=>{delete node[key];if(original) Object.defineProperty(node,key,{...original,value});});
    }
    const toggle=node.classList.toggle,contains=node.classList.contains;
    node.classList.toggle=(...args)=>{access.push('toggle class');return toggle(...args);};
    node.classList.contains=(...args)=>{access.push('read class');return contains(...args);};
    restore.push(()=>{node.classList.toggle=toggle;node.classList.contains=contains;});
  }
  try {
    app.player.addUnits(2);app.runGold+=11;app.skillEnergy=100;
    assert.equal(app.dodge.trigger(1),true);
    app.ui.showToast('武器解锁','获得 极寒冰枪','冰冻敌人');
    for(let i=0;i<60;i++) app.fsm.update(1/60);
    assert.deepEqual(access,[]);

    view.render();
    assert.ok(access.includes('write ariaLabel'));
    assert.ok(access.every(change=>!change.startsWith('read')),access.join(', '));
    assert.match(app.ui.dom.topHud.ariaLabel,/金币 11/);
    assert.match(app.ui.dom.expeditionHud.ariaLabel,/剩余 7 秒/);
    access.length=0;view.dirty=true;view.render();
    assert.deepEqual(access,[],'a forced repaint of the same state performs no DOM access');
  } finally {restore.forEach(reset=>reset());}
});
