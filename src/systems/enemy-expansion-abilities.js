import {ENEMY_ATTACKS} from '../data/enemy-tactics.js';

const fieldSpecs={
  hail:{life:2.8,radius:1.7,color:'#A8EDFF'},
  venom:{life:3.6,radius:1.35,color:'#B0DA68'},
  gravityTrap:{life:2.6,radius:1.7,color:'#C4A2F2'},
  iceRam:{life:2.4,radius:1.35,color:'#AED4E8'},
  siegeShell:{life:2.8,radius:1.7,color:'#FFC080'}
};
const expandedProjectiles=new Set(['hail','venom','arc','sabotage','gravityTrap','icePin','relayJam','siegeShell']);
function supportTargets(game,source,kind,pool=game.enemies) {
  const out=[];
  for(const ally of pool) {
    if(ally.dead || ally.isBoss) continue;
    if(kind==='rally'?ally.hasteTimer>=1:(ally.hp>=ally.maxHp && ally.slowTimer<=0 && !game.builds.effects.has(ally))) continue;
    const dx=ally.x-source.x,dz=ally.z-source.z;
    if(dx*dx+dz*dz<=64) {out.push(ally);if(out.length>=6) break;}
  }
  return out;
}
function applyExpandedHit(game,kind,result) {
  if(result!==true) return;
  if(kind==='hail' || kind==='iceRam' || kind==='icePin') game.player.chillTimer=Math.max(game.player.chillTimer,kind==='icePin'?2.6:1.8);
  if(kind==='arc' || kind==='relayJam') {
    game.dodge.cooldown=Math.max(game.dodge.cooldown,Math.min(4.5,game.dodge.cooldown+1.2));game.ui.syncDodgeUi();
  }
  if(kind==='relayJam') {game.skillEnergy=Math.max(0,game.skillEnergy-15);game.ui.syncSkillUi();}
  if(kind==='sabotage') game.player.overdriveTimer=Math.max(0,game.player.overdriveTimer-3);
}
function updateExpandedField(game,hazard,dt) {
  const p=game.player;
  if(hazard.kind!=='gravityTrap' || p.y>=1.3 || p.shield>0 || p.invulnTimer>0 || game.dodge.avoidsDamage()
    || Math.hypot(p.x-hazard.x,p.z-hazard.z)>=hazard.radius) return;
  // Only resist lateral intent; never stop forward travel or teleport the player.
  p.targetX+=Math.max(-.7*dt,Math.min(.7*dt,hazard.x-p.targetX));
}
function finishExpandedAttack(system,cast) {
  const {source,kind,x,z}=cast,game=system.game;
  if(kind==='rally' || kind==='purify') {
    for(const ally of supportTargets(game,source,kind)) {
      if(kind==='rally') ally.hasteTimer=Math.max(ally.hasteTimer,4);
      else {
        ally.heal(ally.maxHp*.05);ally.slowTimer=0;ally.slowFactor=1;game.builds.effects.delete(ally);
      }
      game.vfx.shockwave(ally.x,.1,ally.z,source.spec.accentColor,ally.radius+1,.4);
    }
    game.vfx.shockwave(source.x,.1,source.z,source.spec.accentColor,8,.5);return true;
  }
  if(!expandedProjectiles.has(kind)) return false;
  const spec=ENEMY_ATTACKS[kind];
  if(kind==='hail') game.vfx.explode(x,.15,z,{type:'cryo',radius:spec.radius,scale:.7});
  else {
    game.vfx.burst(x,.4,z,source.spec.accentColor,8,3,.7);
    game.vfx.shockwave(x,.1,z,source.spec.accentColor,spec.radius,.4);
  }
  if(system.contains(cast)) applyExpandedHit(game,kind,system.damage(cast,spec.damage));
  leaveAttackField(system,cast);
  return true;
}
function leaveAttackField(system,{kind,x,z}) {
  const field=fieldSpecs[kind];
  if(!field || system.hazards.length>=4) return;
  system.hazards.push({kind,x,z,radius:field.radius,life:field.life,tick:.7,
    marker:system.field(kind,x,z,field.radius,field.color)});
}
export {supportTargets,finishExpandedAttack,applyExpandedHit,updateExpandedField,leaveAttackField};
