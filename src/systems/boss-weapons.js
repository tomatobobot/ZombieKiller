import {THREE} from '../engine/three.js';
import {BOSS_COMBAT,BOSS_DAMAGE,BOSS_WEAPONS} from '../data/bosses.js';
import {createEnemyProjectile,updateEnemyProjectile} from '../rendering/enemy-projectile.js';
import {Audio} from '../platform/audio.js';

function leadTargetZ(game,boss,duration) {
  const p=game.player,{arenaEntry,standOff,settleRate}=BOSS_COMBAT;
  const distance=boss.z-p.z,speed=Math.max(0,p.forwardSpeed || 0);
  if(distance<=standOff || (!game.inBossArena && speed===0)) return p.z;
  const approach=game.inBossArena?0:Math.max(0,(distance-arenaEntry)/speed);
  if(duration<=approach) return p.z+speed*duration;
  const startDist=game.inBossArena?distance:Math.min(distance,arenaEntry);
  return boss.z-standOff-(startDist-standOff)*Math.exp(-settleRate*(duration-approach));
}

function beginBossWeapon(system,boss) {
  const game=system.game,p=game.player,spec=BOSS_WEAPONS[boss.theme];
  if(!spec) return false;
  boss.strafeSpeed=0;
  const distance=Math.hypot(boss.x-p.x,boss.z-p.z),laneW=game.currentChapter.roadWidth/game.currentChapter.lanes;
  const flight=THREE.MathUtils.clamp(distance/BOSS_COMBAT.projectileSpeed,BOSS_COMBAT.minFlight,BOSS_COMBAT.maxFlight);
  const duration=BOSS_COMBAT.windup+flight,half=game.currentChapter.roadWidth/2-.8;
  // Lead follows the same approach/deceleration as gameplay, then stays locked.
  boss.art.begin('weapon',BOSS_COMBAT.windup);
  const origin=boss.art.origin('weapon');
  const doubleShot=game.currentChapter.lanes>=3 && (boss.hp<boss.maxHp*.5 || p.shield>=4);
  const offsets=doubleShot?[0,p.x>=0?-laneW:laneW]:[0];
  const shots=offsets.map((offset,i)=>{
    const delay=i*BOSS_COMBAT.shotDelay;
    const targetZ=leadTargetZ(game,boss,duration+delay);
    const projectile=createEnemyProjectile(game,spec.kind,spec.color,spec.cell,game.bossFxArt);
    projectile.userData.figure.scale.set(spec.kind==='frost' || spec.kind==='hail'?.48:.82,spec.kind==='frost' || spec.kind==='hail'?1.25:.95,1);
    projectile.name=`首领${spec.name}`;projectile.visible=false;projectile.userData.trail.visible=false;
    system.root.add(projectile,projectile.userData.trail);
    return {projectile,x:THREE.MathUtils.clamp(p.x+offset,-half,half),z:targetZ,
      startX:origin.x,startZ:origin.z,startY:origin.y,endY:.65,arcHeight:['frost','hail','arc'].includes(spec.kind)?0:spec.kind==='mortar'?2.6:1.2,boss:true,hand:boss.art.hand,delay};
  });
  const charge=game.bossFxArt.mesh(spec.cell,true);charge.name='首领武器蓄能';charge.scale.setScalar(.25);
  charge.position.set(origin.x,origin.y,origin.z);system.root.add(charge);
  system.phase={kind:'weapon',spec,hand:boss.art.hand,elapsed:0,duration:duration+shots[shots.length-1].delay,flight,shots,charge,markers:[],balls:[],fired:false};
  boss.attackState='aim';boss.attackProgress=0;boss.phaseLabel=spec.name;
  system.weaponNext=false;
  return true;
}

function updateBossWeapon(system,boss,phase) {
  const game=system.game,windup=BOSS_COMBAT.windup;
  if(phase.elapsed<windup) {
    boss.attackState='aim';boss.attackProgress=phase.elapsed/windup;
    phase.charge.quaternion.copy(game.camera.quaternion);
    const origin=boss.art.origin('weapon',phase.hand);phase.charge.position.set(origin.x,origin.y,origin.z);
    phase.charge.scale.setScalar(.15+boss.attackProgress*.25);
    phase.charge.material.opacity=.35+boss.attackProgress*.6;
    return;
  }
  if(!phase.fired) {
    phase.fired=true;system.remove(phase.charge);phase.charge=null;
    boss.attackState='recoil';boss.attackProgress=0;
    boss.art.release('weapon');
    Audio.playBossAttack(phase.spec.kind);
  }
  const progress=Math.min(1,(phase.elapsed-windup)/phase.flight);
  boss.attackProgress=progress;
  const radius=Math.min(1.15,game.currentChapter.roadWidth/game.currentChapter.lanes*.28),p=game.player;
  for(const shot of phase.shots) {
    if(shot.landed) continue;
    const local=phase.elapsed+1e-8>=windup+shot.delay+phase.flight?1:Math.max(0,Math.min(1,(phase.elapsed-windup-shot.delay)/phase.flight));
    if(phase.elapsed<windup+shot.delay) continue;
    if(!shot.launched) {
      shot.launched=true;const origin=boss.art.origin('weapon',phase.hand);shot.startX=origin.x;shot.startY=origin.y;shot.startZ=origin.z;
      game.vfx.burst(origin.x,origin.y,origin.z,phase.spec.color,5,2,.35);
      if(shot.delay) Audio.playBossAttack(phase.spec.kind);
    }
    shot.projectile.visible=true;shot.projectile.userData.trail.visible=true;
    updateEnemyProjectile(game,shot,local);
    if(local>=1) {
      shot.landed=true;game.vfx.burst(shot.x,.4,shot.z,phase.spec.color,8,4,.55);
      if(!phase.hit && p.y<1.3 && Math.hypot(p.x-shot.x,p.z-shot.z)<radius+p.getRadius()*.18) {
        phase.hit=Boolean(system.damage(2,phase.spec.name,BOSS_DAMAGE.weapon));
      }
      system.remove(shot.projectile.userData.trail);system.remove(shot.projectile);
    }
  }
  if(phase.elapsed<phase.duration) return;
  system.phase=null;system.cooldown=boss.enraged?BOSS_COMBAT.enragedWeaponRecovery:BOSS_COMBAT.weaponRecovery;
  boss.attackState='ready';boss.attackProgress=0;
}

export {beginBossWeapon,updateBossWeapon,leadTargetZ};
