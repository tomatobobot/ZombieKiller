import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {installBrowser,THREE} from './helpers/browser.js';
import {Assets} from '../src/assets/asset-store.js';
import {GameApp} from '../src/app/game-app.js';

const browser=installBrowser(),jobs=[];
THREE.TextureLoader=class extends THREE.TextureLoader {
  load(url,done,progress,fail) {
    jobs.push({url,deliver:()=>super.load(url,done,progress,fail),fail});
  }
};
function drainExcept(key) {
  let index;
  while((index=jobs.findIndex(job=>job.url!==Assets.manifest[key].url))>=0) {
    jobs.splice(index,1)[0].deliver();
  }
  assert.equal(jobs.length,1);
  assert.equal(jobs[0].url,Assets.manifest[key].url);
  return jobs.shift();
}
const key=code=>browser.target.dispatch('keydown',{code,preventDefault(){}});

test('lobby and combat wait for the last map texture, with progress and no simulation or input',async t=>{
  const app=new GameApp({persist:false,autoStartLoop:false});
  t.after(()=>app.destroy());
  const {dom}=app.ui;
  assert.equal(app.fsm.currentStateId,'LOADING');
  assert.equal(dom.sceneProgress.value,0);
  key('Enter');dom.btnStartSelected.click();
  assert.equal(app.boss,null);
  const horizon=drainExcept('harbor_horizon_v2');
  app.ui.interface.render();
  assert.ok(dom.sceneProgress.value>0 && dom.sceneProgress.value<100);
  assert.deepEqual(app.ui.interface.hits,[]);
  horizon.deliver();await setImmediate();
  assert.equal(dom.sceneProgress.value,100);
  assert.equal(app.ui.screen,'lobby');

  const ready=app.startChapter(6),player=app.player,z=player.z;
  const lava=drainExcept('lava_flow_v1');
  key('KeyP');key('KeyR');key('KeyA');key('Space');
  dom.btnResume.click();
  app._loop(performance.now()+5000);
  assert.equal(app.fsm.currentStateId,'LOADING');
  assert.equal(app.ui.screen,'loading');
  assert.equal(app.keys.left,false);
  assert.equal(app.player,player);
  assert.equal(player.z,z);
  assert.equal(app.runTime,0);
  assert.equal(app.renderStats.sceneFrames,0);
  lava.deliver();await ready;
  assert.equal(app.fsm.currentStateId,'PLAYING');
  assert.equal(dom.sceneProgress.classList.contains('hidden'),true);
  assert.equal(app.runTime,0);
  app.fsm.update(1/60);
  assert.ok(player.z>z);
  app.startChapter(6);
  assert.equal(app.fsm.currentStateId,'PLAYING','cached maps start immediately');
});

test('finishing in the background pauses the chapter and stale loads cannot restart a destroyed app',async()=>{
  const app=new GameApp({persist:false,autoStartLoop:false});
  const ready=app.startChapter(701);
  browser.target.dispatch('blur');
  drainExcept('crystal_cavern_horizon_v1').deliver();await ready;
  assert.equal(app.fsm.currentStateId,'PAUSED');
  browser.target.dispatch('focus');
  const next=app.startChapter(3);
  app.destroy();
  while(jobs.length) jobs.shift().deliver();
  await next;
  assert.notEqual(app.fsm.currentStateId,'PLAYING');
});

test('a missing map stays blocked even after resume and restart gestures',async t=>{
  const app=new GameApp({persist:false,autoStartLoop:false});
  t.after(()=>app.destroy());
  const banner=document.getElementById('three-error-banner'),title={};
  banner.querySelector=selector=>selector==='h2'?title:{};
  const ready=app.startChapter(7);
  const missing=drainExcept('toxic_lowlands_horizon_v2');
  const beforeRetry=app.ui.loadingPercent;
  missing.fail(new Error('404'));
  await ready;
  key('Escape');key('KeyP');key('Enter');app.ui.dom.btnResume.click();
  app.startChapter(7);
  assert.equal(title.textContent,'游戏资源加载失败');
  assert.equal(app.fsm.currentStateId,'LOAD_FAILED');
  assert.equal(app.runTime,0);
  const player=app.player;
  browser.target.dispatch('online');
  assert.equal(app.fsm.currentStateId,'LOADING');
  assert.equal(app.ui.loadingPercent,beforeRetry);
  assert.equal(jobs.length,1);
  assert.equal(jobs[0].url,Assets.manifest.toxic_lowlands_horizon_v2.url);
  jobs.shift().deliver();await setImmediate();
  assert.equal(app.fsm.currentStateId,'PLAYING');
  assert.equal(player,app.player);
  assert.equal(banner.classList.contains('hidden'),true);
  while(jobs.length) jobs.shift().deliver();
});
