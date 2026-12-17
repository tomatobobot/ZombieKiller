import {sweptHitTime,sweptHit} from '../core/swept-hit.js';
import {obstacleAt} from '../data/crossings.js';
import {Audio} from '../platform/audio.js';

// Use the same moving footprint as the rendered train. Clip the sweep to the
// time the train is visible, including a frame that straddles either boundary.
function trainSweep(plan,previousZ,z) {
  if(plan?.kind!=='rail') return null;
  const first=plan.z-plan.lead-6,last=plan.z+10;
  if(previousZ>last || z<first) return null;
  const start=Math.max(first,previousZ),end=Math.min(last,z);
  const a=obstacleAt(plan,start),b=obstacleAt(plan,end);
  return {x:plan.x,from:a.z,to:b.z,halfWidth:a.width/2,halfLength:a.length/2};
}

function crushEnemy(game,train,enemy,oldX,oldZ) {
  if(enemy.isBoss || enemy.dead) return;
  const width=train.halfWidth+enemy.radius*.65;
  if(!sweptHit(oldX-train.x,oldZ-train.from,enemy.x-train.x,enemy.z-train.to,
    0,0,width,train.halfLength+enemy.radius*.65)) return;
  game.vfx.burst(enemy.x,.6,enemy.z,'#ffbf53',7,5,.5);
  // Credit kills through the normal system, including elites and chain rewards.
  game.combat.damageEnemy(enemy,enemy.hp+enemy.armor+1);
}

function trainContact(train,p,previousX,previousZ) {
  const dx=previousX-train.x,dz=previousZ-train.from;
  const x=p.x-train.x,z=p.z-train.to;
  // The leading edge of either formation can reach the nose before its center.
  const body=.26;
  let first=Infinity;
  for(const {position:u} of p.visualUnits) {
    first=Math.min(first,sweptHitTime(dx+u.x,dz+u.z,x+u.x,z+u.z,0,0,
      train.halfWidth+body,train.halfLength+body));
  }
  if(!Number.isFinite(first)) return null;
  const offset=dx+(x-dx)*first;
  const frontal=Math.abs(offset)<=train.halfWidth && dz<=-train.halfLength+body;
  if(frontal) return {frontal,damage:Math.max(3,Math.ceil(p.count*.30))};
  // Grade glancing blows by how many soldiers are inside the train's lane.
  let exposed=0;
  for(const {position:u} of p.visualUnits) {
    if(Math.abs(offset+u.x)<=train.halfWidth+body) exposed++;
  }
  return {frontal,damage:Math.min(3,Math.max(1,Math.ceil(exposed/3)))};
}

function trainImpact(g,train,contact) {
  const p=g.player,{frontal,damage}=contact;
  const result=g.interactions.damagePlayer(damage,frontal?'高铁正撞':'高铁擦碰',{rail:true});
  if(result==='dodge') return;
  const x=Math.max(train.x-train.halfWidth,Math.min(train.x+train.halfWidth,p.x));
  g.vfx.burst(x,.8,p.z,'#ffb434',frontal?28:14,8,.8);
  g.vfx.burst(x,.55,p.z,'#fff1ae',12,6,.6);
  g.vfx.shockwave(x,.15,p.z,'#ffac55',frontal?3:1.8,.32);
  g.world.shake(frontal?.48:.29,frontal?.36:.22);
  Audio.playRailImpact();
  if(result===true) p.recoilFromTrain(train.x,frontal);
}
export {trainSweep,crushEnemy,trainContact,trainImpact};
