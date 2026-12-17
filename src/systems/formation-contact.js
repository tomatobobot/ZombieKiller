import {contactDistanceSquared,sweptHitTime} from '../core/swept-hit.js';

// Both endpoints are relative to the hazard, so moving machinery and steering
// are evaluated at the same instant. Soldier offsets are local to the squad.
const BODY_RADIUS=.26;
function formationHitTime(player,ax,az,bx,bz,halfWidth,halfLength,margin=BODY_RADIUS) {
  let first=Infinity;
  for(const {position:u} of player.visualUnits) {
    first=Math.min(first,sweptHitTime(ax+u.x,az+u.z,bx+u.x,bz+u.z,0,0,
      halfWidth+margin,halfLength+margin));
    if(first===0) break;
  }
  return first;
}

function formationHitsDisc(player,ax,az,bx,bz,radius) {
  const limit=(radius+BODY_RADIUS)**2;
  for(const {position:u} of player.visualUnits) {
    if(contactDistanceSquared(ax+u.x,az+u.z,bx+u.x,bz+u.z)<=limit) return true;
  }
  return false;
}

export {BODY_RADIUS,formationHitTime,formationHitsDisc};
