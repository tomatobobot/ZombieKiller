import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {installBrowser,THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {Assets} from '../src/assets/asset-store.js';
import {WATER_LEVEL,LAVA_CHANNEL,shoreX,shoreDistance} from '../src/data/waterways.js';
import {LAVA_BANK_SECTION} from '../src/world/lava.js';
import {lavaHeight,LAVA_MAX_DISPLACEMENT} from '../src/rendering/lava-shader.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-4,`${a} != ${b}`);

test('every volcanic chapter has a bounded molten channel and keeps both banks clear of the playable bridge',()=>{
  for(const chapter of CONFIG.CHAPTERS.filter(c=>c.biome==='lava_foundry')) {
    app.startChapter(chapter.id);const lava=app.world.lava;
    assert.ok(lava);assert.equal(app.world.river,null);assert.equal(app.world.gridTexture,null);
    assert.equal(lava.surface.isReflector,undefined,'molten rock does not allocate a water reflection pass');
    assert.equal(lava.banks.length,2);assert.equal(lava.surface.position.y,WATER_LEVEL);
    assert.ok(lava.surface.geometry.attributes.position.count<30000);
    assert.equal(lava.uniforms.foamMap,undefined);
    for(let z=0;z<app.currentChapter.length;z+=13) for(const side of [-1,1]) {
      const x=shoreX(side,z,LAVA_CHANNEL);assert.ok(side*x>chapter.roadWidth/2+7);
      near(shoreDistance(x,z,LAVA_CHANNEL),0);
    }
  }
});

test('molten crust and basalt use distinct original generated images rather than the scrolling fallback texture',()=>{
  app.startChapter(6);const lava=app.world.lava;
  for(const key of ['lava_flow_v1','basalt_bank_v1']) {
    const bytes=fs.readFileSync(new URL(`../assets/${key}.png`,import.meta.url));
    assert.ok(bytes.readUInt32BE(16)>=1024 && bytes.readUInt32BE(20)>=1024);
    assert.equal(Assets.textures[key].wrapS,THREE.RepeatWrapping);
  }
  assert.equal(lava.uniforms.flowMap.value,Assets.textures.lava_flow_v1);
  assert.equal(lava.uniforms.crustMap.value,Assets.textures.basalt_bank_v1);
  assert.equal(lava.banks[0].material.map,Assets.textures.basalt_bank_v1);
  assert.notEqual(lava.uniforms.flowMap.value,lava.banks[0].material.map);
});

test('banks, clinkers and viscous surface meet one analytic shoreline without gaps, inverted normals or large waves',()=>{
  app.startChapter(6);const lava=app.world.lava;
  for(const bank of lava.banks) {
    const p=bank.geometry.attributes.position,n=bank.geometry.attributes.normal;
    for(let row=0;row<p.count/LAVA_BANK_SECTION.length;row++) {
      const i=row*LAVA_BANK_SECTION.length+2;
      near(p.getX(i),shoreX(bank.userData.side,p.getZ(i),lava.profile));near(p.getY(i),WATER_LEVEL);
      assert.ok(p.getY(i-1)<WATER_LEVEL && p.getY(i+1)>WATER_LEVEL);assert.ok(n.getY(i)>0);
    }
  }
  for(let z=-100;z<500;z+=11) for(let t=0;t<20;t+=.7) {
    const x=shoreX(1,z,lava.profile);near(lavaHeight(x,z,t,0),0);
    assert.ok(Math.abs(lavaHeight(0,z,t,20))<=LAVA_MAX_DISPLACEMENT+1e-6);
  }
  const rocks=lava.root.children.filter(n=>n.name==='岸边冷却熔渣');
  assert.ok(rocks.length>2 && rocks.every(n=>n.isInstancedMesh && n.count<=8 && n.boundingSphere.radius<68));
  assert.equal(rocks.reduce((sum,chunk)=>sum+chunk.count,0),2*Math.ceil((app.currentChapter.length+340)/16));
  assert.ok(rocks.every(n=>n.geometry===rocks[0].geometry));
});

test('the hot channel rolls in visible swells while the cooled shoreline stays anchored',()=>{
  app.startChapter(6);const lava=app.world.lava;
  const z=20,times=Array.from({length:61},(_,i)=>i*.25);
  const heights=times.map(t=>lavaHeight(0,z,t,22));
  assert.ok(Math.max(...heights)-Math.min(...heights)>.2);
  for(const t of times) {
    assert.ok(Math.abs(lavaHeight(0,z,t,1))<.01);
    near(lavaHeight(0,z,t,0),0);
  }
  assert.match(lava.surface.material.vertexShader,/vec3 displaced=position\+vec3\(0\.0,0\.0,swell\.x\)/);
  assert.match(lava.surface.material.fragmentShader,/normal=normalize\(vec3\(-vLavaSlope\.x,1\.0,-vLavaSlope\.y\)\)/);
  const positions=lava.surface.geometry.attributes.position,version=positions.version;
  app.world.updateEnvironment(2);
  assert.equal(positions.version,version,'swell animation does not upload geometry every frame');
});

test('lava bubbles stay in the visible channels beside the bridge and animate without buffer uploads',()=>{
  for(const id of [6,998]) {
    app.startChapter(id);
    const lava=app.world.lava,chunks=lava.root.children.filter(node=>node.name==='岩浆气泡与熔滴');
    assert.ok(chunks.length>4);
    const camera=new THREE.PerspectiveCamera(50,390/844,.5,280);
    camera.position.set(0,9.5,-10.5);camera.lookAt(0,1,10);camera.updateMatrixWorld();
    const nearby=new Set();
    for(const chunk of chunks) {
      const geometry=chunk.geometry,vents=geometry.getAttribute('vent');
      assert.equal(geometry.isInstancedBufferGeometry,true);
      assert.ok(geometry.instanceCount<=6);
      assert.equal(chunk.material.uniforms.time,lava.uniforms.time);
      assert.equal(chunk.material.uniforms.flowMap,lava.uniforms.flowMap);
      for(let i=0;i<vents.count;i++) {
        const x=vents.getX(i),z=chunk.position.z+vents.getZ(i);
        assert.ok(Math.abs(x)>app.currentChapter.roadWidth/2+3);
        assert.ok(shoreDistance(x,z,lava.profile)>3.05);
        const peak=new THREE.Vector3(x,WATER_LEVEL+1,z).project(camera);
        if(z<=65 && Math.abs(peak.x)<1 && Math.abs(peak.y)<1) nearby.add(Math.sign(x));
      }
    }
    assert.equal(nearby.size,2,'both sides show a nearby burst from the portrait gameplay camera');
    const chunk=chunks[0],position=chunk.geometry.getAttribute('position'),vents=chunk.geometry.getAttribute('vent');
    const versions=[position.version,vents.version];
    app.world.updateEnvironment(1.25);
    near(chunk.material.uniforms.time.value,1.25);
    assert.deepEqual([position.version,vents.version],versions);
    app.fsm.changeState('PAUSED');app.world.updateEnvironment(1.25);
    near(chunk.material.uniforms.time.value,1.25);
  }
});

test('surface flow and bank heat share one frame-rate-independent clock and freeze during pause and upgrades',()=>{
  app.startChapter(6);let lava=app.world.lava;
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <emissivemap_fragment>'};
  lava.banks[0].material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.time,lava.uniforms.time);assert.equal(shader.uniforms.flowMap,lava.uniforms.flowMap);
  assert.equal(shader.uniforms.shoreProfile,lava.uniforms.shoreProfile);
  assert.equal(lava.surface.material.uniforms.time,lava.uniforms.time);
  app.world.updateEnvironment(2);near(lava.time,2);
  for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);app.world.updateEnvironment(3);near(lava.time,2);}
  app.fsm.changeState('PLAYING');lava.update(-10);near(lava.time,2);
  app.startChapter(6);lava=app.world.lava;for(let i=0;i<120;i++) app.world.updateEnvironment(1/60);near(lava.time,2);
});

test('volcanic landforms remain grounded outside the lava channel when their scenery pool recycles',()=>{
  app.startChapter(6);const terrain=app.world.terrain,pieces=terrain.pieces.slice();assert.equal(terrain.waterway,LAVA_CHANNEL);
  for(let z=0;z<6000;z+=67) {
    terrain.update(z);assert.deepEqual(terrain.pieces,pieces);
    for(const piece of pieces.filter(m=>m.visible)) {
      const side=piece.userData.side,first=piece.geometry.drawRange.start/6+1;
      const inner=piece.geometry.attributes.position.getX(first);
      assert.ok(side*(inner-shoreX(side,piece.position.z,LAVA_CHANNEL))>1);
    }
  }
});

test('switching maps releases private lava geometry, materials and subscriptions once, preserving source images',()=>{
  app.startChapter(6);const old=app.world.lava;
  let geometry=0,material=0,rock=0,source=0,bubbles=0;
  old.surface.geometry.addEventListener('dispose',()=>geometry++);old.banks[0].material.addEventListener('dispose',()=>material++);
  old.root.children.find(n=>n.name==='岸边冷却熔渣').geometry.addEventListener('dispose',()=>rock++);
  old.root.children.find(n=>n.name==='岩浆气泡与熔滴').material.addEventListener('dispose',()=>bubbles++);
  const texture=Assets.textures.lava_flow_v1,listener=()=>source++;texture.addEventListener('dispose',listener);
  app.startChapter(1);assert.equal(app.world.lava,null);assert.equal(old.disposed,true);
  assert.equal(geometry,1);assert.equal(material,1);assert.equal(rock,1);assert.equal(bubbles,1);assert.equal(source,0);assert.equal(old.cancelLoads.length,0);
  old.update(1);near(old.time,0);
  app.startChapter(14);assert.equal(app.world.lava.uniforms.flowMap.value,texture);
  texture.removeEventListener('dispose',listener);
});
