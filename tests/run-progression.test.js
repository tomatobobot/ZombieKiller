import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {normalizeSave} from '../src/platform/save-store.js';

function game(t) {
  const browser=installBrowser();
  const app=new GameApp({autoStartLoop:false});
  t.after(()=>app.destroy());
  return {app,browser};
}

test('the first departure allows steering during three lights without spending combat time',t=>{
  const {app}=game(t);
  app.depart();
  const z=app.enemies[0].z;
  app.keys.right=true;
  for(let i=0;i<10;i++) app.fsm.update(1/60);
  app.keys.right=false;
  assert.ok(app.player.x<0);
  assert.equal(app.interactions.selectedGate.op,'addUnit');
  assert.equal(app.dodge.trigger(),false);
  app.fsm.changeState('PAUSED');
  const remaining=app.countdown;
  app.fsm.update(5);
  assert.equal(app.countdown,remaining);
  app.fsm.changeState('PLAYING');
  for(let i=10;i<180;i++) app.fsm.update(1/60);
  assert.equal(app.runTime,0);
  assert.equal(app.player.z,0);
  assert.equal(app.enemies[0].z,z);
  app.fsm.update(1/30);app.fsm.update(1/30);
  assert.ok(app.player.z>0);
  app.restart();
  assert.equal(app.countdown,0);
});

test('a seam grants exactly one reward across frames, and gate losses report the actual number lost',t=>{
  const {app}=game(t);
  for(const x of [0,-.5,1.4]) {
    app.startChapter(1);
    const p=app.player;
    p.z=17.5;p.x=x;
    app.interactions.updateGates(0,5.6);
    p.x=-x;p.z=18.5;
    app.interactions.updateGates(0,5.6);
    assert.equal(app.gates.filter(g=>g.consumed).length,1);
    if(x<=0) assert.equal(p.count,4);
    else assert.equal(p.count,0);
  }
  app._endIfDefeated();
  assert.deepEqual(app.ui.resultView.rating.mainLoss,{source:'减员门',units:2});
  app.startChapter(1);
  const half=app.gates.find(g=>g.op==='divUnit');
  app.player.addUnits(3);
  app.interactions.applyGate(half);
  assert.equal(app.player.count,2);
  assert.deepEqual(app.performance.snapshot(false).mainLoss,{source:'折半门',units:3});
});

test('normal opening grants one core without a prompt and gives limited help on consecutive retries',t=>{
  const {app}=game(t);
  app.startChapter(1);
  app.runTime=12;
  app.expedition.update(.01);app.expedition.update(.01);
  assert.equal(app.builds.modules.size,1);
  assert.equal(app.ui.screen,'playing');
  for(let i=0;i<5;i++) {
    app.fsm.changeState('DEFEAT');app.restart();
    assert.equal(app.player.shield,Math.min(3,i));
  }
  app.selectedDifficulty='hard';app.restart();
  assert.equal(app.player.shield,0);
  assert.equal(app.gates[1].value,5);
});

test('gold from old saves grants capped permanent reinforcements without spending currency',t=>{
  const {app}=game(t);
  for(const [gold,bonus] of [[249,0],[250,1],[1500,2],[6000,3],[100000,3]]) {
    app.saveData.totalGold=gold;
    app.startChapter(1);
    assert.equal(app.player.count,2+bonus);
    assert.equal(app.saveData.totalGold,gold);
  }
});

test('hold on the original start control chains maps, records distance and leaves campaign saves alone',t=>{
  const {app,browser}=game(t);
  const view=app.ui.interface;
  view.canvas.getBoundingClientRect=()=>({left:0,top:0,width:view.width,height:view.height});
  view.render();
  const start=view.hits.find(h=>h.id==='btnStartSelected');
  const e={clientX:start.x+10,clientY:start.y+10,pointerId:1,button:0,preventDefault(){},stopPropagation(){}};
  view.canvas.dispatch('pointerdown',e);
  view.pressed.started-=800;
  view.canvas.dispatch('pointerup',e);
  assert.ok(app.endless);
  app.player.z=1100;app.player.addUnits(8);app.player.shield=2;
  app.skillEnergy=48;app.kills=17;app.runTime=105;app.runGold=100;
  app.fsm.changeState('VICTORY');
  assert.equal(app.currentChapter.id,2);
  assert.equal(app.fsm.currentStateId,'PLAYING');
  assert.equal(app.player.count,10);
  assert.equal(app.player.shield,2);
  assert.equal(app.skillEnergy,48);
  assert.ok(app.activeDiff.hpMult>1);
  app.player.z=50;app.runGold=60;
  app.fsm.changeState('DEFEAT');
  assert.equal(app.ui.resultView.kills,17);
  assert.equal(app.ui.resultView.gold,130);
  const save=app.saveStore.load();
  assert.deepEqual(save.endlessBest,{normal:1150});
  assert.equal(save.totalGold,130);
  assert.equal(save.currentLevel,1);
  assert.deepEqual(save.cleared,[]);
  assert.equal(save.bestRatings,undefined);
  app.ui.dom.btnRetry.click();
  assert.equal(app.endless.distance(app),0);
  assert.equal(app.currentChapter.id,1);
  app.fsm.changeState('LOBBY');
  assert.equal(app.endless,null);
  browser.target.dispatch('keydown',{code:'Enter',shiftKey:true,preventDefault(){}});
  assert.ok(app.endless);
  assert.deepEqual(normalizeSave({endlessBest:{normal:-2,hard:3,other:50}}).endlessBest,{hard:3});
});
