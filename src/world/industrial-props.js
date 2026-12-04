import { THREE } from '../engine/three.js';
import { texturedBox } from './architecture.js';

/** Bake all ribs/locking bars into three material groups, rather than one draw per fitting. */
function createContainerStack(library) {
  const rust=library.structure(2),blue=library.structure(1,'#a0b8ae'),steel=library.structure(1,'#c4c9bd');
  const parts=new Map();
  function box(w,h,d,x,y,z,material) {
    const mesh=texturedBox(w,h,d,material,x,y,z,3);mesh.updateMatrix();mesh.geometry.applyMatrix4(mesh.matrix);
    if(!parts.has(material)) parts.set(material,[]);parts.get(material).push(mesh.geometry);
  }
  for(const [level,material] of [[0,rust],[1,blue]]) {
    const x=level*.22,z=-level*.18,y=level*2.28;
    box(3.9,2.25,3.2,x,y+1.125,z,material);
    box(3.98,.09,3.28,x,y+.07,z,steel);box(3.98,.09,3.28,x,y+2.19,z,steel);
    for(const side of [-1,1]) {
      for(let i=0;i<9;i++) box(.035,2.04,.06,x+side*1.965,y+1.125,z-1.45+i*.36,material);
      for(const dx of [-.85,.85]) box(.05,2.02,.055,x+dx,y+1.125,z+side*1.63,steel);
      box(.035,2.02,.055,x,y+1.125,z+side*1.63,steel);
    }
  }
  const groups=[],materials=[];
  for(const [material,geometries] of parts) {
    groups.push(THREE.mergeBufferGeometries(geometries,false));materials.push(material);geometries.forEach(g=>g.dispose());
  }
  const geometry=THREE.mergeBufferGeometries(groups,true);groups.forEach(g=>g.dispose());
  geometry.computeBoundingSphere();
  const mesh=new THREE.Mesh(geometry,materials);mesh.name='实体集装箱';mesh.receiveShadow=true;
  return mesh;
}
export { createContainerStack };
