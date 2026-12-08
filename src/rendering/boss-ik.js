import {THREE} from '../engine/three.js';
const down=new THREE.Vector3(0,-1,0),dir=new THREE.Vector3(),bend=new THREE.Vector3(),elbow=new THREE.Vector3(),unit=new THREE.Vector3(),q=new THREE.Quaternion();

// Two-bone IK in the common parent space. Rigid parts overlap at the joints;
// hands reach their authored targets and supporting feet remain planted.
function solveBossLimb(upper,lower,target,pole,lengthA,lengthB) {
  dir.copy(target).sub(upper.position);
  const distance=THREE.MathUtils.clamp(dir.length(),.08,lengthA+lengthB-.002);dir.normalize();
  bend.copy(pole).addScaledVector(dir,-pole.dot(dir));
  if(bend.lengthSq()<1e-7) bend.set(0,0,1).addScaledVector(dir,-dir.z);
  bend.normalize();
  const reach=(distance*distance+lengthA*lengthA-lengthB*lengthB)/(2*distance);
  elbow.copy(dir).multiplyScalar(reach).addScaledVector(bend,Math.sqrt(Math.max(0,lengthA*lengthA-reach*reach)));
  upper.quaternion.setFromUnitVectors(down,unit.copy(elbow).normalize());
  dir.copy(target).sub(upper.position).sub(elbow).normalize();
  q.setFromUnitVectors(down,dir);lower.quaternion.copy(upper.quaternion).invert().multiply(q);
}
export {solveBossLimb};
