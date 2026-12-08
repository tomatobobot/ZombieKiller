import {THREE} from '../engine/three.js';
import {getSharedGeos} from './entity-resources.js';

const artCells={spit:4,frost:0,ember:1,mortar:1,leech:8,disrupt:3,hail:0,venom:4,arc:3,sabotage:7,gravityTrap:8};
const tangent=new THREE.Vector3();
const arcHeight=(t,cast)=>THREE.MathUtils.lerp(cast.startY ?? 1.2,cast.endY ?? 1.2,t)+Math.sin(t*Math.PI)*(cast.arcHeight ?? 3.5);
function createEnemyProjectile(game,kind,color,cell=artCells[kind] ?? 3,atlas=game.skillFxArt) {
  const root=new THREE.Group(),core=new THREE.Mesh(getSharedGeos().particleSphere,new THREE.MeshBasicMaterial({color,toneMapped:false}));core.scale.setScalar(.24/.11);
  const figure=atlas.mesh(cell,true);
  figure.material.color.set(atlas===game.bossFxArt?'#FFFFFF':color);figure.scale.set(.78,1.35,1);figure.visible=atlas.ready;core.visible=!figure.visible;
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3));
  const trail=new THREE.Line(geometry,new THREE.LineBasicMaterial({color,transparent:true,opacity:.6,depthWrite:false,toneMapped:false}));
  root.add(core,figure);root.userData={core,figure,trail,atlas};return root;
}
function updateEnemyProjectile(game,cast,progress) {
  const {projectile,startX,startZ,x,z}=cast,{core,figure,trail}=projectile.userData;
  projectile.position.set(startX+(x-startX)*progress,arcHeight(progress,cast),startZ+(z-startZ)*progress);
  figure.visible=projectile.userData.atlas.ready;core.visible=!figure.visible;
  figure.quaternion.copy(game.camera.quaternion);
  if(cast.boss) {
    tangent.set(x-startX,(cast.endY-cast.startY)+Math.cos(progress*Math.PI)*Math.PI*(cast.arcHeight || 0),z-startZ).transformDirection(game.camera.matrixWorldInverse);
    figure.rotateZ(Math.atan2(-tangent.x,tangent.y));
  } else figure.rotateZ(Math.atan2(x-startX,z-startZ));
  const tail=Math.max(0,progress-(cast.boss?(cast.trailLength || 1.4)/Math.max(1,Math.hypot(x-startX,z-startZ)):.14)),positions=trail.geometry.attributes.position;
  positions.setXYZ(0,startX+(x-startX)*tail,arcHeight(tail,cast),startZ+(z-startZ)*tail);
  positions.setXYZ(1,projectile.position.x,projectile.position.y,projectile.position.z);positions.needsUpdate=true;
  trail.geometry.computeBoundingSphere();
}
export {createEnemyProjectile,updateEnemyProjectile};
