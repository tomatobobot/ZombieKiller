import { AIRDROP } from '../data/route-events.js';
import { ROUTE_BUDGET } from '../data/route-packs.js';
import { isChannel, isRangedAttack } from '../data/enemy-tactics.js';
import { sweptHit } from '../core/swept-hit.js';

const ENEMY_REACH = 1.6;
const CLAIM_SECONDS = {normal:1.65,hard:1.4,nightmare:1.2};

function beginAirdrop(game,event) {
  const {player,currentChapter:ch,activeDiff:diff}=game;
  const x=game.levels.laneX(ch,event.lane),z=player.z+(player.forwardSpeed || ch.moveSpeed)*3.85;
  const target=event.target={x,z};
  if(ch.id===7) event.contamination={x,z:z-6,width:ch.roadWidth/ch.lanes*.88,length:6.8};
  event.payload=AIRDROP.payloads[(ch.id+event.index+game.expedition.seed)%AIRDROP.payloads.length];
  event.secured=0;
  event.claimTime=CLAIM_SECONDS[diff.id];
  event.pickupWidth=Math.min(1.55,ch.roadWidth/ch.lanes*.44);
  event.raiders=[];
  event.lastPlayer={x:player.x,z:player.z,y:player.y};
  const eligible=game.enemies.filter(enemy=>{
    const ability=enemy.spec.ability;
    return !enemy.dead && !enemy.isBoss && !enemy.isMiniBoss && !enemy.isBomber && !enemy.casting
      && !isRangedAttack(ability) && !isChannel(ability) && enemy.entryTimer<=0
      && enemy.z>=z+5 && enemy.z<=z+15 && Math.abs(enemy.x-x)<4.5
      && Math.hypot((enemy.x-x)/.72,enemy.z-z)<=enemy.speed*AIRDROP.landingTime;
  });
  eligible.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));
  let capacity=ROUTE_BUDGET.maxAlive-game.enemies.filter(enemy=>enemy.expedition && !enemy.dead).length;
  for(let i=0;i<(ch.id<7?1:2);i++) {
    let raider=eligible[i];
    if(!raider && capacity>0) {
      const side=i===0?(x>0?-1:1):(x>0?1:-1),limit=ch.roadWidth*.42;
      const spawnX=Math.max(-limit,Math.min(limit,x+side*(i===0?3:4)));
      raider=game.levels.spawnEnemy('RunnerEnemy',spawnX,z+10+i*4,(ch.hpScale || 1)*1.5*diff.hpMult,diff.speedMult);
      raider.expedition=true;raider.spawnFade=0;
      capacity--;
    }
    if(!raider) break;
    raider.airdropTarget=target;event.raiders.push(raider);
  }
}

function updateAirdrop(system,event,dt) {
  const {game}=system,{player}=game,{target,lastPlayer}=event;
  const zone=event.contamination,{start,end}=AIRDROP.contamination;
  if(zone && !event.hazardContact && event.elapsed>=start && event.elapsed<end && player.y<1.2
    && sweptHit(lastPlayer.x,lastPlayer.z,player.x,player.z,zone.x,zone.z,zone.width/2,zone.length/2)) {
    event.hazardContact=game.interactions.damagePlayer(2,'空投区毒雾');
    if(player.count<=0) {system.finish(false);return;}
  }
  const landed=event.elapsed>=AIRDROP.landingTime;
  if(landed) {
    if(!event.touchedDown) {
      event.touchedDown=true;
      game.vfx.dustPuff(target.x,target.z,.88);
    }
    const raider=event.raiders.find(enemy=>!enemy.dead && enemy.entryTimer<=0
      && Math.hypot(enemy.x-target.x,enemy.z-target.z)<=ENEMY_REACH);
    const {pickupWidth}=event;
    const playerAtCrate=player.y<1.2 && (lastPlayer.y<1.2
      ? sweptHit(lastPlayer.x,lastPlayer.z,player.x,player.z,target.x,target.z,pickupWidth,2)
      : Math.abs(player.x-target.x)<=pickupWidth && Math.abs(player.z-target.z)<=2);
    if(!raider && playerAtCrate) {system.finish(true);return;}
    const landedDt=Math.min(dt,event.elapsed-AIRDROP.landingTime);
    event.secured=Math.max(0,event.secured+landedDt*(raider && !playerAtCrate?1:-1.5));
    if(raider && event.secured>=event.claimTime) {
      const recipients=[raider];
      for(const enemy of game.enemies) {
        if(recipients.length===4) break;
        if(enemy===raider || enemy.dead || enemy.isBoss || enemy.z<player.z-4
          || Math.hypot(enemy.x-target.x,enemy.z-target.z)>13) continue;
        recipients.push(enemy);
      }
      for(const enemy of recipients) {
        enemy.heal(enemy.maxHp*.3);
        enemy.hasteTimer=Math.max(5,enemy.hasteTimer);
        game.vfx.burst(enemy.x,.8,enemy.z,'#FFC286',6,3,.45);
      }
      if(zone) game.expedition.route.reinforceAfterLoot(event.lane);
      system.finish(false,true);return;
    }
  }
  if(player.z>target.z+9) {system.finish(false);return;}
  lastPlayer.x=player.x;lastPlayer.z=player.z;lastPlayer.y=player.y;
}

function releaseAirdrop(event) {
  for(const raider of event.raiders) if(raider.airdropTarget===event.target) raider.airdropTarget=null;
  event.raiders.length=0;
}

export { beginAirdrop, updateAirdrop, releaseAirdrop };
