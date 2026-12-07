import {THREE} from '../engine/three.js';
import {BOSS_COMBAT,BOSS_WEAPONS} from '../data/bosses.js';
import {createEnemyProjectile,updateEnemyProjectile} from '../rendering/enemy-projectile.js';
import {Audio} from '../platform/audio.js';

function leadTargetZ(game,boss,duration) {
  const p=game.player,{arenaEntry,standOff,settleRate}=BOSS_COMBAT;
  const distance=boss.z-p.z,speed=Math.max(0,p.forwardSpeed || 0);
  if(distance<=standOff || speed===0) return p.z;
  const approach=game.inBossArena?0:Math.max(0,(distance-arenaEntry)/speed);
  if(duration<=approach) return p.z+speed*duration;
  return boss.z-standOff-(Math.min(distance,arenaEntry)-standOff)*Math.exp(-settleRate*(duration-approach));
}

function beginBossWeapon(system,boss) {
  const game=system.game,p=game.player,spec=BOSS_WEAPONS[boss.theme];
  if(!spec) return false;
  boss.strafeSpeed=0;
  const distance=Math.hypot(boss.x-p.x,boss.z-p.z),laneW=game.currentChapter.roadWidth/game.currentChapter.lanes;
  const flight=THREE.MathUtils.clamp(distance/BOSS_COMBAT.projectileSpeed,.45,1.8);
  const duration=BOSS_COMBAT.windup+flight,half=game.currentChapter.roadWidth/2-.8;
  // Lead follows the same approach/deceleration as gameplay, then stays locked.
  const targetZ=leadTargetZ(game,boss,duration);
  const origin=boss.art.origin('weapon');
  const offsets=boss.hp<boss.maxHp*.5 && game.currentChapter.lanes>=3?[0,p.x>=0?-laneW:laneW]:[0];
  const shots=offsets.map(offset=>{
    const projectile=createEnemyProjectile(game,spec.kind,spec.color,spec.cell);
    projectile.userData.figure.scale.set(1.05,1.8,1);
    projectile.name=`首领${spec.name}`;projectile.visible=false;projectile.userData.trail.visible=false;
    system.root.add(projectile,projectile.userData.trail);
    return {projectile,x:THREE.MathUtils.clamp(p.x+offset,-half,half),z:targetZ,
      startX:origin.x,startZ:origin.z,startY:origin.y,endY:.65,arcHeight:1.2};
  });
  const charge=game.skillFxArt.mesh(spec.cell,true);charge.name='首领武器蓄能';charge.material.color.set(spec.color);
  charge.position.set(origin.x,origin.y,origin.z);system.root.add(charge);
  system.phase={kind:'weapon',spec,elapsed:0,duration,flight,shots,charge,markers:[],balls:[],fired:false};
  boss.attackState='aim';boss.attackProgress=0;boss.phaseLabel=spec.name;
  boss.art.begin('weapon',BOSS_COMBAT.windup);
  system.weaponNext=false;
  return true;
}

function updateBossWeapon(system,boss,phase) {
  const game=system.game,windup=BOSS_COMBAT.windup;
  if(phase.elapsed<windup) {
    boss.attackState='aim';boss.attackProgress=phase.elapsed/windup;
    phase.charge.quaternion.copy(game.camera.quaternion);
    phase.charge.scale.setScalar(.35+boss.attackProgress*.65);
    phase.charge.material.opacity=.35+boss.attackProgress*.6;
    return;
  }
  if(!phase.fired) {
    phase.fired=true;system.remove(phase.charge);phase.charge=null;
    boss.attackState='recoil';boss.attackProgress=0;
    boss.art.release('weapon');
    const shot=phase.shots[0];game.vfx.burst(shot.startX,shot.startY,shot.startZ,phase.spec.color,7,3,.45);
    Audio.playShoot('NengLiangNanNengLiangQiang');
  }
  const progress=Math.min(1,(phase.elapsed-windup)/phase.flight);
  boss.attackProgress=progress;
  for(const shot of phase.shots) {
    shot.projectile.visible=true;shot.projectile.userData.trail.visible=true;
    updateEnemyProjectile(game,shot,progress);
  }
  if(progress<1) return;
  const radius=Math.min(1.15,game.currentChapter.roadWidth/game.currentChapter.lanes*.28);
  const p=game.player;
  let hit=false;
  for(const shot of phase.shots) {
    game.vfx.burst(shot.x,.4,shot.z,phase.spec.color,8,4,.55);
    if(!hit && p.y<1.3 && Math.hypot(p.x-shot.x,p.z-shot.z)<radius+p.getRadius()*.18) {
      system.damage(2,phase.spec.name,.065);hit=true;
    }
    system.remove(shot.projectile.userData.trail);system.remove(shot.projectile);
  }
  system.phase=null;system.cooldown=BOSS_COMBAT.weaponRecovery;
  boss.attackState='ready';boss.attackProgress=0;
}

export {beginBossWeapon,updateBossWeapon};
