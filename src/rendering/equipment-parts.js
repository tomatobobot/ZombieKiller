import {THREE} from '../engine/three.js';
import {mergeColoredParts} from './landmark-geometry.js';

function box(size,position,color) {
  return {geometry:new THREE.BoxGeometry(...size),position,color};
}

function cylinder(top,bottom,height,position,color,axis='y',sides=10) {
  const geometry=new THREE.CylinderGeometry(top,bottom,height,sides);
  if(axis==='x') geometry.rotateZ(Math.PI/2);
  if(axis==='z') geometry.rotateX(Math.PI/2);
  return {geometry,position,color};
}

function beveledBlock(width,depth,height,bevel,position,color) {
  const x=width/2-bevel,z=depth/2-bevel,shape=new THREE.Shape();
  shape.moveTo(-x,-z);shape.lineTo(x,-z);shape.lineTo(x,z);shape.lineTo(-x,z);shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{
    depth:height-2*bevel,steps:1,curveSegments:1,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1
  });
  geometry.translate(0,0,-(height-2*bevel)/2).rotateX(-Math.PI/2);
  return {geometry,position,color};
}

function equipmentMesh(surfaces,name,parts,{roughness=.72,metalness=.2,cell=1,tint='#FFFFFF'}={}) {
  const assemble=()=>{
    const geometry=mergeColoredParts(parts());
    geometry.computeBoundingBox();
    return geometry;
  };
  const geometry=surfaces?surfaces.geometry(name,assemble):assemble();
  const tile=surfaces?.tile('infrastructure_surfaces_v1',cell) ?? null;
  const material=new THREE.MeshStandardMaterial({
    color:tint,vertexColors:true,map:tile,bumpMap:tile,bumpScale:.014,roughness,metalness,envMapIntensity:.28
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;mesh.receiveShadow=true;
  return mesh;
}

export {box,cylinder,beveledBlock,equipmentMesh};
