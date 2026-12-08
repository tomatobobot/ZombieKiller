import {sweptHit} from '../core/swept-hit.js';

const ENDGAME_EVENTS=new Set(['iceCrossing','relayBreach']);
const PAD_DEPTH=3.5;
const CORE_RADIUS=1.15;

function beginEndgameEvent(game,event) {
  const {player,currentChapter:chapter}=game;
  const opposite=(event.lane+Math.floor(chapter.lanes/2))%chapter.lanes;
  const laneX=lane=>game.levels.laneX(chapter,lane);
  const pad=(lane,offset)=>({x:laneX(lane),z:player.z+offset});
  event.passed=0;
  event.pads=event.kind==='iceCrossing'?[pad(event.lane,23),pad(opposite,47),pad(event.lane,71)]:[pad(event.lane,28)];
  if(event.kind==='relayBreach') {
    const hp=80*Math.sqrt(chapter.hpScale || 1)*(game.activeDiff.propHpMult || 1);
    event.target={x:laneX(opposite),z:player.z+66,hp,maxHp:hp};
  }
}

function updateEndgameEvent(system,event) {
  const {player,currentChapter:chapter,vfx}=system.game;
  const pad=event.pads[event.passed];
  if(!pad) {
    if(player.z>event.target.z+1) system.finish(false);
    return;
  }
  if(player.z>pad.z+PAD_DEPTH) {system.finish(false);return;}
  const inLane=Math.abs(player.x-pad.x)<chapter.roadWidth/chapter.lanes*.43;
  if(!inLane || player.y>=1.2 || player.z<pad.z-PAD_DEPTH) return;
  event.passed++;
  vfx.burst(pad.x,.25,pad.z,event.kind==='iceCrossing'?'#B8F4FF':'#FFD093',8,3,.4);
  if(event.kind==='iceCrossing' && event.passed===event.pads.length) system.finish(true);
}

function relayTarget(event) {
  return event?.kind==='relayBreach' && event.passed===1 && event.target.hp>0?event.target:null;
}

function hitRelayObjective(system,bullet,resolvedTarget) {
  const target=relayTarget(system.active);
  if(!target || Math.abs(bullet.y-1.4)>1.65) return false;
  if(resolvedTarget ? target!==resolvedTarget
    : !sweptHit(bullet.prevX ?? bullet.x,bullet.prevZ ?? bullet.z,bullet.x,bullet.z,target.x,target.z,CORE_RADIUS,1)) return false;
  target.hp=Math.max(0,target.hp-bullet.dmg);
  system.game.vfx.burst(target.x,1.4,target.z,'#FFE3B3',target.hp>0?2:14,4,.4);
  if(target.hp===0) system.finish(true);
  return true;
}

export {ENDGAME_EVENTS,PAD_DEPTH,CORE_RADIUS,beginEndgameEvent,updateEndgameEvent,relayTarget,hitRelayObjective};
