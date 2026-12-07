import {THREE} from '../engine/three.js';
import {getSharedGeos} from './entity-resources.js';

const artCells={spit:4,frost:0,ember:1,mortar:1,leech:8,disrupt:3,hail:0,venom:4,arc:3,sabotage:7,gravityTrap:8};
const arcHeight=(t,cast)=>THREE.MathUtils.lerp(cast.startY ?? 1.2,cast.endY ?? 1.2,t)+Math.sin(t*Math.PI)*(cast.arcHeight ?? 3.5);
function createEnemyProjectile(game,kind,color,cell=artCells[kind] ?? 3) {
  const root=new THREE.Group(),core=new THREE.Mesh(getSharedGeos().particleSphere,new THREE.MeshBasicMaterial({color,toneMapped:false}));core.scale.setScalar(.24/.11);
  const figure=game.skillFxArt.mesh(cell,true);
  figure.material.color.set(color);figure.scale.set(.78,1.35,1);figure.visible=game.skillFxArt.ready;core.visible=!figure.visible;
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3));
  const trail=new THREE.Line(geometry,new THREE.LineBasicMaterial({color,transparent:true,opacity:.6,depthWrite:false,toneMapped:false}));
  root.add(core,figure);root.userData={core,figure,trail};return root;
}
function updateEnemyProjectile(game,cast,progress) {
  const {projectile,startX,startZ,x,z}=cast,{core,figure,trail}=projectile.userData;
  projectile.position.set(startX+(x-startX)*progress,arcHeight(progress,cast),startZ+(z-startZ)*progress);
  figure.visible=game.skillFxArt.ready;core.visible=!figure.visible;
  figure.quaternion.copy(game.camera.quaternion);figure.rotateZ(Math.atan2(x-startX,z-startZ));
  const tail=Math.max(0,progress-.14),positions=trail.geometry.attributes.position;
  positions.setXYZ(0,startX+(x-startX)*tail,arcHeight(tail,cast),startZ+(z-startZ)*tail);
  positions.setXYZ(1,projectile.position.x,projectile.position.y,projectile.position.z);positions.needsUpdate=true;
  trail.geometry.computeBoundingSphere();
}
export {createEnemyProjectile,updateEnemyProjectile};
