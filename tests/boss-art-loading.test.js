import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser,THREE} from './helpers/browser.js';
import {Assets} from '../src/assets/asset-store.js';
import {GameApp} from '../src/app/game-app.js';

test('delayed frame atlases retain a visible character, catch up to combat, and cancel both views on chapter disposal',async()=>{
  installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});await Assets.whenReady();
  const loader=Assets.plainLoader,native=loader.load,jobs=new Map();
  loader.load=function(url,done,...args) {
    if(['boss_glacier_motion_a_v2','boss_glacier_motion_b_v2','boss_glacier_slam_v3','boss_glacier_right_v4','boss_generic_motion_a_v2','boss_generic_motion_b_v2','boss_generic_slam_v3','boss_generic_right_v4'].some(key=>Assets.manifest[key].url===url))jobs.set(url,done);
    else native.call(this,url,done,...args);
  };
  const deliver=key=>jobs.get(Assets.manifest[key].url)(new THREE.Texture({width:1254,height:1254}));
  try {
    const ready=app.startChapter(3),boss=app.boss;app.player.z=boss.z-12;app.player.fireTimer=100;
    for(let i=0;i<45;i++)app.bosses.update(1/60);
    assert.equal(app.fsm.currentStateId,'LOADING');assert.equal(boss.art.mode,'idle');
    // Exercise the view directly while combat is gated on the remaining atlases.
    boss.art.begin('weapon',1);boss.art.update(.5);
    assert.equal(boss.art.mode,'weapon');assert.ok(boss.sheetTex.image.width>1);assert.equal(boss.spriteMesh.visible,true);assert.equal(boss.art.mesh.visible,false);
    deliver('boss_glacier_motion_a_v2');boss.art.update(1/60);
    assert.equal(boss.art.clip,'weapon');assert.ok(boss.art.frame>=2);assert.equal(boss.art.mesh.visible,true);assert.equal(boss.spriteMesh.visible,false);
    // The second atlas can remain delayed while the first is already visible.
    boss.art.begin('cast',1,'slam');boss.art.update(.03);assert.equal(boss.art.mesh.visible,true);
    boss.art.update(.2);assert.equal(boss.art.mesh.visible,true,'retain the loaded full-body frame after the transition window too');
    deliver('boss_glacier_motion_b_v2');deliver('boss_glacier_slam_v3');deliver('boss_glacier_right_v4');await ready;
    assert.equal(app.fsm.currentStateId,'PLAYING');
    boss.art.update(.2);assert.equal(boss.art.clip,'slam');assert.equal(boss.art.mesh.visible,true);
    app.startChapter(7);const old=app.boss,textures=[...old.art.view.textures.values()];app.startChapter(1);assert.equal(old.art.disposed,true);
    deliver('boss_generic_motion_a_v2');deliver('boss_generic_motion_b_v2');deliver('boss_generic_slam_v3');deliver('boss_generic_right_v4');await Assets.whenReady();
    assert.ok(textures.every(t=>t.image.width===1),'late source publication cannot mutate a disposed view');
  } finally {loader.load=native;app.destroy();}
});
