import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser,THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {updateVisibleMatrices} from '../src/rendering/frame-transforms.js';
import {EffectBatches} from '../src/rendering/effect-batches.js';
import {disposeBranch} from '../src/rendering/dispose.js';

function matrices(root) {
  const result=new Map();root.traverseVisible(node=>result.set(node.id,[...node.matrixWorld.elements]));return result;
}

test('visible updates match native world transforms, including parent motion while hidden and explicitly frozen matrices',()=>{
  const root=new THREE.Scene(),parent=new THREE.Group(),child=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial());
  const camera=new THREE.PerspectiveCamera(),frozen=new THREE.Object3D();
  root.add(parent);parent.add(child,camera,frozen);parent.position.set(2,3,4);parent.rotation.y=.7;
  child.position.set(1,2,3);camera.position.z=8;
  frozen.matrixAutoUpdate=false;frozen.matrixWorldAutoUpdate=false;frozen.matrixWorld.makeTranslation(30,20,10);
  root.updateMatrixWorld(true);
  parent.visible=false;parent.position.set(-8,3,14);parent.rotation.z=.3;child.position.x=12;
  const previous=[...child.matrixWorld.elements];updateVisibleMatrices(root);
  assert.deepEqual([...child.matrixWorld.elements],previous);
  parent.visible=true;updateVisibleMatrices(root);const actual=matrices(root),inverse=[...camera.matrixWorldInverse.elements];
  root.updateMatrixWorld(true);assert.deepEqual(matrices(root),actual);assert.deepEqual([...camera.matrixWorldInverse.elements],inverse);
  assert.equal(frozen.matrixWorld.elements[12],30);disposeBranch(root);
});

test('late chapters skip hidden transforms without changing any visible object or quality setting',()=>{
  installBrowser();const app=new GameApp({persist:false,autoStartLoop:false,quality:'high'});
  const original=THREE.Object3D.prototype.updateMatrix;let compositions=0;
  THREE.Object3D.prototype.updateMatrix=function(){compositions++;return original.call(this);};
  try {
    for(const chapter of [1,7,501,701]) {
      app.startChapter(chapter);app.interactions.update(0,app.currentChapter.roadWidth/2);
      app.scenery.update(0,0,0);app.world.updateVisibility(0);
      compositions=0;app.scene.updateMatrixWorld();const before=compositions,expected=matrices(app.scene);
      compositions=0;updateVisibleMatrices(app.scene);const after=compositions;
      assert.deepEqual(matrices(app.scene),expected);
      assert.ok(after<before*.4,`chapter ${chapter}: ${before} → ${after}`);
      assert.equal(app.quality.level,'high');assert.equal(app.quality.profile.pixelRatio,2);
    }
  } finally {THREE.Object3D.prototype.updateMatrix=original;app.destroy();}
});

test('one frame shares effect world transforms across reflection cameras while retaining separate culling and ordering',()=>{
  const scene=new THREE.Scene(),batches=new EffectBatches(scene),source=new THREE.Group();
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({transparent:true}));source.add(mesh);batches.add(source);
  mesh.position.z=-5;const camera=new THREE.PerspectiveCamera(60,1,.1,50),other=camera.clone();
  other.position.x=100;other.lookAt(100,0,-5);let updates=0;
  const update=mesh.updateMatrix.bind(mesh);mesh.updateMatrix=()=>{updates++;update();};
  batches.prepare();batches.sync(camera);const world=[...mesh.matrixWorld.elements];batches.sync(other,true);
  assert.equal(updates,1);assert.equal(batches.stats.items,1);assert.equal(batches.reflection.stats.items,0);
  assert.deepEqual([...mesh.matrixWorld.elements],world);
  scene.onBeforeRender({},scene,camera);scene.onBeforeRender({},scene,other);scene.onAfterRender({},scene,other);scene.onAfterRender({},scene,camera);
  assert.equal(batches.prepared,false);
  mesh.position.x=2;batches.prepare();batches.sync(camera);assert.equal(updates,2);assert.equal(mesh.matrixWorld.elements[12],2);
  disposeBranch(scene);
});

test('GameApp updates matrices once even when a renderer enters the scene again for reflections',()=>{
  installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});
  try {
    app.startChapter(7);let recursiveUpdates=0;
    app.scene.updateMatrixWorld=()=>recursiveUpdates++;
    const renderer=app.renderer;renderer.render=(scene,camera)=>{
      if(scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
      scene.onBeforeRender(renderer,scene,camera);
      if(scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
      scene.onBeforeRender(renderer,scene,camera);scene.onAfterRender(renderer,scene,camera);scene.onAfterRender(renderer,scene,camera);
    };
    app.player.group.position.x=4;app.renderScene();
    assert.equal(recursiveUpdates,0);assert.equal(app.player.group.matrixWorld.elements[12],4);
    app.player.group.visible=false;app.player.group.position.x=-3;app.renderScene();
    assert.equal(app.player.group.matrixWorld.elements[12],4);
    app.player.group.visible=true;app.renderScene();assert.equal(app.player.group.matrixWorld.elements[12],-3);
  } finally {app.destroy();}
});
