import { THREE } from '../engine/three.js';
import {WATERWAYS,WATER_LEVEL} from '../data/waterways.js';
import {waterHeight} from '../rendering/water-motion.js';

// The camera only controls visibility. Pose and wake both follow this same velocity.
function updateVesselPose(boat,time,profile=WATERWAYS.harbor) {
  const heading=Math.hypot(boat.velocity.x,boat.velocity.z)>.001
    ? Math.atan2(boat.velocity.x,boat.velocity.z) : (boat.heading || 0);
  boat.heading = heading;
  const forwardX = Math.sin(heading), forwardZ = Math.cos(heading);
  const sideX = Math.cos(heading), sideZ = -Math.sin(heading);
  const halfLength = boat.length * 0.35, halfBeam = boat.beam * 0.3;
  const front=waterHeight(boat.x+forwardX*halfLength,boat.z+forwardZ*halfLength,time,profile);
  const back=waterHeight(boat.x-forwardX*halfLength,boat.z-forwardZ*halfLength,time,profile);
  const right=waterHeight(boat.x+sideX*halfBeam,boat.z+sideZ*halfBeam,time,profile);
  const left=waterHeight(boat.x-sideX*halfBeam,boat.z-sideZ*halfBeam,time,profile);
  const pitch = THREE.MathUtils.clamp(-Math.atan2(front - back,halfLength * 2),-0.035,0.035);
  const roll = THREE.MathUtils.clamp(Math.atan2(right - left,halfBeam * 2),-0.035,0.035);
  boat.group.position.set(boat.x,WATER_LEVEL+waterHeight(boat.x,boat.z,time,profile),boat.z);
  boat.group.rotation.set(pitch,heading,roll,'YXZ');
  const relativeZ=boat.velocity.z-profile.current,speed=Math.hypot(boat.velocity.x,relativeZ);
  const wakeHeading=speed>.001?Math.atan2(boat.velocity.x,relativeZ):heading;
  const thrust=THREE.MathUtils.smoothstep(speed,.4,4.3);
  boat.wakeStrength=thrust;
  if(boat.wakeFlow) boat.wakeFlow.value=speed;
  const lengthScale=.61+.39*thrust;
  const trail=(boat.wakeLength || boat.length*1.65)*lengthScale*.5-.45;
  boat.wake.position.set(boat.x-forwardX*boat.length*.5-Math.sin(wakeHeading)*trail,
    WATER_LEVEL+.036,boat.z-forwardZ*boat.length*.5-Math.cos(wakeHeading)*trail);
  boat.wake.rotation.set(0,wakeHeading,0);
  boat.wake.scale.set(.76+.24*thrust,1,lengthScale);
}

export { updateVesselPose };
