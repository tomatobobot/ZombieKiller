import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {installBrowser,THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {Assets} from '../src/assets/asset-store.js';

installBrowser();

test('held effects, failed optional art and stale requests do not block the next map',async t=>{
  const held=new Map(),calls=new Map();
  const keys=new Map(Object.entries(Assets.manifest).map(([k,s])=>[s.url,k]));
  const slow=new Set(['skill_fx_v1','boss_harbor_motion_a_v2','canyon_horizon_v2']);
  const loader=THREE.TextureLoader;
  THREE.TextureLoader=class extends loader {
    load(url,done,progress,fail) {
      const key=keys.get(url);
      calls.set(key,(calls.get(key)||0)+1);
      if(key==='passage_fx_v1') return fail(new Error('optional effect unavailable'));
      if(slow.has(key)) {
        held.set(key,()=>{held.delete(key);super.load(url,done,progress,fail);});
        return;
      }
      return super.load(url,done,progress,fail);
    }
  };
  const app=new GameApp({persist:false,autoStartLoop:false});
  t.after(()=>{app.destroy();THREE.TextureLoader=loader;});
  assert.equal(app.fsm.currentStateId,'LOBBY');
  assert.ok(held.has('skill_fx_v1'));
  await app.startChapter(1);
  assert.equal(app.fsm.currentStateId,'PLAYING');
  assert.ok(held.has('boss_harbor_motion_a_v2'));
  assert.equal(calls.has('boss_harbor_motion_b_v2'),false);
  assert.ok(Assets.loadedKeys.zombie_normal_sheet);
  assert.equal(Assets.loadedKeys.passage_ocean_v1,undefined);
  const next=app.startChapter(2);
  assert.equal(app.fsm.currentStateId,'LOADING');
  assert.ok(app.loading.keys.includes('canyon_horizon_v2'));
  assert.ok(app.loading.keys.includes('passage_factory_v1'));
  assert.ok(app.loading.keys.includes('zombie_boss_sheet'));
  assert.equal(app.ui.loadingPercent,0);
  held.get('boss_harbor_motion_a_v2')();
  await setImmediate();
  assert.equal(app.ui.loadingPercent,Math.floor(100*(1-1/app.loading.keys.length)),'only the new horizon remains');
  assert.equal(calls.has('boss_harbor_motion_b_v2'),false,'discard queued old chapter');
  held.get('canyon_horizon_v2')();
  await next;
  assert.equal(app.fsm.currentStateId,'PLAYING');
  held.get('skill_fx_v1')();
  await Assets.whenReady();
  assert.equal(calls.get('passage_fx_v1'),2);
  assert.equal(app.fsm.currentStateId,'PLAYING');
  app.restart();
  assert.equal(app.fsm.currentStateId,'PLAYING');
  assert.equal(calls.get('canyon_horizon_v2'),1);
});
