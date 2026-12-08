import { ENEMY_ATTACKS } from '../data/enemy-tactics.js';
import { ROUTE_BUDGET } from '../data/route-packs.js';

function armorCap(enemy) {return enemy.maxHp*(enemy.spec.armorFraction || (enemy.spec.ability==='shield'?.45:.2));}
function wardTargets(game,source,pool=game.enemies) {
  const out=[];
  for(const ally of pool) {
    if(ally.dead || ally.isBoss || ally.armor>=armorCap(ally)) continue;
    const dx=ally.x-source.x,dz=ally.z-source.z;
    if(dx*dx+dz*dz<=64) {out.push(ally);if(out.length>=6) break;}
  }
  return out;
}

/** Extended attacks share locking, dodge, shield and pressure rules with existing casts. */
function finishReinforcementAttack(system,cast) {
  const {source,kind,x,z}=cast,game=system.game,spec=ENEMY_ATTACKS[kind];
  if(kind==='ward') {
    for(const ally of wardTargets(game,source)) {
      ally.armor=Math.min(armorCap(ally),ally.armor+ally.maxHp*.12);
      ally.warded=true;
      game.vfx.shockwave(ally.x,.1,ally.z,'#8CCEFF',ally.radius+1,.4);
    }
    game.vfx.shockwave(source.x,.1,source.z,'#8CCEFF',8,.5);
    return true;
  }
  if(!['ember','mortar','leech','disrupt'].includes(kind)) return false;
  if(kind==='ember' || kind==='mortar') game.vfx.explode(x,.15,z,{type:'fire',radius:spec.radius,scale:.7});
  else {
    game.vfx.burst(x,.5,z,source.spec.accentColor,8,3,.7);
    game.vfx.shockwave(x,.1,z,source.spec.accentColor,spec.radius,.35);
  }
  if(system.contains(cast)) {
    const before=game.player.count,result=system.damage(cast,spec.damage);
    // An absorbed, dodged, airborne or invulnerable hit cannot steal health or energy.
    if(result===true && game.player.count<before) {
      if(kind==='leech' && !source.dead) {
        source.heal(source.maxHp*.08);
        game.vfx.spawnLightning(x,1,z,source.x,1,source.z,'#ED7794',.2);
      }
      if(kind==='disrupt') {game.skillEnergy=Math.max(0,game.skillEnergy-18);game.ui.syncSkillUi();}
    }
  }
  if(kind==='ember' && system.hazards.length<4) {
    system.hazards.push({kind:'ember',x,z,radius:spec.radius,life:2.5,tick:.7,marker:system.field(kind,x,z,spec.radius,'#FF9A4E')});
  }
  return true;
}

function splitDefeatedEnemy(game,enemy) {
  const player=game.player;
  if(enemy.spec.ability!=='split' || !enemy.combatDefeated || !player || player.count<=0
    || enemy.z<player.z-4 || enemy.z>player.z+52) return;
  let alive=0;
  for(const other of game.enemies) if(!other.dead && !other.isBoss
    && (other.expedition || Math.abs(other.z-player.z)<64)) alive++;
  const count=Math.min(2,ROUTE_BUDGET.maxAlive-alive,Math.max(0,880-game.enemies.length),8-game.enemyAbilities.entries.length);
  const half=game.currentChapter.roadWidth/2-.6;
  for(let i=0;i<count;i++) {
    const x=Math.max(-half,Math.min(half,enemy.x+(i===0?-1:1)*1.1));
    const child=game.levels.spawnEnemy('RunnerEnemy',x,Math.max(player.z+4.5,enemy.z+3),Math.max(.4,enemy.hpScale*.35),enemy.speedScale);
    child.expedition=!!enemy.expedition;child.routeEnemy=!!enemy.routeEnemy;child.splitOffspring=true;
    child.baseScale=.72;child.radius*=.75;child.group.scale.setScalar(.72);child.gold=0;
    game.enemyAbilities.armEntry(child);
    game.combat.index.enemies.insert(child);
  }
}

export {wardTargets,finishReinforcementAttack,splitDefeatedEnemy};
