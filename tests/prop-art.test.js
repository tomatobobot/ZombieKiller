import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {installBrowser, THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {Assets} from '../src/assets/asset-store.js';
import {PROP_ART} from '../src/rendering/prop-art.js';
import {SUPPORT_ITEMS} from '../src/data/support-items.js';
import {BreakableProp} from '../src/entities/prop.js';

installBrowser();

test('prop frames use visible pixels and transparent margins in their actual source sheets', async()=>{
  const sources=new Map();
  for(const [kind,[key,x,y,r,b]] of Object.entries(PROP_ART)) {
    if(!sources.has(key)) {
      const source=sharp(fileURLToPath(Assets.manifest[key].url));
      sources.set(key,await source.extractChannel('alpha').raw().toBuffer({resolveWithObject:true}));
    }
    const {data,info:{width,height}}=sources.get(key);
    assert.ok(x>=0 && y>=0 && r<=width && b<=height,kind);
    let visible=0;
    for(let row=y;row<b;row++) for(let col=x;col<r;col++) {
      if(data[row*width+col]>64) visible++;
    }
    const fraction=visible/((b-y)*(r-x));
    assert.ok(fraction>.22 && fraction<.99,kind);
  }
});

test('the lobby reserves the selected props once and all pickup types reuse their atlas', async t=>{
  const app=new GameApp({persist:false,autoStartLoop:false});
  t.after(()=>app.destroy());
  await Assets.whenReady();
  for(const key of ['road_props_v1','loot_props_v1','prop_crate','barrier_props_v1']) assert.ok(Assets.loadedKeys[key],key);
  assert.equal(Assets.requested.has('support_props_v1'),false);
  app.startChapter(1);
  assert.equal(app.fsm.currentStateId,'PLAYING');
  await app.startChapter(37);
  const scene=new THREE.Scene(),surfaces=app.world.surfaces,maps=new Map();
  const kinds=['oilBarrel','cryoBarrel','iceWall','weaponCrate','overdriveBox','rewardBubble','spike','roadBullet',
    'jumpRamp','shieldPickup','airstrikeBeacon','empBomb','medKit','magnetCore','goldChest','sawBlade','speedPad',...Object.keys(SUPPORT_ITEMS)];
  for(const kind of kinds) {
    const prop=new BreakableProp(scene,{kind,x:0,z:10,hp:50,movePhase:0},surfaces);
    const {map}=prop.mainMat,key=PROP_ART[kind][0];
    assert.equal(map,Assets.textures[key],kind);
    if(maps.has(key)) assert.equal(map,maps.get(key),kind);
    maps.set(key,map);
    const {uv}=prop.art.geometry.attributes;
    const [asset,x,y,r,b]=PROP_ART[kind];
    assert.ok(Math.abs(uv.getX(0)*map.image.width-x)<.001,asset);
    assert.ok(Math.abs((1-uv.getY(0))*map.image.height-y)<.001,asset);
    assert.ok(Math.abs(uv.getX(3)*map.image.width-r)<.001,asset);
    assert.ok(Math.abs((1-uv.getY(3))*map.image.height-b)<.001,asset);
    prop.update(.1,.5,5);
    if(kind==='sawBlade') {
      assert.notEqual(prop.x,0);
      assert.equal(prop.x+prop.railMesh.position.x,0);
      assert.equal(prop.art.rotation.y,1.5);
      assert.equal(prop.railMesh.material.map,map);
    }
    if(kind==='speedPad' || kind==='jumpRamp') {
      const pos=prop.art.geometry.attributes.position;
      assert.ok(pos.getZ(0)>pos.getZ(2),'arrow faces along the route');
      if(kind==='jumpRamp') assert.ok(pos.getY(0)>pos.getY(2));
    }
    if(prop.hpFill) {
      assert.equal(prop.takeDamage(25),false);
      assert.equal(prop.hpFill.scale.x,.5);
      assert.equal(prop.takeDamage(25),true);
    }
    let released=false;
    map.addEventListener('dispose',()=>{released=true;});
    prop.dispose();
    assert.equal(released,false);
  }
  assert.equal(maps.size,4);
  assert.equal(scene.children.length,0);
});
