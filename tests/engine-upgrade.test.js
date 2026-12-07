import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {installBrowser,THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {WATERWAYS} from '../src/data/waterways.js';
import {VesselLibrary} from '../src/rendering/vessel-library.js';
import {bindMaterialEnvironment} from '../src/rendering/material-environment.js';
import {disposeBranch} from '../src/rendering/dispose.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());

test('r187 and its lockfile stay pinned together, use modern helpers and retain automatic linear color management',()=>{
  const pkg=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url))),lock=JSON.parse(fs.readFileSync(new URL('../package-lock.json',import.meta.url)));
  assert.equal(pkg.dependencies.three,'0.187.0');assert.equal(lock.packages['node_modules/three'].version,'0.187.0');
  assert.equal(THREE.REVISION,'187');assert.equal(typeof THREE.mergeGeometries,'function');assert.equal(THREE.mergeBufferGeometries,undefined);
  assert.equal(THREE.ColorManagement.enabled,true);
  assert.equal(app.renderer.outputColorSpace,THREE.SRGBColorSpace);assert.equal(app.renderer.shadowMap.type,THREE.PCFShadowMap);
});

test('material and shader colors convert exactly once; height data has no color space and source color assets keep sRGB',()=>{
  const library=new VesselLibrary(),material=library.material('linear-gray','#808080',null);
  assert.ok(Math.abs(material.color.r-.2158605)<1e-6);assert.ok(material.color.equals(new THREE.Color('#808080')));library.dispose();
  app.startChapter(7);const u=app.world.river.water.material.uniforms,profile=WATERWAYS.toxic_swamp;
  assert.ok(u.color.value.equals(new THREE.Color(profile.deep)));assert.ok(u.shallowColor.value.equals(new THREE.Color(profile.shallow)));
  assert.equal(u.rippleMap.value.colorSpace,THREE.NoColorSpace);assert.equal(app.assets.textures.water_ripple_height_v1.colorSpace,THREE.SRGBColorSpace);
});

test('all custom material hooks resolve r187 shader chunks across water, lava, mountains, buildings and frontier landmarks',()=>{
  const checked=new Set();
  function chunks(source) {
    for(const match of source.matchAll(/#include\s+<([\w./]+)>/g)) {
      const key=match[1];assert.equal(typeof THREE.ShaderChunk[key],'string',`missing shader chunk ${key}`);
      if(!checked.has(key)) {checked.add(key);chunks(THREE.ShaderChunk[key]);}
    }
  }
  for(const id of [1,2,6,7,501,601,701]) {
    app.startChapter(id);const materials=new Set();
    app.worldGroup.traverse(n=>(Array.isArray(n.material)?n.material:n.material?[n.material]:[]).forEach(m=>materials.add(m)));
    for(const material of materials) {
      const source=material.isShaderMaterial?material:THREE.ShaderLib[material.isMeshStandardMaterial?'standard':'basic'];
      const shader={uniforms:{},vertexShader:source.vertexShader,fragmentShader:source.fragmentShader};
      material.onBeforeCompile(shader,app.renderer);chunks(shader.vertexShader);chunks(shader.fragmentShader);
      assert.ok(!shader.fragmentShader.includes('encodings_fragment'));
    }
  }
  assert.ok(checked.has('colorspace_fragment') && checked.has('normal_fragment_maps'));
});

test('planar art stays single-pass and instanced buffers publish bounded modern update ranges without accumulating stale ranges',()=>{
  app.startChapter(7);assert.equal(app.player.visualUnits[0].userData.art.figure.material.forceSinglePass,true);
  assert.equal(app.boss.spriteMat.forceSinglePass,true);
  app.bullets.spawn({x:0,y:1,z:5,shotStyle:'frost'});
  for(let i=0;i<3;i++) {
    app.effectBatches.sync(app.camera);const batches=app.effectBatches.main.root.children.filter(n=>n.visible);
    assert.ok(batches.length>0);
    for(const mesh of batches) {
      assert.deepEqual(mesh.instanceMatrix.updateRanges,[{start:0,count:mesh.count*16}]);
      assert.deepEqual(mesh.geometry.attributes.effectTint.updateRanges,[{start:0,count:mesh.count*4}]);
      assert.equal(mesh.material.forceSinglePass,true);
    }
  }
});

test('explicit shared PMREM bindings preserve individual reflection strengths and ownership without replacing an authored envMap',()=>{
  const root=new THREE.Group(),map=new THREE.CubeTexture(),own=new THREE.CubeTexture();
  const a=new THREE.MeshStandardMaterial({envMapIntensity:.18}),b=new THREE.MeshStandardMaterial({envMap:own,envMapIntensity:.7});
  root.add(new THREE.Mesh(new THREE.BoxGeometry(),[a,b]));let released=0;map.addEventListener('dispose',()=>released++);
  bindMaterialEnvironment(root,map);assert.equal(a.envMap,map);assert.equal(a.envMapIntensity,.18);assert.equal(b.envMap,own);assert.equal(b.envMapIntensity,.7);
  const version=a.version;bindMaterialEnvironment(root,map);assert.equal(a.version,version);
  disposeBranch(root);assert.equal(released,0);map.dispose();own.dispose();
});
