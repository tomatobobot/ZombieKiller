import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser,THREE} from './helpers/browser.js';
import {Assets} from '../src/assets/asset-store.js';
import {GameApp} from '../src/app/game-app.js';

test('late boss poses retain a visible source, catch up to the current aim and cannot modify a disposed chapter',async()=>{
  installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});await Assets.whenReady();
  const loader=Assets.plainLoader,native=loader.load,jobs=new Map();
  loader.load=function(url,done,...args) {
    if([Assets.manifest.boss_glacier_rig_v1.url,Assets.manifest.boss_generic_rig_v1.url].includes(url)) jobs.set(url,done);
    else native.call(this,url,done,...args);
  };
  try {
    app.startChapter(3);const boss=app.boss;assert.equal(boss.theme,'arctic_glacier');
    app.player.z=boss.z-12;app.player.fireTimer=100;
    for(let i=0;i<45;i++) app.bosses.update(1/60);
    assert.equal(boss.art.mode,'weapon');assert.equal(boss.spriteMat.map,boss.sheetTex);
    assert.ok(boss.sheetTex.image.width>1);assert.equal(boss.spriteMesh.visible,true);assert.equal(boss.art.rig.mesh.visible,false);
    jobs.get(Assets.manifest.boss_glacier_rig_v1.url)(new THREE.Texture({width:1536,height:1024}));
    await Assets.whenReady();app.bosses.update(1/60);
    assert.equal(boss.art.pose,'action:6');assert.equal(boss.art.rig.mesh.visible,true);assert.equal(boss.spriteMesh.visible,false);
    app.startChapter(7);const old=app.boss,texture=old.art.texture;
    assert.equal(texture.image.width,1);app.startChapter(1);assert.equal(old.art.disposed,true);
    jobs.get(Assets.manifest.boss_generic_rig_v1.url)(new THREE.Texture({width:1536,height:1024}));
    await Assets.whenReady();assert.equal(texture.image.width,1);assert.equal(app.boss.theme,'harbor');
  } finally {loader.load=native;app.destroy();}
});
