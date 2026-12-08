import {THREE} from '../engine/three.js';

// Fixed scenery gets local bounds, so Three can cull it independently in the
// main, reflection and shadow cameras without touching its instance data.
function addStaticInstanceChunks(root,name,geometry,material,total,place) {
  const transform=new THREE.Object3D(),chunkSize=8;
  for(let start=0;start<total;start+=chunkSize) {
    const count=Math.min(total-start,chunkSize),mesh=new THREE.InstancedMesh(geometry,material,count);
    mesh.name=name;
    mesh.userData.dispose=()=>mesh.dispose();
    for(let i=0;i<count;i++) {
      place(transform,start+i);
      transform.updateMatrix();
      mesh.setMatrixAt(i,transform.matrix);
    }
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
}

export {addStaticInstanceChunks};
