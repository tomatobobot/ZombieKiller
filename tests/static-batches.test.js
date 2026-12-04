import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THREE } from '../src/engine/three.js';
import { batchStaticMeshes } from '../src/rendering/static-batches.js';
import { disposeBranch } from '../src/rendering/dispose.js';

test('static fixture batches preserve world bounds, UVs, material and shadow flags within 64m chunks',()=>{
  const root=new THREE.Group(),material=new THREE.MeshStandardMaterial(),geometry=new THREE.BoxGeometry(1,2,3);
  for(let i=0;i<12;i++) {const mesh=new THREE.Mesh(geometry,material);mesh.position.set(i%2*4,1,i*8);mesh.rotation.y=i*.2;mesh.castShadow=true;root.add(mesh);}
  const before=new THREE.Box3().setFromObject(root);let disposed=0;
  geometry.addEventListener('dispose',()=>disposed++);
  batchStaticMeshes(root);
  assert.equal(root.children.length,2);assert.equal(disposed,1);
  const after=new THREE.Box3().setFromObject(root);
  assert.ok(before.min.distanceTo(after.min)<.00001 && before.max.distanceTo(after.max)<.00001);
  assert.ok(root.children.every(mesh=>mesh.material===material && mesh.castShadow && mesh.geometry.attributes.uv));
  disposeBranch(root);assert.equal(root.children.length,0);
});

test('animated, shared and transparent fixtures stay independent; retained geometry is not disposed early',()=>{
  const root=new THREE.Group(),geometry=new THREE.BoxGeometry(),material=new THREE.MeshBasicMaterial();
  const meshes=Array.from({length:6},(_,i)=>{const mesh=new THREE.Mesh(geometry,material);mesh.position.z=i;root.add(mesh);return mesh;});
  const glass=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({transparent:true,opacity:.4}));root.add(glass);
  let disposed=0;geometry.addEventListener('dispose',()=>disposed++);
  batchStaticMeshes(root,[meshes[0]]);
  assert.equal(root.children.includes(meshes[0]),true);assert.equal(root.children.includes(glass),true);assert.equal(disposed,0);
  assert.equal(root.children.length,3);disposeBranch(root);assert.equal(disposed,1);
});
