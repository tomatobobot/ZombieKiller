import {THREE} from '../engine/three.js';

const artCells={spit:4,frost:0,ember:1,mortar:1,leech:8,disrupt:3,hail:0,venom:4,arc:3,sabotage:7,gravityTrap:8,icePin:0,relayJam:7,siegeShell:1};
const tangent=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
const cores={
  stone:new THREE.DodecahedronGeometry(.3,0).scale(1,.85,1.1),
  shell:new THREE.CapsuleGeometry(.13,.43,4,10),
  ice:new THREE.OctahedronGeometry(.2,0).scale(.9,2,.85),
  pulse:new THREE.IcosahedronGeometry(.19,1)
};
for(const geometry of Object.values(cores)) geometry.userData.shared=true;
const shellKinds=new Set(['ember','mortar','sabotage','relayJam','siegeShell']);
const iceKinds=new Set(['frost','hail','icePin']);
const arcHeight=(t,cast)=>THREE.MathUtils.lerp(cast.startY ?? 1.2,cast.endY ?? 1.2,t)+Math.sin(t*Math.PI)*(cast.arcHeight ?? 3.5);
function createEnemyProjectile(game,kind,color,cell=artCells[kind] ?? 3,atlas=game.skillFxArt) {
  const root=new THREE.Group();
  const shell=shellKinds.has(kind),ice=iceKinds.has(kind);
  const core=new THREE.Mesh(kind==='stone'?cores.stone:shell?cores.shell:ice?cores.ice:cores.pulse,new THREE.MeshStandardMaterial({
    color,roughness:shell?.42:.27,metalness:shell?.62:.18,emissive:color,emissiveIntensity:shell?.32:.64
  }));
  root.add(core);
  const figure=kind==='stone'?null:atlas.mesh(cell,true);
  if(figure) {
    figure.material.color.set(atlas===game.bossFxArt?'#FFFFFF':color);
    figure.material.opacity=shell?.28:.42;
    figure.scale.set(.78,1.35,1);figure.visible=atlas.ready;
    root.add(figure);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3));
  const trail=new THREE.Line(geometry,new THREE.LineBasicMaterial({color,transparent:true,opacity:.6,depthWrite:false,toneMapped:false}));
  root.userData={core,figure,trail,atlas};return root;
}
function updateEnemyProjectile(game,cast,progress) {
  const {projectile,startX,startZ,x,z}=cast,{core,figure,trail}=projectile.userData;
  projectile.position.set(startX+(x-startX)*progress,arcHeight(progress,cast),startZ+(z-startZ)*progress);
  tangent.set(x-startX,((cast.endY ?? 1.2)-(cast.startY ?? 1.2))+Math.cos(progress*Math.PI)*Math.PI*(cast.arcHeight ?? (cast.boss?0:3.5)),z-startZ);
  if(tangent.lengthSq()>1e-8) core.quaternion.setFromUnitVectors(up,tangent.normalize());
  if(figure) {
    figure.visible=projectile.userData.atlas.ready;
    figure.quaternion.copy(game.camera.quaternion);
    tangent.transformDirection(game.camera.matrixWorldInverse);
    figure.rotateZ(Math.atan2(-tangent.x,tangent.y));
  }
  const tail=Math.max(0,progress-(cast.boss?(cast.trailLength || 1.4)/Math.max(1,Math.hypot(x-startX,z-startZ)):.14)),positions=trail.geometry.attributes.position;
  positions.setXYZ(0,startX+(x-startX)*tail,arcHeight(tail,cast),startZ+(z-startZ)*tail);
  positions.setXYZ(1,projectile.position.x,projectile.position.y,projectile.position.z);positions.needsUpdate=true;
  trail.geometry.computeBoundingSphere();
}
export {createEnemyProjectile,updateEnemyProjectile};
