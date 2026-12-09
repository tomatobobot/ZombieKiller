import {ROUTE_BUDGET} from '../data/route-packs.js';
import {sweptHit} from '../core/swept-hit.js';

const FRONTIER_EVENTS=new Set(['convoy','nest','crystals']);
const ESCORT_REACH={x:2.6,z:13};
const inEscortRange=(player,target)=>player.y<1.2 && Math.abs(player.x-target.x)<ESCORT_REACH.x && Math.abs(target.z-player.z)<ESCORT_REACH.z;
function beginFrontierEvent(game,event) {
  const p=game.player,ch=game.currentChapter;
  const x=game.levels.laneX(ch,event.lane);
  const hp=40*Math.sqrt(ch.hpScale || 1)*(game.activeDiff.propHpMult || 1);
  if(event.kind==='convoy') {
    event.target={x,z:p.z+9,hp:3,maxHp:3};event.escorted=0;event.hitBy=new WeakSet();
    event.escorting=inEscortRange(p,event.target);
  } else if(event.kind==='nest') {
    event.target={x,z:p.z+54,hp,maxHp:hp};event.spawnClock=.8;event.spawned=0;
  } else {
    event.nodes=Array.from({length:3},(_,i)=>({x:game.levels.laneX(ch,(event.lane+i)%ch.lanes),z:p.z+34+i*23,hp:hp*.4,maxHp:hp*.4}));
    event.broken=0;event.target=event.nodes[0];
  }
}
function spawnNestGuard(game,event) {
  if(event.spawned>=4 || game.enemies.filter(e=>!e.dead && e.expedition).length>=ROUTE_BUDGET.maxAlive) return;
  const n=event.spawned,types=['RunnerEnemy','VenomEnemy','SplitterEnemy','RunnerEnemy'];
  const x=Math.max(-game.currentChapter.roadWidth*.38,Math.min(game.currentChapter.roadWidth*.38,event.target.x+(n%2?-1:1)*1.4));
  const e=game.levels.spawnEnemy(types[n],x,Math.max(game.player.z+16,event.target.z-3),(game.currentChapter.hpScale || 1)*.5*game.activeDiff.hpMult,game.activeDiff.speedMult);
  e.expedition=true;e.spawnFade=0;game.enemyAbilities.armEntry(e);event.spawned++;
}
function updateFrontierEvent(system,event,dt) {
  const game=system.game,p=game.player,ch=game.currentChapter,t=event.target;
  if(event.kind==='convoy') {
    t.z+=ch.moveSpeed*dt;
    event.escorting=inEscortRange(p,t);
    if(event.escorting) event.escorted+=dt;
    for(const e of game.enemies) if(!e.dead && !e.isBoss && Math.hypot(e.x-t.x,e.z-t.z)<e.radius+1.25 && !event.hitBy.has(e) && e.entryTimer<=0) {
      event.hitBy.add(e);t.hp--;event.hurtAt=event.elapsed;game.vfx.burst(t.x,1,t.z,'#F1A567',5,3,.4);
    }
    if(t.hp<=0 || t.z<p.z-3) {system.finish(false);return;}
    if(event.escorted>=5.5) {system.finish(true);return;}
  } else if(event.kind==='nest') {
    event.spawnClock-=dt;
    if(event.spawnClock<=0) {event.spawnClock=1.6;spawnNestGuard(game,event);}
    if(t.z<p.z-2) system.finish(false);
  } else if(t.z<p.z-2) system.finish(false);
}
function hitFrontierObjective(system,bullet,resolvedTarget) {
  const e=system.active;if(!e || !FRONTIER_EVENTS.has(e.kind) || e.kind==='convoy') return false;
  const g=system.game,t=e.target;
  if(resolvedTarget && t!==resolvedTarget) return false;
  if(t.hp<=0 || Math.abs(bullet.y-1.4)>1.65 || !resolvedTarget && !sweptHit(bullet.prevX ?? bullet.x,bullet.prevZ ?? bullet.z,bullet.x,bullet.z,t.x,t.z,1.2,1)) return false;
  t.hp=Math.max(0,t.hp-bullet.dmg);e.hurtAt=e.elapsed;
  g.vfx.burst(t.x,1.2,t.z,e.kind==='nest'?'#B7D479':'#A2DEF0',t.hp===0?10:2,4,.5);
  if(t.hp>0) return true;
  if(e.kind==='nest') {
    for(const enemy of g.enemies) if(!enemy.dead && !enemy.isBoss && Math.hypot(enemy.x-t.x,enemy.z-t.z)<22) {
      enemy.slowFactor=Math.min(enemy.slowFactor,.5);enemy.slowTimer=Math.max(enemy.slowTimer,4);
    }
    system.finish(true);
  } else {
    // Real nearby enemies receive the chain burst through the usual kill path.
    let affected=0;
    for(const enemy of g.enemies) {
      if(enemy.dead || Math.hypot(enemy.x-t.x,enemy.z-t.z)>9 || affected>=6) continue;
      g.vfx.spawnLightning(t.x,1.3,t.z,enemy.x,1,enemy.z,'#AADCF1',.2);
      g.combat.damageEnemy(enemy,180*Math.sqrt(g.currentChapter.hpScale || 1));affected++;
    }
    e.broken++;
    if(e.broken===e.nodes.length) system.finish(true);
    else e.target=e.nodes[e.broken];
  }
  return true;
}
function frontierProgress(event) {
  if(event.kind==='convoy') return Math.min(1,event.escorted/5.5);
  if(event.kind==='nest') return 1-event.target.hp/event.target.maxHp;
  return (event.broken+1-event.target.hp/event.target.maxHp)/3;
}
export {FRONTIER_EVENTS,ESCORT_REACH,beginFrontierEvent,updateFrontierEvent,hitFrontierObjective,frontierProgress};
