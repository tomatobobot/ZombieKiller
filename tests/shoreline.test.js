import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser, THREE } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { CONFIG } from '../src/data/config.js';
import { Assets } from '../src/assets/asset-store.js';
import { WATER_LEVEL, WATERWAYS, shoreX, shoreDistance } from '../src/data/waterways.js';
import { BANK_SECTION } from '../src/world/shoreline.js';

installBrowser();
const app = new GameApp({ persist:false, autoStartLoop:false });
after(() => app.destroy());

const near = (a,b,tolerance=1e-4) => assert.ok(Math.abs(a-b)<tolerance, `${a} != ${b}`);

test('all waterway themes have continuous banks, shallow-water assets and bounded reflection targets', () => {
  for (const biome of Object.keys(WATERWAYS)) {
    const chapter = CONFIG.CHAPTERS.find(ch => ch.biome === biome);
    app.startChapter(chapter.id);
    const river = app.world.river;
    assert.equal(river.water.isReflector,true);
    assert.equal(river.shoreline.banks.length,2);
    assert.equal(river.water.position.y,WATER_LEVEL);
    assert.equal(river.boats.length,biome==='harbor'?12:biome==='blacksand_shipyard'?6:0);
    assert.equal(river.water.material.uniforms.foamMap.value,Assets.textures.shore_foam_mask_v1);
    assert.equal(river.water.material.uniforms.bedMap.value,Assets.textures.riverbank_gravel_v1);
    assert.ok(river.water.geometry.attributes.position.count<20000,'concentrate geometry along shorelines');
    assert.equal(app.world.gridTexture,null,'avoid animating a second flat surface under the channel');
    for(let z=0;z<app.currentChapter.length;z+=17) {
      assert.ok(shoreX(1,z,river.profile)>chapter.roadWidth/2+7);
      assert.ok(shoreX(-1,z,river.profile)<-chapter.roadWidth/2-7);
      for(const side of [-1,1]) {
        const x=shoreX(side,z,river.profile);
        near(shoreDistance(x,z,river.profile),0);
        assert.ok(shoreDistance(x-side*2,z,river.profile)>0);
        assert.ok(shoreDistance(x+side*2,z,river.profile)<0);
      }
    }
  }
  app.startChapter(6);assert.equal(app.world.river,null,'lava retains its molten surface');
});

test('bank and water meshes meet the same analytic waterline without inverted or crossing triangles', () => {
  app.startChapter(2);const river=app.world.river;
  for(const bank of river.shoreline.banks) {
    const position=bank.geometry.attributes.position, normals=bank.geometry.attributes.normal;
    const side=bank.userData.side, width=BANK_SECTION.length;
    for(let row=0;row<position.count/width;row++) {
      const index=row*width+2;
      near(position.getX(index),shoreX(side,position.getZ(index),river.profile));
      near(position.getY(index),WATER_LEVEL);
      assert.ok(position.getY(index-2)<WATER_LEVEL && position.getY(index+2)>WATER_LEVEL);
      assert.ok(normals.getY(index)>0);
    }
  }
  const positions=river.water.geometry.attributes.position, normals=river.water.geometry.attributes.normal;
  const columns=29, center=river.water.position.z;
  for(let row=0;row<positions.count/columns;row++) {
    for(const col of [6,22]) {
      const i=row*columns+col,z=center-positions.getY(i);
      near(shoreDistance(positions.getX(i),z,river.profile),0);
    }
    for(let col=1;col<columns;col++) assert.ok(positions.getX(row*columns+col)>positions.getX(row*columns+col-1));
    assert.ok(normals.getZ(row*columns)>0);
  }
});

test('wet-bank shading and shore waves share one clock and freeze during pause and upgrade choices', () => {
  app.startChapter(2);const river=app.world.river;
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <roughnessmap_fragment>'};
  river.shoreline.banks[0].material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.time,river.water.material.uniforms.time);
  assert.equal(shader.uniforms.shoreProfile,river.water.material.uniforms.shoreProfile);
  app.world.updateEnvironment(1.25);near(shader.uniforms.time.value,1.25);
  for(const state of ['PAUSED','CHOOSING']) {
    app.fsm.changeState(state);app.world.updateEnvironment(2);near(shader.uniforms.time.value,1.25);
  }
  app.fsm.changeState('PLAYING');app.world.updateEnvironment(0.25);near(shader.uniforms.time.value,1.5);
});

test('shore geometry and reflection targets release once while generated textures stay reusable', () => {
  app.startChapter(3);const river=app.world.river;
  let bankDisposed=0,rockDisposed=0,targetDisposed=0,sourceDisposed=0;
  river.shoreline.banks[0].geometry.addEventListener('dispose',()=>bankDisposed++);
  river.root.children.find(n=>n.name==='水线湿石').geometry.addEventListener('dispose',()=>rockDisposed++);
  river.water.getRenderTarget().addEventListener('dispose',()=>targetDisposed++);
  const source=Assets.textures.riverbank_gravel_v1;
  const listener=()=>sourceDisposed++;source.addEventListener('dispose',listener);
  app.startChapter(4);
  assert.equal(river.disposed,true);assert.equal(bankDisposed,1);assert.equal(rockDisposed,1);assert.equal(targetDisposed,1);
  assert.equal(sourceDisposed,0);assert.equal(river.shoreline.cancelLoads.length,0);
  assert.equal(app.world.river.shoreline.banks[0].material.map,source);
  source.removeEventListener('dispose',listener);
});

test('the near edge of recycled mountain meshes stays on the dry side of the river', () => {
  app.startChapter(2);const terrain=app.world.terrain;
  for(let playerZ=0;playerZ<4000;playerZ+=67) {
    terrain.update(playerZ);
    for(const piece of terrain.pieces.filter(m=>m.visible)) {
      const side=piece.userData.side;
      const first=piece.geometry.drawRange.start/6+1;
      const inner=piece.geometry.attributes.position.getX(first);
      assert.ok(side*(inner-shoreX(side,piece.position.z,terrain.waterway))>1);
    }
  }
});
