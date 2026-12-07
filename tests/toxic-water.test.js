import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {WATERWAYS,WATER_LEVEL} from '../src/data/waterways.js';
import {riverShader} from '../src/rendering/river-shader.js';
import {shoreDistance} from '../src/data/waterways.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());

test('chapter seven and every toxic chapter build a real channel instead of the emissive scrolling plane',()=>{
  for(const chapter of CONFIG.CHAPTERS.filter(ch=>ch.biome==='toxic_swamp')) {
    app.startChapter(chapter.id);const river=app.world.river;
    assert.ok(river);assert.equal(river.profile,WATERWAYS.toxic_swamp);assert.equal(app.world.gridTexture,null);
    assert.equal(river.water.isReflector,true);assert.equal(river.shoreline.banks.length,2);
    assert.equal(river.water.position.y,WATER_LEVEL);assert.equal(river.boats.length,0);
    for(const item of app.scenery.items) {
      assert.ok(shoreDistance(item.plane.position.x,item.z,river.profile)<-5);
      assert.ok(item.plate.position.y<WATER_LEVEL+1.5);
    }
    const geometry=river.water.geometry;assert.ok(geometry.attributes.position.count>1000 && geometry.attributes.position.count<20000);
    assert.ok(app.worldGroup.children.every(n=>!(n.geometry?.type==='PlaneGeometry' && n.geometry.parameters.width===360 && n.position.y===WATER_LEVEL)));
  }
});

test('turbid green water uses generated ripples, restrained reflection and shared film sampling; other rivers keep their original style',()=>{
  app.startChapter(7);const u=app.world.river.water.material.uniforms,profile=WATERWAYS.toxic_swamp;
  assert.deepEqual(u.waterStyle.value.toArray(),[profile.turbidity,profile.reflectivity,profile.filmStrength,profile.foamStrength]);
  assert.ok(u.waterStyle.value.x>.7 && u.waterStyle.value.y<1);assert.equal(u.currentSpeed.value,profile.current);
  assert.equal(u.rippleMap.value.userData.asset,'water_ripple_height_v1');assert.equal(u.rippleReady.value,1);
  assert.ok(riverShader.vertexShader.includes('waterWave(world.xz, time)'));
  assert.equal((riverShader.fragmentShader.match(/texture2D\(rippleMap,/g) || []).length,3,'film reuses the existing ripple height instead of adding texture reads');
  for(const id of [1,2,3,4,501]) {app.startChapter(id);assert.deepEqual(app.world.river.water.material.uniforms.waterStyle.value.toArray(),[0,1,0,1]);}
});

test('the toxic surface and wet banks share time, freeze on menus and retain style through live quality changes',()=>{
  app.startChapter(7);const river=app.world.river,u=river.water.material.uniforms;
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <roughnessmap_fragment>'};
  river.shoreline.banks[0].material.onBeforeCompile(shader);assert.equal(shader.uniforms.time,u.time);
  app.world.updateEnvironment(.75);assert.equal(u.time.value,.75);
  for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);app.world.updateEnvironment(5);assert.equal(u.time.value,.75);}
  app.fsm.changeState('PLAYING');const style=u.waterStyle.value.toArray(),player=app.player,z=player.z,hp=app.boss.hp;
  for(const [mode,size,layers] of [['low',256,1],['medium',512,2],['high',1024,2]]) {
    app.quality.setMode(mode);assert.equal(app.world.river,river);assert.equal(river.water.getRenderTarget().width,size);
    assert.equal(u.detailLayers.value,layers);assert.deepEqual(u.waterStyle.value.toArray(),style);
    assert.equal(player.z,z);assert.equal(app.boss.hp,hp);
  }
  app.world.updateEnvironment(.25);assert.equal(shader.uniforms.time.value,1);
});

test('toxic reflections use the existing cache and dispose with the channel while shared images survive',()=>{
  app.startChapter(7);app.quality.setMode('low');const river=app.world.river,target=river.water.getRenderTarget();
  let draws=0,disposed=0,geometry=0,source=0,instances=0;
  river.reflections.original=()=>draws++;
  for(let i=0;i<240;i++) {river.update(1/60);river.water.onBeforeRender({},app.scene,app.camera);}
  assert.ok(draws>=28 && draws<=33);const count=draws;
  for(let i=0;i<60;i++)river.water.onBeforeRender({},app.scene,app.camera);assert.equal(draws,count);
  target.addEventListener('dispose',()=>disposed++);river.water.geometry.addEventListener('dispose',()=>geometry++);
  river.root.children.find(n=>n.name==='水线湿石').addEventListener('dispose',()=>instances++);
  const map=river.water.material.uniforms.rippleMap.value,onDispose=()=>source++;map.addEventListener('dispose',onDispose);
  app.startChapter(8);assert.equal(river.disposed,true);assert.equal(disposed,1);assert.equal(geometry,1);assert.equal(source,0);
  assert.equal(instances,1);
  assert.equal(river.shoreline.cancelLoads.length,0);const time=river.time;river.update(5);assert.equal(river.time,time);
  map.removeEventListener('dispose',onDispose);
});
