import {THREE} from '../engine/three.js';

// Keep baked skin and clothing detail. Only neutral frames take the ambient
// cast, leaving damage, armour and other gameplay colours intact.
function characterLight(look,sun,direction) {
  const light=new THREE.Color(look.sky).lerp(sun.color,look.overcast?.12:.48);
  const tint=new THREE.Color(0xffffff).lerp(light,look.overcast?.39:.32);
  const reach=Math.min(1.6,Math.hypot(direction.x,direction.z)/direction.y);
  return {tint,angle:Math.atan2(-direction.x,-direction.z),stretch:reach*(look.overcast?.055:.33)};
}

function orientFootprint(shadow,light,size,yaw=0) {
  if(!light) return;
  const angle=light.angle-yaw;
  const offset=size*light.stretch*.35;
  if(shadow.rotation.order!=='YXZ' || shadow.rotation.y!==angle) shadow.rotation.set(-Math.PI/2,angle,0,'YXZ');
  shadow.position.x=Math.sin(angle)*offset;
  shadow.position.z=Math.cos(angle)*offset;
  shadow.scale.set(size*.92,size*(1+light.stretch),1);
}

export {characterLight,orientFootprint};
