import {THREE} from '../engine/three.js';

/** Reposition between attacks without shifting the arena or a committed aim. */
function repositionBoss(boss,chapter,dt) {
  const limit=Math.max(0,chapter.roadWidth/2-boss.radius-.45);
  if(dt<=0 || !limit) {boss.strafeSpeed=0;return;}
  const side=boss.patrolSide || 1,target=side*limit;
  const speed=(boss.theme==='toxic_swamp'?1.8:1.35)*Math.max(.35,boss.slowFactor);
  const acceleration=10,desired=Math.sign(target-boss.x)*Math.min(speed,Math.sqrt(2*acceleration*Math.abs(target-boss.x)));
  boss.strafeSpeed=THREE.MathUtils.clamp(desired,(boss.strafeSpeed || 0)-acceleration*dt,(boss.strafeSpeed || 0)+acceleration*dt);
  const step=THREE.MathUtils.clamp(boss.strafeSpeed*dt,-Math.abs(target-boss.x),Math.abs(target-boss.x));
  boss.x=THREE.MathUtils.clamp(boss.x+step,-limit,limit);
  boss.strafeSpeed=step/dt;
  if(Math.abs(boss.x-target)<.01) boss.patrolSide=-side;
  boss.group.position.set(boss.x,0,boss.z);
}

export {repositionBoss};
