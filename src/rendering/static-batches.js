import { THREE } from '../engine/three.js';

const _normMat = new THREE.Matrix3();
const _v = new THREE.Vector3();

function mergeDirect(meshes) {
  const first = meshes[0].geometry;
  const hasIndex = !!first.index;
  const attrNames = Object.keys(first.attributes);
  let totalVerts = 0, totalIndices = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry;
    totalVerts += g.attributes.position.count;
    if (hasIndex) totalIndices += g.index.count;
  }
  const merged = new THREE.BufferGeometry();
  const outAttrs = {};
  for (const name of attrNames) {
    const itemSize = first.attributes[name].itemSize;
    const arr = new Float32Array(totalVerts * itemSize);
    outAttrs[name] = { arr, itemSize, offset: 0 };
    merged.setAttribute(name, new THREE.BufferAttribute(arr, itemSize, first.attributes[name].normalized));
  }
  const outIndex = hasIndex ? (totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices)) : null;
  let vertBase = 0, idxOffset = 0;
  for (const mesh of meshes) {
    mesh.updateMatrix();
    const g = mesh.geometry, m = mesh.matrix, vCount = g.attributes.position.count;
    const e = m.elements;
    const posOut = outAttrs.position.arr, posIn = g.attributes.position;
    let pOff = vertBase * 3;
    for (let i = 0; i < vCount; i++) {
      const x = posIn.getX(i), y = posIn.getY(i), z = posIn.getZ(i);
      posOut[pOff++] = e[0]*x + e[4]*y + e[8]*z + e[12];
      posOut[pOff++] = e[1]*x + e[5]*y + e[9]*z + e[13];
      posOut[pOff++] = e[2]*x + e[6]*y + e[10]*z + e[14];
    }
    if (outAttrs.normal) {
      _normMat.getNormalMatrix(m);
      const ne = _normMat.elements, normOut = outAttrs.normal.arr, normIn = g.attributes.normal;
      let nOff = vertBase * 3;
      for (let i = 0; i < vCount; i++) {
        _v.set(normIn.getX(i), normIn.getY(i), normIn.getZ(i)).applyMatrix3(_normMat).normalize();
        normOut[nOff++] = _v.x; normOut[nOff++] = _v.y; normOut[nOff++] = _v.z;
      }
    }
    for (const name of attrNames) {
      if (name === 'position' || name === 'normal') continue;
      const dst = outAttrs[name], src = g.attributes[name];
      dst.arr.set(src.array, vertBase * dst.itemSize);
    }
    if (hasIndex) {
      const idxArr = g.index.array;
      for (let i = 0; i < idxArr.length; i++) outIndex[idxOffset++] = idxArr[i] + vertBase;
    }
    vertBase += vCount;
  }
  if (hasIndex) merged.setIndex(new THREE.BufferAttribute(outIndex, 1));
  return merged;
}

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
    const geometry=mergeDirect(meshes);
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
