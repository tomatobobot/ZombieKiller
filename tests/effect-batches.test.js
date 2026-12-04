import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser,THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {EffectBatches} from '../src/rendering/effect-batches.js';
import {disposeBranch} from '../src/rendering/dispose.js';

test('64 ordinary shots, 260 fragments and 16 glows retain all 468 renderables in four instanced draws',()=>{
  installBrowser();const app=new GameApp({persist:false,autoStartLoop:false,quality:'high'});
  try {
    for(let i=0;i<64;i++) app.bullets.spawn({x:i%8,y:1,z:3+Math.floor(i/8)});
    for(let i=0;i<260;i++) {const p=app.vfx.particles.acquire();p.mesh.visible=true;p.mesh.position.set(i%20,1,i/20);}
    for(let i=0;i<16;i++) {const g=app.vfx.glows.acquire();g.sprite.visible=true;g.mat.opacity=.8;}
    app.effectBatches.sources.traverse(node=>node.frustumCulled=false);
    app.effectBatches.sync(app.camera);
    assert.deepEqual(app.effectBatches.stats,{items:468,draws:4});
    assert.ok(app.effectBatches.main.root.children.every(m=>m.isInstancedMesh));
    assert.equal(app.effectBatches.sources.parent,null,'pooled object hierarchies are absent from the render traversal');
    const capacities=app.effectBatches.main.root.children.map(m=>m.instanceMatrix.count);
    app.bullets.clear();app.vfx.clear();app.effectBatches.sync(app.camera);
    assert.deepEqual(app.effectBatches.stats,{items:0,draws:0});
    assert.ok(app.effectBatches.main.root.children.every(m=>m.count===0 && !m.visible));
    assert.deepEqual(app.effectBatches.main.root.children.map(m=>m.instanceMatrix.count),capacities);
  } finally {app.destroy();}
});

test('nested transforms, original geometry, per-item colour and alpha survive instancing and transparent sorting',()=>{
  const scene=new THREE.Scene(),batch=new EffectBatches(scene),camera=new THREE.PerspectiveCamera();
  const group=new THREE.Group();group.position.set(3,2,-8);group.rotation.y=.4;group.scale.setScalar(2);
  const geometry=new THREE.IcosahedronGeometry(.11,1),meshes=[];
  for(let i=0;i<4;i++) {
    const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:i%2?'#FF0000':'#00FF00',transparent:true,opacity:.2+i*.15}));
    mesh.position.set(i,.5,-i*2);mesh.frustumCulled=false;group.add(mesh);meshes.push(mesh);
  }
  batch.add(group);batch.sync(camera);const bucket=[...batch.buckets.values()][0];
  assert.equal(bucket.mesh.count,4);assert.equal(bucket.mesh.geometry.attributes.position.count,geometry.attributes.position.count);
  assert.deepEqual([...bucket.mesh.geometry.index?.array || []],[...geometry.index?.array || []]);
  for(let i=0;i<4;i++) {
    const source=bucket.items[i].node,matrix=new THREE.Matrix4();bucket.mesh.getMatrixAt(i,matrix);matrix.premultiply(bucket.mesh.matrixWorld);
    assert.ok(matrix.elements.every((x,j)=>Math.abs(x-source.matrixWorld.elements[j])<1e-6));
    const rgba=bucket.mesh.geometry.attributes.effectTint;
    assert.ok(Math.abs(rgba.getX(i)-source.material.color.r)<1e-6);assert.ok(Math.abs(rgba.getY(i)-source.material.color.g)<1e-6);
    assert.ok(Math.abs(rgba.getW(i)-source.material.opacity)<1e-6);
    if(i) assert.ok(bucket.items[i-1].depth<=bucket.items[i].depth);
  }
  group.visible=false;batch.sync(camera);assert.equal(bucket.mesh.count,0);
  disposeBranch(scene);
});

test('sprite batches preserve texture, blending, centre and rotation, with camera-facing projection in both render passes',()=>{
  const scene=new THREE.Scene(),batch=new EffectBatches(scene),camera=new THREE.PerspectiveCamera(),map=new THREE.Texture();
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map,blending:THREE.AdditiveBlending,depthWrite:false,opacity:.42,rotation:.3,toneMapped:false}));
  sprite.center.set(.2,.7);sprite.scale.set(2,3,1);sprite.position.set(1,4,-10);batch.add(sprite);batch.sync(camera);
  const bucket=[...batch.buckets.values()][0],traits=bucket.mesh.geometry.attributes.effectSprite;
  assert.equal(bucket.material.map,map);assert.equal(bucket.material.blending,THREE.AdditiveBlending);
  assert.equal(bucket.material.depthWrite,false);assert.equal(bucket.material.toneMapped,false);
  assert.ok(Math.abs(traits.getX(0)-.2)<1e-6 && Math.abs(traits.getY(0)-.7)<1e-6 && Math.abs(traits.getZ(0)-.3)<1e-6);
  const shader={vertexShader:THREE.ShaderLib.basic.vertexShader,fragmentShader:THREE.ShaderLib.basic.fragmentShader};
  bucket.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/modelViewMatrix \* instanceMatrix/);assert.match(shader.vertexShader,/mvPosition.xy \+=/);
  assert.match(shader.fragmentShader,/diffuseColor \*= vEffectTint/);
  batch.setEnabled(false);assert.equal(batch.sources.parent,scene);assert.equal(batch.root.visible,false);
  batch.setEnabled(true);assert.equal(batch.sources.parent,null);assert.equal(batch.root.visible,true);
  disposeBranch(scene);
});

test('buffer growth releases old GPU attributes, reused frames retain buffers and shutdown releases shared batch resources once',()=>{
  const scene=new THREE.Scene(),batch=new EffectBatches(scene),camera=new THREE.PerspectiveCamera();
  const geometry=new THREE.BoxGeometry(),material=new THREE.MeshBasicMaterial();let geoDisposed=0,matDisposed=0;
  geometry.addEventListener('dispose',()=>geoDisposed++);material.addEventListener('dispose',()=>matDisposed++);
  for(let i=0;i<8;i++) batch.add(new THREE.Mesh(geometry,material));batch.sync(camera);
  const bucket=[...batch.buckets.values()][0],old=bucket.mesh;let bufferDisposed=0,instanceDisposed=0;
  old.geometry.addEventListener('dispose',()=>bufferDisposed++);old.addEventListener('dispose',()=>instanceDisposed++);
  for(let i=0;i<80;i++) batch.add(new THREE.Mesh(geometry,material));batch.sync(camera);
  assert.equal(bufferDisposed,1);assert.equal(instanceDisposed,1);assert.equal(bucket.mesh.count,88);
  const grown=bucket.mesh;batch.sync(camera);assert.equal(bucket.mesh,grown);
  let batchMaterialDisposed=0;bucket.material.addEventListener('dispose',()=>batchMaterialDisposed++);
  disposeBranch(scene);assert.equal(geoDisposed,1);assert.equal(matDisposed,1);assert.equal(batchMaterialDisposed,1);
});

test('pooled skill shots move between atlas cells and normal fallback without duplicate or stale instances',()=>{
  installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});
  try {
    app.camera.position.set(0,5,-12);app.camera.lookAt(0,1,8);
    const b=app.bullets.spawn({x:0,y:1,z:5,shotStyle:'frost'});app.effectBatches.sync(app.camera);
    assert.equal(app.effectBatches.stats.items,1);assert.equal(app.effectBatches.stats.draws,2);
    app.bullets.clear();const reused=app.bullets.spawn({x:0,y:1,z:5,shotStyle:'fire'});assert.equal(reused,b);
    app.effectBatches.sync(app.camera);assert.equal(app.effectBatches.stats.items,1);
    const visible=app.effectBatches.main.root.children.filter(m=>m.visible);assert.equal(visible.length,1);
    assert.deepEqual([...visible[0].geometry.attributes.uv.array],[...reused.element.geometry.attributes.uv.array]);
    app.bullets.clear();app.bullets.spawn({x:0,y:1,z:5});app.effectBatches.sync(app.camera);
    assert.equal(app.effectBatches.stats.items,3);assert.equal(app.effectBatches.stats.draws,3);
  } finally {app.destroy();}
});

test('main and reflection passes cull and sort separately without overwriting the main instance buffer',()=>{
  const scene=new THREE.Scene(),batch=new EffectBatches(scene),camera=new THREE.PerspectiveCamera(50,1,.1,50);
  const reflected=new THREE.PerspectiveCamera(50,1,.1,50);reflected.rotation.y=Math.PI;
  const geometry=new THREE.BoxGeometry(),material=new THREE.MeshBasicMaterial({transparent:true});
  for(const z of [-8,-12,8,12]) {const mesh=new THREE.Mesh(geometry,material);mesh.position.z=z;batch.add(mesh);}
  scene.onBeforeRender({},scene,camera,null);
  assert.deepEqual(batch.main.stats,{items:2,draws:1});
  const main=[...batch.buckets.values()][0].mesh,buffer=[...main.instanceMatrix.array];
  scene.onBeforeRender({},scene,reflected,null);
  assert.deepEqual(batch.reflection.stats,{items:2,draws:1});assert.equal(batch.main.root.visible,false);
  assert.deepEqual([...main.instanceMatrix.array],buffer,'reflection never overwrites main-pass matrices');
  const other=[...batch.reflection.buckets.values()][0];assert.ok(other.items.every(item=>item.node.position.z>0));
  scene.onAfterRender({},scene,reflected);assert.equal(batch.main.root.visible,true);assert.equal(batch.reflection.root.visible,false);
  scene.onAfterRender({},scene,camera);disposeBranch(scene);
});
