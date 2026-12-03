import { THREE } from '../engine/three.js';
import { waveHeight } from '../rendering/river-shader.js';

// The camera only controls visibility. Pose and wake both follow this same velocity.
function updateVesselPose(boat, time) {
  const heading = Math.atan2(boat.velocity.x,boat.velocity.z);
  boat.heading = heading;
  const forwardX = Math.sin(heading), forwardZ = Math.cos(heading);
  const sideX = Math.cos(heading), sideZ = -Math.sin(heading);
  const halfLength = boat.length * 0.35, halfBeam = boat.beam * 0.3;
  const front = waveHeight(boat.x + forwardX * halfLength,boat.z + forwardZ * halfLength,time);
  const back = waveHeight(boat.x - forwardX * halfLength,boat.z - forwardZ * halfLength,time);
  const right = waveHeight(boat.x + sideX * halfBeam,boat.z + sideZ * halfBeam,time);
  const left = waveHeight(boat.x - sideX * halfBeam,boat.z - sideZ * halfBeam,time);
  const pitch = THREE.MathUtils.clamp(-Math.atan2(front - back,halfLength * 2),-0.035,0.035);
  const roll = THREE.MathUtils.clamp(Math.atan2(right - left,halfBeam * 2),-0.035,0.035);
  boat.group.position.set(boat.x,-6.5 + waveHeight(boat.x,boat.z,time),boat.z);
  boat.group.rotation.set(pitch,heading,roll,'YXZ');
  const trailDistance = boat.length / 2 + boat.length * 1.65 * 0.35;
  boat.wake.position.set(boat.x - forwardX * trailDistance,-6.34,boat.z - forwardZ * trailDistance);
  boat.wake.rotation.set(Math.PI / 2,0,heading);
}

export { updateVesselPose };
