import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {installBrowser,THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {ENVIRONMENT_LOOKS,environmentLook,rainyEnvironment} from '../src/data/environment-look.js';
import {BRIDGE_START,FIRST_LAMP,LAMP_SPACING} from '../src/data/bridge-layout.js';
import {AssetStore} from '../src/assets/asset-store.js';
import {WorldSurfaceLibrary} from '../src/rendering/world-surface-library.js';
import {createRoadMaterial} from '../src/rendering/road-material.js';
import {SceneWeather} from '../src/world/scene-weather.js';
import {disposeBranch} from '../src/rendering/dispose.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());

test('all themes reset their own lighting and exposure, while the cave and storm avoid a daylight sun glow',()=>{
  assert.equal(Object.keys(ENVIRONMENT_LOOKS).length,17);
  for(const id of [501,701,601,801,901,1]) {
    app.startChapter(id);
    const base=environmentLook(app.currentChapter.biome);
    const look=app.scenery.weatherSystem.rain?rainyEnvironment(base):base;
    assert.equal(app.sunLight.intensity,look.sun*Math.PI);assert.equal(app.world.hemi.intensity,look.ambient*Math.PI);
    assert.equal(app.world.rim.intensity,look.rim*Math.PI);assert.equal(app.renderer.toneMappingExposure,look.exposure);
    const disc=app.skyGroup.children.find(node=>node.isSprite);
    assert.equal(disc.visible,!look.overcast);
    if(id>=501) {
      const backdrop=app.skyGroup.children[1];assert.equal(backdrop.geometry.type,'CylinderGeometry');
      assert.ok(backdrop.geometry.parameters.thetaLength>Math.PI);
    }
    const p=app.player,z=p.z,hp=app.boss.hp,count=p.count;
    app.world.updateEnvironment(.2);assert.equal(p.z,z);assert.equal(p.count,count);assert.equal(app.boss.hp,hp);
  }
  assert.ok(ENVIRONMENT_LOOKS.crystal_cavern.sun<ENVIRONMENT_LOOKS.harbor.sun*.6);
});

test('sky, deck shadows and water highlights agree with the same key light across weather and long runs',()=>{
  for(const id of [1,2,6,501,687,1]) {
    app.startChapter(id);
    const {sunLight:sun,world}=app;
    const disc=app.skyGroup.children.find(node=>node.isSprite);
    if(disc.visible) assert.ok(disc.position.clone().normalize().distanceTo(world.sunDirection)<1e-8);
    if(world.river) {
      const {sunDirection,sunColor,sunGlint,bridgeSpan}=world.river.water.material.uniforms;
      assert.ok(sunDirection.value.distanceTo(world.sunDirection)<1e-8);
      assert.ok(sunColor.value.equals(sun.color));
      assert.equal(sunGlint.value.y,world.look.overcast?44:110);
      assert.deepEqual(bridgeSpan.value.toArray(),[BRIDGE_START,app.currentChapter.length+45+BRIDGE_START]);
    }
    assert.equal(sun.shadow.intensity,world.look.overcast?.43:.83);
    assert.equal(sun.shadow.radius,world.look.overcast?3.4:1.7);
    for(const z of [0,105.13,879.97]) {
      world.updateSun(z);
      assert.ok(sun.position.clone().sub(sun.target.position).normalize().distanceTo(world.sunDirection)<1e-8);
      const size=(sun.shadow.camera.right-sun.shadow.camera.left)/sun.shadow.mapSize.x;
      for(const axis of [world.sunRight,world.sunUp]) {
        const pixel=sun.target.position.dot(axis)/size;
        assert.ok(Math.abs(pixel-Math.round(pixel))<1e-8);
      }
    }
  }
});

test('bridge stays terminate inside the deck at either end of the span',()=>{
  app.startChapter(1);
  const end=BRIDGE_START+app.currentChapter.length+45;
  const stays=app.worldGroup.children.filter(node=>node.material?.color?.getHex()===0xc2d4ec);
  assert.ok(stays.length>0);
  for(const stay of stays) {
    stay.geometry.computeBoundingBox();
    stay.updateMatrix();
    const bounds=stay.geometry.boundingBox.clone().applyMatrix4(stay.matrix);
    assert.ok(bounds.min.z>=BRIDGE_START && bounds.max.z<=end);
    assert.ok(bounds.min.y<.45);
  }
});

test('the grounded footprint stays at bridge height while a gliding squad rises and its shadow softens',()=>{
  app.startChapter(4);
  const p=app.player;
  p.update(.25,0,5,0);
  const shadow=p.visualUnits[0].userData.shadow,groundOpacity=shadow.material.opacity;
  const point=new THREE.Vector3();
  for(const y of [0,1.8,3.55,0]) {
    p.y=y;p.update(0,0,5,0,y?'FLYING':'GROUND');
    assert.ok(Math.abs(shadow.getWorldPosition(point).y-.024)<1e-6);
    assert.equal(shadow.material.opacity<groundOpacity,y>0);
  }
});

test('the four original material scans retain source resolution and their generation prompt',()=>{
  const bytes=fs.readFileSync(new URL('../assets/scene_surfaces_v1.png',import.meta.url));
  assert.ok(bytes.readUInt32BE(16)/2>=512 && bytes.readUInt32BE(20)/2>=512);
  const record=JSON.parse(fs.readFileSync(new URL('../assets/generated-art.json',import.meta.url))).assets.find(a=>a.file==='scene_surfaces_v1.png');
  assert.equal(record.tool,'Built-in image_gen');assert.ok(record.prompt.includes('asphalt'));
});

test('road detail shares its single shader sample and late readiness, with separate floor and object UV state',async()=>{
  let deliver;
  const assets=new AssetStore({manifest:{scene_surfaces_v1:{url:'sample',grid:{columns:2,rows:2}}},loader:{load(url,done){deliver=done;}}});
  const surfaces=new WorldSurfaceLibrary({assets}),paint=new THREE.Texture();
  const material=createRoadMaterial(surfaces,paint,'storm_coast',11.2);
  const {vertexShader,fragmentShader}=THREE.ShaderLib.standard;
  const shader={uniforms:{},vertexShader,fragmentShader};material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.roadDetailReady.value,0);assert.equal(shader.uniforms.roadWetness.value,.85);
  assert.equal((shader.fragmentShader.match(/texture2D\(roadDetail,/g) || []).length,1);
  assert.deepEqual(shader.uniforms.roadLampGrid.value.toArray(),[5.6,FIRST_LAMP,LAMP_SPACING]);
  assert.ok(shader.vertexShader.includes('vRoadPosition=(modelMatrix'));
  assert.ok(!shader.fragmentShader.includes('#include <normal_fragment_maps>'));
  const pending=assets.preload();deliver(new THREE.Texture({width:1536,height:1536}));await pending;
  assert.equal(shader.uniforms.roadDetailReady.value,1);assert.equal(shader.uniforms.roadDetail.value.image.width,768);
  const ground=surfaces.tile('scene_surfaces_v1',0,false,'ground');ground.repeat.set(20,80);
  assert.equal(shader.uniforms.roadDetail.value.repeat.x,1);assert.notEqual(ground,shader.uniforms.roadDetail.value);
  material.dispose();paint.dispose();surfaces.dispose();
});

test('storm landmarks have batched towers, nacelles and three solid blades, which rotate continuously and freeze at zero time',()=>{
  app.startChapter(501);const scenery=app.scenery;scenery.update(0,0,0);const depth=scenery.depth;
  assert.equal(depth.batches.length,3);assert.ok(depth.batches.every(m=>m.isInstancedMesh && m.count===12));
  depth.rotors.geometry.computeBoundingBox();const size=depth.rotors.geometry.boundingBox.getSize(new THREE.Vector3());
  assert.ok(size.x>10 && size.y>10 && size.z>.2);
  const before=Array.from(depth.rotors.instanceMatrix.array);scenery.update(.5,.5,0);
  const after=Array.from(depth.rotors.instanceMatrix.array);assert.notDeepEqual(after,before);
  const version=depth.metal.instanceMatrix.version,rotorVersion=depth.rotors.instanceMatrix.version;
  scenery.update(0,0,0);assert.deepEqual(Array.from(depth.rotors.instanceMatrix.array),after);
  assert.equal(depth.metal.instanceMatrix.version,version);assert.equal(depth.rotors.instanceMatrix.version,rotorVersion);
  assert.ok(scenery.items.every(item=>!item.plane.visible));
});

test('ruins have deep side walls and roofs; crystal clusters have solid facets and blended foundations',()=>{
  app.startChapter(601);let depth=app.scenery.depth;depth.body.geometry.computeBoundingBox();
  const size=depth.body.geometry.boundingBox.getSize(new THREE.Vector3());assert.ok(size.z>=5 && size.y>=14);
  depth.facade.geometry.computeBoundingBox();
  assert.ok(depth.facade.geometry.boundingBox.getSize(new THREE.Vector3()).z>1);
  assert.equal(depth.facade.material.transparent,false);
  assert.ok(depth.ground.material.transparent && !depth.ground.material.depthWrite);
  app.startChapter(701);depth=app.scenery.depth;assert.equal(depth.crystals.count,60);assert.equal(depth.rocks.count,12);
  assert.ok(depth.batches.length<=3);
  assert.ok(depth.crystals.geometry.attributes.normal.count>50);assert.ok(depth.crystals.material.isMeshStandardMaterial);
  assert.ok(depth.crystals.material.emissiveIntensity>0);
  for(let z=0;z<8000;z+=137) {app.scenery.update(.1,z/10,z);assert.equal(depth.crystals.count,60);assert.ok(Array.from(depth.crystals.instanceMatrix.array).every(Number.isFinite));}
});

test('woodland details compact the visible pool and the cave ceiling stays above the lane after recycling',()=>{
  for(const id of [318,601,701]) {
    app.startChapter(id);
    const {scenery,world}=app,{terrain}=world;
    const batches=scenery.depth.detailBatches;
    const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,1,0));
    assert.ok(batches.length>0 && batches.length<=2);
    for(const z of [0,368,951,40]) {
      scenery.update(0,0,z);
      const visible=scenery.items.filter(item=>item.visible).length;
      assert.ok(visible>0 && visible<scenery.items.length);
      for(const batch of batches) {
        assert.equal(batch.count,visible*(batch.instanceMatrix.count/scenery.items.length));
        const before=batch.instanceMatrix.version;
        scenery.update(0,0,z);
        assert.equal(batch.instanceMatrix.version,before);
      }
      if(id!==701) continue;
      terrain.update(z);
      terrain.root.updateMatrixWorld(true);
      const visibleRoof=terrain.ceiling.filter(mesh=>mesh.visible);
      assert.ok(visibleRoof.every(mesh=>mesh.position.z===mesh.userData.builtZ));
      ray.ray.origin.set(0,4,z);
      const [roof]=ray.intersectObjects(visibleRoof,false);
      assert.ok(roof && roof.point.y>17 && roof.face.normal.y<0);
    }
  }
});

test('instance buffers, private materials and geometry release once, while shared material scans survive chapter changes',()=>{
  for(const id of [501,601,701]) {
    app.startChapter(id);app.scenery.update(0,0,0);const batch=app.scenery.depth.batches.find(m=>!m.material.userData.shared);
    let instances=0,geometry=0,material=0,texture=0;
    batch.addEventListener('dispose',()=>instances++);batch.geometry.addEventListener('dispose',()=>geometry++);batch.material.addEventListener('dispose',()=>material++);
    const map=batch.material.map,onDispose=()=>texture++;map.addEventListener('dispose',onDispose);
    app.startChapter(1);assert.deepEqual([instances,geometry,material,texture],[1,1,1,0]);map.removeEventListener('dispose',onDispose);
  }
});

test('wind-driven rain, snow and dust integrate consistently without buffer uploads',()=>{
  for(const biome of ['storm_coast','arctic_glacier','overgrown_city','lava_foundry','desert_ruins']) {
    const a=new SceneWeather(biome),b=new SceneWeather(biome);
    assert.ok(a.mesh.geometry.attributes.position.count<=100);
    const geometry=a.mesh.geometry.attributes.position,initialVersion=geometry.version;
    for(let i=0;i<60;i++)a.update(1/60,50);for(let i=0;i<30;i++)b.update(1/30,50);
    assert.ok(Math.abs(a.clock.value-b.clock.value)<1e-9);
    assert.equal(geometry.version,initialVersion);
    const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'};
    a.mesh.material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.weatherAnchor,a.anchor);
    assert.match(shader.vertexShader,/drift\.z-weatherAnchor/);
    if(biome==='storm_coast') {
      assert.ok(a.mesh.isLineSegments && a.velocity.value.z>0);
      assert.match(shader.vertexShader,/weatherVelocity\*\(tip\/weatherVelocity\.y\)/);
      for(let i=0;i<geometry.count;i+=2) assert.ok(Math.abs(geometry.getY(i+1)-geometry.getY(i)-.72)<.0001);
    }
    if(biome==='arctic_glacier') assert.ok(a.velocity.value.y<0);
    if(biome==='lava_foundry') assert.ok(a.velocity.value.y>0);
    const clock=a.clock.value;a.update(0,70);
    assert.equal(a.clock.value,clock);assert.equal(a.anchor.value,70);
    const root=new THREE.Group();root.add(a.mesh,b.mesh);disposeBranch(root);
  }
});
