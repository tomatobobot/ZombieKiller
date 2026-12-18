import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {installBrowser,THREE} from './helpers/browser.js';
import {Assets,AssetStore} from '../src/assets/asset-store.js';
import {GameApp} from '../src/app/game-app.js';

test('transient errors release the slot during backoff and share one eventual publication',async()=>{
  const calls=[],texture=new THREE.Texture();
  const store=new AssetStore({manifest:{a:{url:'a'},b:{url:'b'}},concurrency:1,retryDelays:[0,0],
    loader:{load(url,done,progress,fail){
      calls.push(url);
      if(url==='a' && calls.length<4) return fail(new Error('Network unavailable'));
      done(url==='a'?texture:new THREE.Texture());
    }}});
  let publications=0,failures=0;
  store.onTextureReady('a',value=>{assert.equal(value,texture);publications++;});
  store.onFailure(()=>failures++);
  const first=store.load('a');
  assert.equal(store.running,0);
  assert.equal(store.load('a',true),first);
  await store.load('b');
  assert.equal((await first).status,'fulfilled');
  assert.deepEqual(calls,['a','b','a','a']);
  assert.equal(publications,1);assert.equal(failures,0);assert.equal(store.ready,true);
});

test('timed-out image cannot replace its retry or consume another slot',async()=>{
  let late,disposed=0;
  const current=new THREE.Texture(),stale=new THREE.Texture();
  stale.addEventListener('dispose',()=>disposed++);
  const store=new AssetStore({manifest:{a:{url:'a'}},timeoutMs:15,retryDelays:[0],
    loader:{load(url,done){if(!late) late=done;else done(current);}}});
  await store.load('a');late(stale);
  assert.equal(store.textures.a,current);assert.equal(store.running,0);
  assert.equal(disposed,1);assert.equal(store.revision,1);
});

test('abandoned optional retries are cancelled, unless promoted to a required asset',async()=>{
  for(const promote of [true,false]) {
    let calls=0;
    const store=new AssetStore({manifest:{a:{url:'a'}},retryDelays:[0],loader:{
      load(url,done,_,fail){if(++calls===1)fail(new Error('temporary'));else done(new THREE.Texture());}
    }});
    const owner={disposed:false},first=store.requestForScene('a',owner);
    owner.disposed=true;store.cancelQueued(owner);
    if(promote) assert.equal(store.requestForScene('a'),first);
    assert.equal((await first).status,promote?'fulfilled':'cancelled');
    assert.equal(calls,promote?2:1);assert.equal(store.pending.size,0);
  }
});

test('cold lobby keeps ready textures, reconnects subscribers and opens before decorative art',async t=>{
  const {target}=installBrowser(),original=THREE.TextureLoader;
  const banner=document.getElementById('three-error-banner');
  banner.querySelector=()=>({});
  const calls=new Map(),keys=new Map(Object.entries(Assets.manifest).map(([k,s])=>[s.url,k]));
  let releaseFoam,releaseDeck,available=false;
  THREE.TextureLoader=class extends original {
    load(url,done,progress,fail) {
      const key=keys.get(url);
      calls.set(key,(calls.get(key)||0)+1);
      if(key==='harbor_horizon_v2' && !available) return fail(new Error('network down'));
      if(key==='passage_deck_v1') {releaseDeck=()=>super.load(url,done,progress,fail);return;}
      if(key==='shore_foam_mask_v1') {releaseFoam=()=>super.load(url,done,progress,fail);return;}
      if(key==='marine_cabin_windows_v1') return fail(new Error('404'));
      return super.load(url,done,progress,fail);
    }
  };
  const delays=Assets.retryDelays;
  Assets.retryDelays=[0,0];
  const app=new GameApp({persist:false,autoStartLoop:false});
  t.after(()=>{app.destroy();Assets.retryDelays=delays;THREE.TextureLoader=original;});
  const player=app.player;
  assert.match(app.ui.loadingLabel,/重试/);
  releaseDeck();
  const progress=app.ui.loadingPercent;
  assert.ok(progress>0 && progress<100);
  await Assets.whenReady();await setImmediate();
  assert.equal(app.fsm.currentStateId,'LOAD_FAILED');
  assert.equal(calls.get('harbor_horizon_v2'),3);
  assert.ok(Assets.listeners.has('harbor_horizon_v2'));
  assert.equal(calls.has('shore_foam_mask_v1'),false);
  available=true;
  document.getElementById('retry-assets').click();
  target.dispatch('online');
  await setImmediate();
  assert.equal(app.fsm.currentStateId,'LOBBY');
  assert.equal(app.player,player);
  assert.equal(calls.get('harbor_horizon_v2'),4);
  assert.equal(calls.get('passage_deck_v1'),1);
  assert.equal(Assets.errors.harbor_horizon_v2,undefined);
  assert.equal(Assets.listeners.has('harbor_horizon_v2'),false);
  assert.ok(banner.classList.contains('hidden'));
  assert.equal(app.world.river.water.material.uniforms.foamReady.value,0);
  releaseFoam();await Assets.whenReady();
  assert.equal(app.world.river.water.material.uniforms.foamReady.value,1);
  assert.ok(Assets.errors.marine_cabin_windows_v1);
  assert.equal(app.fsm.currentStateId,'LOBBY');
  app.depart();assert.equal(app.fsm.currentStateId,'PLAYING');
});
