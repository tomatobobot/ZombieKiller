import { THREE } from '../engine/three.js';

/** Batch bridge fixtures in short spatial chunks, retaining useful frustum culling. */
function batchStaticMeshes(root, excluded=[]) {
  const skip=new Set(excluded), buckets=new Map(), removed=new Set();
  for(const mesh of [...root.children]) {
    if(!mesh.isMesh || mesh.isInstancedMesh || mesh.children.length || skip.has(mesh)
      || !mesh.geometry || Array.isArray(mesh.material) || mesh.material.transparent || mesh.userData.dispose) continue;
    const geometry=mesh.geometry;
    const key=[Math.floor(mesh.position.z/64),mesh.material.uuid,mesh.castShadow,mesh.receiveShadow,
      !!geometry.index,Object.keys(geometry.attributes).sort().join(',')].join(':');
    if(!buckets.has(key)) buckets.set(key,[]);
    buckets.get(key).push(mesh);
  }
  for(const meshes of buckets.values()) {
    if(meshes.length<3) continue;
    const copies=meshes.map(mesh=>{mesh.updateMatrix();return mesh.geometry.clone().applyMatrix4(mesh.matrix);});
    const geometry=THREE.mergeBufferGeometries(copies,false);
    copies.forEach(copy=>copy.dispose());
    if(!geometry) continue;
    geometry.computeBoundingSphere();
    const batch=new THREE.Mesh(geometry,meshes[0].material);
    batch.name='桥梁设施批次';batch.castShadow=meshes[0].castShadow;batch.receiveShadow=meshes[0].receiveShadow;
    for(const mesh of meshes) {root.remove(mesh);removed.add(mesh.geometry);}
    root.add(batch);
  }
  // A geometry reused by an unbatched fixture must survive until level disposal.
  root.traverse(node=>removed.delete(node.geometry));
  for(const geometry of removed) if(!geometry.userData.shared) geometry.dispose();
}
export { batchStaticMeshes };
