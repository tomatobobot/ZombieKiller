import {THREE} from '../engine/three.js';

function createLaneWarning(zone,color) {
  const group=new THREE.Group();
  const fill=new THREE.Mesh(new THREE.PlaneGeometry(zone.width,zone.length),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.025,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false,depthTest:true,toneMapped:false}));
  fill.renderOrder=10;
  fill.rotation.x=-Math.PI/2;
  const edge=new THREE.LineSegments(new THREE.EdgesGeometry(fill.geometry),new THREE.LineBasicMaterial({color,transparent:true,opacity:.55,depthTest:true,depthWrite:false,toneMapped:false}));
  edge.renderOrder=11;
  edge.rotation.copy(fill.rotation);group.add(fill,edge);
  const borderMat=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.55,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false,toneMapped:false});
  for(const side of [-1,1]) {
    const rail=new THREE.Mesh(new THREE.PlaneGeometry(.07,zone.length),borderMat);
    rail.rotation.x=-Math.PI/2;rail.position.set(side*zone.width/2,.01,0);rail.renderOrder=11;
    const cap=new THREE.Mesh(new THREE.PlaneGeometry(zone.width,.07),borderMat);
    cap.rotation.x=-Math.PI/2;cap.position.set(0,.01,side*zone.length/2);cap.renderOrder=11;
    group.add(rail,cap);
  }
  group.position.set(zone.x,.085,zone.z);
  return group;
}

export {createLaneWarning};
