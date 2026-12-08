import {THREE} from '../engine/three.js';
import {getSharedGeos} from './entity-resources.js';

const frames=new Map();
const materials={
  pillar:new THREE.MeshStandardMaterial({color:'#DCE6F8',metalness:.65,roughness:.25}),
  light:new THREE.MeshBasicMaterial({color:'#0BF8FE'}),
  shaft:new THREE.MeshStandardMaterial({color:'#C4D1E6',metalness:.78,roughness:.22}),
  head:new THREE.MeshStandardMaterial({color:'#FFD23F',metalness:.58,roughness:.25})
};
for(const material of Object.values(materials)) material.userData.shared=true;

function weld(parts) {
  const geometry=THREE.mergeGeometries(parts);
  for(const part of parts) part.dispose();
  geometry.userData.shared=true;
  return geometry;
}

function gateFrame(width,height) {
  const key=width+':'+height;
  let frame=frames.get(key);
  if(!frame) {
    const geos=getSharedGeos(),pillars=[],lights=[];
    for(const side of [-1,1]) {
      const x=side*width/2;
      pillars.push(geos.pillarCyl.clone().scale(1,height/3,1).translate(x,height/2,0));
      lights.push(geos.pillarCap.clone().translate(x,height,0));
    }
    pillars.push(new THREE.CapsuleGeometry(.11,Math.max(.5,width-.1),6,12).rotateZ(Math.PI/2).translate(0,height,0));
    frame={body:weld(pillars),lights:weld(lights)};
    frames.set(key,frame);
  }
  return [new THREE.Mesh(frame.body,materials.pillar),new THREE.Mesh(frame.lights,materials.light)];
}

let screwGeometry;
function gateScrew() {
  const geos=getSharedGeos();
  if(!screwGeometry) {
    const parts=[geos.screwShaft.clone().rotateX(Math.PI/2)];
    for(let z=-.3;z<=.3;z+=.15) parts.push(geos.screwThread.clone().translate(0,0,z));
    screwGeometry=weld(parts);
  }
  const root=new THREE.Group();
  root.position.set(0,.45,-.35);
  const head=new THREE.Mesh(geos.screwHead,materials.head);
  head.rotation.x=Math.PI/2;
  head.position.z=-.48;
  root.add(new THREE.Mesh(screwGeometry,materials.shaft),head);
  return {root,head};
}

export {gateFrame,gateScrew};
