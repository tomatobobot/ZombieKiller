import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {installBrowser,THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {Assets,AssetStore} from '../src/assets/asset-store.js';
import {ASSET_MANIFEST} from '../src/assets/manifest.js';
import {WorldSurfaceLibrary} from '../src/rendering/world-surface-library.js';
import {addBuilding} from '../src/world/architecture.js';
import {createContainerStack} from '../src/world/industrial-props.js';
import {disposeBranch} from '../src/rendering/dispose.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());

test('three original generated material images have sufficient resolution and saved prompts',()=>{
  const metadata=JSON.parse(fs.readFileSync(new URL('../assets/generated-art.json',import.meta.url)));
  for(const key of ['water_ripple_height_v1','architecture_facades_v1','infrastructure_surfaces_v1']) {
    const bytes=fs.readFileSync(new URL(ASSET_MANIFEST[key].url));
    const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20),grid=ASSET_MANIFEST[key].grid;
    assert.ok(w>=1024 && h>=1024);assert.ok(w/grid.columns>=512 && h/grid.rows>=512);
    const record=metadata.assets.find(a=>a.file===`${key}.png`);
    assert.ok(record.prompt.length>100);assert.equal(record.tool,'Built-in image_gen');assert.deepEqual(record.grid,grid);
  }
});

test('late material loading publishes full-resolution tiles and separate linear height data without changing the source encoding',async()=>{
  let deliver;
  const assets=new AssetStore({manifest:{sample:{url:'sample',grid:{columns:2,rows:2}}},loader:{load(url,done){deliver=done;}}});
  const surfaces=new WorldSurfaceLibrary({assets}),first=surfaces.tile('sample',1),last=surfaces.tile('sample',3);
  let reallocated=0;first.addEventListener('dispose',()=>reallocated++);
  assert.equal(first.userData.ready,false);assert.equal(first.image.width,1);assert.equal(first.colorSpace,THREE.SRGBColorSpace);
  assert.equal(surfaces.tile('sample',1),first);const pending=assets.preload();
  const source=new THREE.Texture({width:2048,height:2048});deliver(source);await pending;
  assert.equal(first.userData.ready,true);assert.equal(first.image.width,1024);assert.equal(last.image.height,1024);
  assert.notEqual(first,last);assert.equal(assets.textures.sample.colorSpace,THREE.SRGBColorSpace);
  assert.equal(reallocated,1,'an uploaded fallback must release its old immutable GPU allocation before resizing');
  surfaces.dispose();assert.equal(assets.listeners.size,0);
  app.startChapter(1);const height=app.world.river.water.material.uniforms.rippleMap.value;
  assert.equal(height.colorSpace,THREE.NoColorSpace);assert.equal(Assets.textures.water_ripple_height_v1.colorSpace,THREE.SRGBColorSpace);
});

test('the road has asphalt only on its upper face, with correctly scaled concrete sides and underside',()=>{
  app.startChapter(1);const road=app.worldGroup.children.find(n=>n.name==='桥面与混凝土桥底');
  assert.ok(road);assert.equal(road.material.length,2);
  assert.notEqual(road.material[1].map,road.material[0].map);
  assert.equal(road.material[0].map.userData.asset,'infrastructure_surfaces_v1');
  const {groups,index,attributes}=road.geometry;
  assert.deepEqual(groups.map(g=>g.count),[30,6]);
  for(const group of groups) for(let i=group.start;i<group.start+group.count;i++) {
    assert.equal(attributes.normal.getY(index.getX(i))===1,group.materialIndex===1);
  }
  assert.ok(road.geometry.attributes.uv.getY(13)>100,'the underside does not stretch one concrete tile over the whole bridge');
});

test('facade density scales with physical building height and roofs add actual depth with distinct materials',()=>{
  const root=new THREE.Group(),surfaces=app.world.surfaces;
  const short=addBuilding(root,surfaces,{biome:'harbor',x:82,z:10,width:6,height:12});
  const tall=addBuilding(root,surfaces,{biome:'harbor',x:82,z:58,width:6,height:24});
  const vertical=mesh=>{const uv=mesh.geometry.attributes.uv;return Math.max(...Array.from({length:8},(_,i)=>uv.getY(i)));};
  assert.ok(Math.abs(vertical(tall)/vertical(short)-2)<1e-5);
  assert.ok(root.children.filter(n=>n.name==='屋顶设备间').every(n=>n.geometry.parameters.depth>1 && n.position.y>0));
  assert.ok(root.children.find(n=>n.name==='建筑压顶').material!==short.material);
  assert.equal(short.material.map.userData.asset,'architecture_facades_v1');
  disposeBranch(root);assert.equal(surfaces.disposed,false);
});

test('containers have real side depth, merged corrugation/door fittings and at most three material groups',()=>{
  const mesh=createContainerStack(app.world.surfaces);mesh.geometry.computeBoundingBox();
  const size=mesh.geometry.boundingBox.getSize(new THREE.Vector3());
  assert.ok(size.x>3.9 && size.y>4.4 && size.z>3.2);assert.equal(mesh.material.length,3);assert.equal(mesh.geometry.groups.length,3);
  assert.ok(mesh.geometry.attributes.position.count>100,'locking bars and ribs have actual volume');
  assert.ok(mesh.material.some(m=>m.map.userData.cell===2));
  const root=new THREE.Group();root.add(mesh);disposeBranch(root);
  app.startChapter(1);assert.ok(app.scenery.items.some(item=>item.plane.name==='实体集装箱'));
});

test('water detail uses its own clock, changes quality live and shares the existing bridge pier positions',()=>{
  for(const chapter of [1,2,3,4]) {
    app.startChapter(chapter);const river=app.world.river,u=river.water.material.uniforms;
    assert.equal(u.rippleMap.value.userData.asset,'water_ripple_height_v1');assert.equal(u.rippleReady.value,1);
    assert.equal(u.bridgePierX.value,app.currentChapter.roadWidth/2-.55);
    app.quality.setMode('low');assert.equal(u.detailLayers.value,1);assert.equal(river.water.getRenderTarget().width,256);
    const time=river.time;app.fsm.changeState('PAUSED');app.world.updateEnvironment(2);assert.equal(river.time,time);
    app.fsm.changeState('PLAYING');app.world.updateEnvironment(.5);assert.equal(u.time.value,time+.5);
    app.quality.setMode('high');assert.equal(u.detailLayers.value,2);assert.equal(river.water.getRenderTarget().width,1024);
  }
});

test('chapter changes reuse cached materials and their GPU resources dispose exactly once at app destruction',()=>{
  const other=new GameApp({persist:false,autoStartLoop:false}),surfaces=other.world.surfaces;
  try {
    for(let i=1;i<=16;i++) other.startChapter(i);
    const terrainTiles=[...surfaces.tiles.keys()].filter(key=>key.startsWith('terrain_rock_surfaces_v1:'));
    assert.equal(terrainTiles.length,4);
    assert.ok(surfaces.tiles.size-terrainTiles.length<=12);assert.ok(surfaces.materials.size<=40);
    assert.equal([...surfaces.tiles.keys()].filter(key=>key.startsWith('scene_surfaces_v1:')).length,1);
    const tile=surfaces.tile('water_ripple_height_v1',0,true),material=surfaces.structure(0);
    let tiles=0,materials=0,sources=0;tile.addEventListener('dispose',()=>tiles++);material.addEventListener('dispose',()=>materials++);
    const source=Assets.textures.water_ripple_height_v1,listener=()=>sources++;source.addEventListener('dispose',listener);
    other.startChapter(1);other.startChapter(2);assert.equal(tiles,0);assert.equal(materials,0);
    other.destroy();other.world.dispose();assert.equal(tiles,1);assert.equal(materials,1);assert.equal(sources,0);
    assert.equal(surfaces.cancelLoads.length,0);source.removeEventListener('dispose',listener);
  } finally {other.destroy();}
});
