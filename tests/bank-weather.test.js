import {after,test} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser,THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {sceneWeather} from '../src/data/scene-weather.js';

installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());

test('shore models have visible side depth, stay outside the road, and reuse geometry',()=>{
  for(const id of [1,2,3,4,5,6,7,8]) {
    app.startChapter(id);
    const models=app.scenery.items.map(item=>item.plane);
    const geometries=new Map();
    for(const model of models) {
      assert.ok(model.isMesh);
      model.geometry.computeBoundingBox();
      const size=model.geometry.boundingBox.getSize(new THREE.Vector3());
      assert.ok(size.x>1 && size.y>1 && size.z>.5,model.name);
      const materials=Array.isArray(model.material)?model.material:[model.material];
      assert.ok(materials.every(material=>material.isMeshStandardMaterial && !material.transparent));
      if(geometries.has(model.name)) assert.equal(model.geometry,geometries.get(model.name));
      else geometries.set(model.name,model.geometry);
      assert.ok(Math.abs(model.position.x)-size.x/2>app.currentChapter.roadWidth/2);
    }
  }
});

test('rain is repeatable per chapter and varies on maps with a weather rotation',()=>{
  const rainy=[17,317,339,501,318];
  for(const id of rainy) {
    const chapter=CONFIG.CHAPTERS[id-1];
    assert.equal(sceneWeather(chapter),'rain');
    app.startChapter(id);
    assert.ok(app.scenery.weatherSystem.rain);
    assert.ok(app.world.look.wet>=.86 && app.world.look.overcast);
    assert.ok(!app.skyGroup.children.find(child=>child.isSprite).visible);
    if(app.world.river) assert.equal(app.world.river.water.material.uniforms.rainStrength.value,1);
  }
  app.startChapter(1);
  assert.equal(app.scenery.weatherSystem.rain,false);
  assert.equal(app.world.river.water.material.uniforms.rainStrength.value,0);
  assert.equal(app.world.look.wet,.25);
  for(const id of [3,801]) assert.equal(sceneWeather(CONFIG.CHAPTERS[id-1]),'snow');
  for(const id of [6,8,901]) assert.notEqual(sceneWeather(CONFIG.CHAPTERS[id-1]),'rain');
  for(const biome of ['harbor','blacksand_shipyard','mirror_reservoir','toxic_swamp','overgrown_city']) {
    const visits=CONFIG.CHAPTERS.filter(chapter=>chapter.biome===biome);
    assert.ok(visits.some(chapter=>sceneWeather(chapter)==='rain'));
    assert.ok(visits.some(chapter=>sceneWeather(chapter)==='particles'));
  }
});

test('rain is a single bounded GPU effect that advances without position uploads and freezes when paused',()=>{
  app.startChapter(17);
  const weather=app.scenery.weatherSystem;
  const positions=weather.mesh.geometry.attributes.position;
  const time=weather.clock.value,version=positions.version;
  assert.ok(weather.mesh.isLineSegments && positions.count<=100);
  app.scenery.update(1/60,1/60,50);
  assert.ok(weather.clock.value>time);
  assert.equal(positions.version,version);
  assert.equal(weather.mesh.position.z,50);
  const after=weather.clock.value;
  app.fsm.changeState('PAUSED');
  app.world.updateEnvironment(1);
  app.scenery.update(0,1,50);
  assert.equal(weather.clock.value,after);
});

test('fog keeps separate weather ranges through quality changes, and orbital maps have no falling dust',()=>{
  app.quality.setMode('high');
  app.startChapter(1);const clear=app.scene.fog.far;
  app.startChapter(17);assert.ok(app.scene.fog.far<clear);
  app.startChapter(501);
  assert.ok(app.scene.fog.near<35 && app.scene.fog.far<=116);
  app.quality.setMode('low');assert.ok(app.scene.fog.far<=97);
  app.quality.setMode('high');assert.equal(app.scene.fog.far,116);
  for(const id of [8,901]) {
    app.startChapter(id);
    assert.equal(app.scenery.weatherSystem.count,0);
    assert.equal(app.scenery.particles.visible,false);
  }
  app.quality.setMode('auto');
});
