import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AssetStore,Assets} from '../src/assets/asset-store.js';
import {GameApp} from '../src/app/game-app.js';
import {installBrowser,THREE} from './helpers/browser.js';

test('demand loading deduplicates requests, prioritizes live subscribers and bounds both queued and running work',async()=>{
  const jobs=[],manifest=Object.fromEntries(['a','b','c','d','unused'].map(k=>[k,{url:k}]));
  const store=new AssetStore({manifest,autoLoad:true,concurrency:2,loader:{load(url,done){jobs.push({url,done});}}});
  store.load('a');store.load('b');store.load('c');
  let calls=0;store.onTextureReady('d',()=>calls++);store.onTextureReady('d',()=>calls++);
  assert.equal(jobs.length,2);assert.equal(store.running,2);assert.equal(store.pending.size,4);
  const waiting=store.whenReady();jobs[0].done(new THREE.Texture({width:2,height:2}));
  assert.equal(jobs[2].url,'d');jobs[1].done(new THREE.Texture({width:2,height:2}));
  assert.equal(jobs[3].url,'c');jobs[2].done(new THREE.Texture({width:2,height:2}));jobs[3].done(new THREE.Texture({width:2,height:2}));
  await waiting;assert.equal(calls,2);assert.equal(store.ready,true);assert.equal(store.pending.size,0);
  assert.equal(store.loadedKeys.unused,undefined);assert.equal(store.requested.size,4);
});

test('whenReady drains dependencies created during publication and cancelled listeners cannot modify obsolete entities',async()=>{
  const jobs=[],store=new AssetStore({manifest:{a:{url:'a'},b:{url:'b'},never:{url:'never'}},autoLoad:true,loader:{load(url,done){jobs.push({url,done});}}});
  const cancel=store.onTextureReady('a',()=>assert.fail('disposed subscriber'));cancel();
  store.onTextureReady('a',()=>store.onTextureReady('b',()=>{}));
  const waiting=store.whenReady();jobs[0].done(new THREE.Texture({width:2,height:2}));
  assert.equal(jobs[1].url,'b');assert.equal(store.ready,false);
  jobs[1].done(new THREE.Texture({width:2,height:2}));await waiting;
  assert.equal(store.ready,true);assert.equal(store.listeners.size,0);assert.equal(store.loadedKeys.never,undefined);
});

test('an unrequested missing resource does not block boot, and a later required failure settles and notifies once',async()=>{
  let failed=0;
  const store=new AssetStore({manifest:{ok:{url:'ok'},bad:{url:'bad'}},autoLoad:true,loader:{load(url,done,_,reject){url==='ok'?done(new THREE.Texture()):reject(new Error('404'));}}});
  const cancel=store.onFailure(()=>failed++);store.onTextureReady('ok',()=>{});await store.whenReady();
  assert.equal(store.ready,true);assert.equal(failed,0);
  store.onTextureReady('bad',()=>assert.fail('failed image'));await store.whenReady();assert.equal(failed,1);
  assert.equal(store.status,'error');assert.equal(store.pending.size,0);store.load('bad');assert.equal(failed,1);
  cancel();assert.equal(store.failureListeners.size,0);
});

test('late weapon images retain the old generated figure until a shared request completes, then crossfade and release it',async()=>{
  installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});
  let original;
  try {
    await Assets.whenReady();app.player.update(.3,0,5.6,0);
    const loader=Assets.plainLoader,jobs=[];original=loader.load;
    loader.load=function(url,done,...args){if(url===Assets.manifest.player_loadouts_d_v1.url) jobs.push(done);else original.call(this,url,done,...args);};
    app.player.setWeapon('EmberMortar');app.player.update(.1,.1,5.6,0);
    const art=app.player.visualUnits[0].userData.art,previous=art.previous;
    assert.equal(jobs.length,1);assert.equal(art.material.opacity,0);assert.equal(previous.material.opacity,1);
    let released=0;previous.material.addEventListener('dispose',()=>released++);
    jobs[0](new THREE.Texture({width:1448,height:1086}));await Assets.whenReady();app.player.update(.3,.4,5.6,0);
    assert.equal(art.previous,null);assert.equal(art.material.opacity,1);assert.equal(released,1);
  } finally {if(original) Assets.plainLoader.load=original;app.destroy();}
});

test('normal gameplay loads its map only, then loads new map dependencies when the chapter changes',async()=>{
  installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});
  try {
    await Assets.whenReady();const boot=Object.keys(Assets.loadedKeys).length;
    assert.ok(boot<30);assert.ok(Assets.loadedKeys.harbor_horizon_v2);assert.equal(Assets.loadedKeys.volcanic_horizon_v2,undefined);
    app.startChapter(1);await Assets.whenReady();assert.equal(Assets.loadedKeys.crystal_cavern_horizon_v1,undefined);
    app.startChapter(6);await Assets.whenReady();assert.ok(Assets.loadedKeys.lava_flow_v1);assert.ok(Assets.loadedKeys.volcanic_horizon_v2);
    assert.equal(Assets.loadedKeys.crystal_cavern_horizon_v1,undefined);
    app.startChapter(701);await Assets.whenReady();assert.ok(Assets.loadedKeys.crystal_cavern_horizon_v1);
    assert.ok(Object.keys(Assets.loadedKeys).length<Object.keys(Assets.manifest).length);
    assert.equal(Assets.ready,true);
  } finally {app.destroy();}
});
