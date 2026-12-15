import {THREE} from '../engine/three.js';

// Only maps assigned by this module may be replaced on a cached surface.
const sceneMaps=new WeakMap();
function bindMaterialEnvironment(root,texture) {
  if(!texture) return;
  root.traverse(node=>{
    const materials=Array.isArray(node.material)?node.material:node.material?[node.material]:[];
    for(const material of materials) {
      if(!material.isMeshStandardMaterial || material.envMap===texture) continue;
      if(material.envMap && sceneMaps.get(material)!==material.envMap) continue;
      material.envMap=texture;
      sceneMaps.set(material,texture);
      material.needsUpdate=true;
    }
  });
}

// Bake the sky, horizon, reflected ground and key light once on a change of
// weather. Vertex colours avoid an additional background image or canvas.
function bakeEnvironment(renderer,top,horizon,look,sun,direction) {
  const scene=new THREE.Scene();
  const dome=new THREE.SphereGeometry(20,24,32);
  const positions=dome.attributes.position;
  const colors=new THREE.BufferAttribute(new Float32Array(positions.count*3),3);
  const ground=new THREE.Color(look.ground),sky=new THREE.Color(top).lerp(new THREE.Color(look.sky),.32);
  const haze=new THREE.Color(horizon),color=new THREE.Color();
  for(let i=0;i<positions.count;i++) {
    const y=positions.getY(i)/20;
    color.copy(haze).lerp(y<0?ground:sky,THREE.MathUtils.smoothstep(Math.abs(y),0,y<0?.28:.8));
    colors.setXYZ(i,color.r,color.g,color.b);
  }
  dome.setAttribute('color',colors);
  scene.add(new THREE.Mesh(dome,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide})));
  if(!look.overcast) {
    const disc=new THREE.Mesh(new THREE.SphereGeometry(.8,12,8),
      new THREE.MeshBasicMaterial({color:sun.color.clone().multiplyScalar(5*look.sun)}));
    disc.position.copy(direction).multiplyScalar(14);
    scene.add(disc);
  }
  const generator=new THREE.PMREMGenerator(renderer);
  try {
    return generator.fromScene(scene,0);
  } finally {
    for(const mesh of scene.children) {mesh.geometry.dispose();mesh.material.dispose();}
    generator.dispose();
  }
}

export {bindMaterialEnvironment,bakeEnvironment};
