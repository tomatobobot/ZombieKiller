import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser,THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {BuffGate} from '../src/entities/gate.js';
import {acquireHorizon} from '../src/rendering/atlas.js';

test('chapter openings allocate panel canvases only in view and release those left behind',()=>{
  installBrowser();
  const app=new GameApp({persist:false,autoStartLoop:false});
  try {
    app.startChapter(317);
    const panels=[...app.gates,...app.doors],near=panels.filter(x=>x.z<90),far=panels.find(x=>x.z>150 && x.hasScrew);
    assert.ok(near.length && far);
    assert.ok(panels.every(panel=>panel.texture.image.width===1));
    assert.ok(app.enemies.filter(e=>e.group.visible).length<app.enemies.length/4);
    app.renderScene();
    assert.equal(panels.filter(panel=>panel.texture.image.width===512).length,near.length);
    assert.ok(far.onBulletHit(25).hit);
    app.renderScene();
    assert.equal(far.texture.image.width,1);
    app.player.z=far.z-20;
    app.interactions.update(0,app.currentChapter.roadWidth/2);
    app.renderScene();
    assert.equal(far.texture.image.width,512);
    assert.equal(far.visualDirty,false);
    assert.ok(near.every(panel=>panel.texture.image.width===1));
    far.consume();
    assert.equal(far.texture.image.width,1);
  } finally {app.destroy();}
});

test('gate meshes share identical batched frames while the screw head can still rotate independently',()=>{
  installBrowser();
  const scene=new THREE.Scene(),a=new BuffGate(scene,{x:0,z:8,hasScrew:true}),b=new BuffGate(scene,{x:0,z:12,hasScrew:true});
  const pieces=[];
  a.group.traverse(node=>{if(node.isMesh) pieces.push(node);});
  assert.equal(pieces.length,5);
  assert.equal(a.group.children[0].geometry,b.group.children[0].geometry);
  assert.equal(a.screwRoot.children[0].geometry,b.screwRoot.children[0].geometry);
  const initial=b.screwHead.rotation.z;
  a.onBulletHit(25);
  assert.ok(a.screwHead.rotation.z>initial);
  assert.equal(b.screwHead.rotation.z,initial);
  a.dispose();b.dispose();
});

test('cycling themes evicts inactive horizon canvases while retaining views in active scenes',()=>{
  installBrowser();
  const keep=acquireHorizon('blacksand_shipyard'),old=acquireHorizon('mirror_reservoir');
  let disposals=0;
  old.texture.addEventListener('dispose',()=>disposals++);
  old.release();
  for(const biome of ['arctic_glacier','glacier_bastion','crystal_cavern','rainforest_citadel']) acquireHorizon(biome).release();
  assert.equal(disposals,1);
  assert.equal(old.texture.image.width,1);
  const current=acquireHorizon('blacksand_shipyard');
  assert.equal(current.texture,keep.texture);
  assert.equal(current.texture.image.width,2172);
  current.release();keep.release();
});

test('shore rocks keep every instance but cull whole distant sections for the current camera',()=>{
  installBrowser();
  const app=new GameApp({persist:false,autoStartLoop:false});
  try {
    app.startChapter(317);
    const camera=app.camera,view=new THREE.Matrix4(),frustum=new THREE.Frustum();
    app.scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const chunks=app.world.river.root.children.filter(node=>node.name==='水线湿石');
    const total=chunks.reduce((sum,mesh)=>sum+mesh.count,0);
    const visible=chunks.filter(mesh=>frustum.intersectsObject(mesh)).reduce((sum,mesh)=>sum+mesh.count,0);
    assert.equal(total,2*Math.ceil((app.currentChapter.length+340)/14));
    assert.ok(visible>0 && visible<total/2);
  } finally {app.destroy();}
});
