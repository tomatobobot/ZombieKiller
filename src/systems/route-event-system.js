import { AIRDROP, ROUTE_EVENTS, routeEventPlan, routeEventReward } from '../data/route-events.js';
import { ROUTE_BUDGET } from '../data/route-packs.js';
import { RouteEventView } from '../rendering/route-event-view.js';
import { grantSupport } from './support-rewards.js';
import {encounterMembers} from '../data/enemy-encounters.js';
import {FRONTIER_EVENTS,beginFrontierEvent,updateFrontierEvent,hitFrontierObjective,frontierProgress} from './frontier-events.js';
import {ENDGAME_EVENTS,CORE_RADIUS,beginEndgameEvent,updateEndgameEvent,relayTarget,hitRelayObjective} from './endgame-events.js';
import {sweptHit,sweptHitTime} from '../core/swept-hit.js';
import {beginAirdrop,updateAirdrop,releaseAirdrop} from './airdrop-event.js';

class RouteEventSystem {
  constructor(game) {this.game=game;this.clear();}
  clear() {
    if(this.active?.kind==='airdrop') releaseAirdrop(this.active);
    this.view?.dispose();this.view=null;this.events=[];this.active=null;
    this.completed=0;this.missed=0;this.result=null;this.resultTime=0;
  }
  build(chapter,stages,choices,seed) {this.clear();this.events=routeEventPlan(chapter,stages,choices,seed);}
  begin(event) {
    const g=this.game,p=g.player,ch=g.currentChapter;
    if(this.active || !this.events.includes(event) || event.state!=='pending' || g.fsm.currentStateId!=='PLAYING' || p.count<=0 || g.bossEngaged) return false;
    event.state='active';event.elapsed=0;this.active=event;this.result=null;
    if(event.kind==='airdrop') beginAirdrop(g,event);
    else if(FRONTIER_EVENTS.has(event.kind)) beginFrontierEvent(g,event);
    else if(ENDGAME_EVENTS.has(event.kind)) beginEndgameEvent(g,event);
    else if(event.kind==='supply') {
      const hp=200*Math.sqrt(ch.hpScale || 1)*(g.activeDiff.propHpMult || 1);
      event.target={x:g.levels.laneX(ch,event.lane),z:p.z+17,hp,maxHp:hp};
    } else if(event.kind==='charge') {
      event.lanes=[event.lane,(event.lane+Math.ceil(ch.lanes/2))%ch.lanes];event.nodes=0;event.held=0;
    } else {
      // Mark existing patrols first. Their deaths still count through the real combat system.
      event.targets=g.enemies.filter(e=>!e.dead && !e.isBoss && e.z>p.z+14 && e.z<p.z+52)
        .sort((a,b)=>a.z-b.z).slice(0,6);
      let capacity=ROUTE_BUDGET.maxAlive-g.enemies.filter(e=>!e.dead && e.expedition).length;
      const plan=encounterMembers(ch,event.index || 0,6);
      while(event.targets.length<6 && capacity-->0) {
        const i=event.targets.length;
        const enemy=g.levels.spawnEnemy(plan[i].type,g.levels.laneX(ch,i%ch.lanes),p.z+30+Math.floor(i/ch.lanes)*3,(ch.hpScale || 1)*.7*g.activeDiff.hpMult,g.activeDiff.speedMult);
        enemy.encounterRole=plan[i].role;
        enemy.expedition=true;enemy.spawnFade=0;event.targets.push(enemy);
      }
      // The event remains optional even when another system has filled the enemy budget.
      if(!event.targets.length) {this.finish(false);return false;}
    }
    this.view=new RouteEventView(g,event);return true;
  }
  update(dt,blocked=false) {
    const g=this.game,p=g.player;
    if(g.fsm.currentStateId!=='PLAYING' || !p || p.count<=0) return;
    this.resultTime=Math.max(0,this.resultTime-dt);
    if(this.active && (blocked || g.bossEngaged)) this.finish(false);
    if(!this.active && !blocked && !g.bossEngaged && g.expedition.route.restTimer===0) {
      for(const event of this.events) {
        if(event.state!=='pending' || p.z<event.z) continue;
        if(p.z>event.z+g.currentChapter.moveSpeed*2) {event.state='missed';this.missed++;continue;}
        this.begin(event);break;
      }
    }
    const event=this.active;if(!event) return;
    event.elapsed+=dt;
    if(event.kind==='airdrop') {
      updateAirdrop(this,event,dt);if(this.active!==event)return;
    } else if(FRONTIER_EVENTS.has(event.kind)) {
      updateFrontierEvent(this,event,dt);if(this.active!==event)return;
    } else if(ENDGAME_EVENTS.has(event.kind)) {
      updateEndgameEvent(this,event);if(this.active!==event)return;
    } else if(event.kind==='supply') {
      event.target.z+=g.currentChapter.moveSpeed*.85*dt;
      const center=g.levels.laneX(g.currentChapter,event.lane),amp=g.currentChapter.roadWidth*.12;
      event.target.x=Math.max(-g.currentChapter.roadWidth*.36,Math.min(g.currentChapter.roadWidth*.36,center+Math.sin(event.elapsed*.9)*amp));
    } else if(event.kind==='charge') {
      const x=g.levels.laneX(g.currentChapter,event.lanes[event.nodes]);
      const inZone=p.y<1.2 && Math.abs(p.x-x)<g.currentChapter.roadWidth/g.currentChapter.lanes*.46;
      event.held=Math.max(0,event.held+dt*(inZone?1:-.5));
      if(event.held>=1.4) {
        event.nodes++;event.held=0;g.vfx.shockwave(x,.12,p.z+2,'#8de7ff',2,.35);
        if(event.nodes===2) {this.finish(true);return;}
      }
    } else {
      if(event.targets.every(e=>e.combatDefeated)) {this.finish(true);return;}
      if(event.targets.some(e=>e.dead && !e.combatDefeated || e.routeEscaped || !e.dead && e.z<p.z-8)) {this.finish(false);return;}
    }
    if(event.elapsed>=ROUTE_EVENTS[event.kind].duration || event.kind==='supply' && event.target.z<p.z+2) {this.finish(false);return;}
    this.view.sync(event);
  }
  bulletHitTime(bullet,endX=bullet.x,endZ=bullet.z) {
    const e=this.active,g=this.game;
    if(!e || g.fsm.currentStateId!=='PLAYING' || g.player.count<=0) return Infinity;
    const supply=e.kind==='supply',frontier=e.kind==='nest' || e.kind==='crystals';
    const target=supply || frontier?e.target:relayTarget(e);
    if(!target || target.hp<=0 || Math.abs(bullet.y-(supply?1.3:1.4))>(supply?1.6:1.65)) return Infinity;
    return sweptHitTime(bullet.prevX ?? bullet.x,bullet.prevZ ?? bullet.z,endX,endZ,target.x,target.z,supply?1:frontier?1.2:CORE_RADIUS,1);
  }
  hitBullet(bullet,resolvedTarget) {
    const e=this.active;
    if(resolvedTarget && e?.target!==resolvedTarget) return false;
    if(e?.kind==='relayBreach' && this.game.fsm.currentStateId==='PLAYING' && this.game.player.count>0) return hitRelayObjective(this,bullet,resolvedTarget);
    if(e && FRONTIER_EVENTS.has(e.kind) && this.game.fsm.currentStateId==='PLAYING' && this.game.player.count>0) return hitFrontierObjective(this,bullet,resolvedTarget);
    if(!e || e.kind!=='supply' || this.game.fsm.currentStateId!=='PLAYING' || this.game.player.count<=0) return false;
    const t=e.target;
    if(Math.abs(bullet.y-1.3)>1.6 || !resolvedTarget && !sweptHit(bullet.prevX ?? bullet.x,bullet.prevZ ?? bullet.z,bullet.x,bullet.z,t.x,t.z,1,1)) return false;
    t.hp=Math.max(0,t.hp-bullet.dmg);
    this.game.vfx.burst(t.x,1.2,t.z,'#8fe2b0',t.hp===0?14:3,5,.7);
    if(t.hp===0) this.finish(true);
    return true;
  }
  finish(success,stolen=false) {
    const event=this.active;if(!event || event.state!=='active') return false;
    success=success && this.game.player.count>0;
    const spec=ROUTE_EVENTS[event.kind];event.state=success?'completed':stolen?'stolen':'missed';
    if(event.kind==='airdrop') releaseAirdrop(event);
    this.active=null;this.view?.dispose();this.view=null;
    if(success) {
      this.completed++;grantSupport(this.game,event.payload?.reward ?? spec.reward);
      this.result=event;this.resultTime=1.4;
      this.game.vfx.shockwave(this.game.player.x,.1,this.game.player.z,spec.color,4,.4);
    } else {
      this.missed++;
      if(stolen) {this.result=event;this.resultTime=1.4;}
    }
    return true;
  }
  hint() {
    const e=this.active,result=!e && this.resultTime>0 && this.result;
    if(!e && !result) return null;
    const kind=(e || result).kind,spec=ROUTE_EVENTS[kind];
    if(kind==='airdrop') {
      const payload=(e || result).payload, stolen=result?.state==='stolen';
      const landed=e && e.elapsed>=AIRDROP.landingTime;
      const dx=e?e.target.x-this.game.player.x:0;
      const danger=e?.contamination && e.elapsed<AIRDROP.contamination.end;
      const detail=e?(danger?'空投车道有毒雾，走相邻车道绕行或闪避穿过':landed?'靠近空投箱拾取，清除开箱的怪物':'无人机正在送达，注意争夺的怪物')
        :stolen?'怪物已抢走空投，附近怪物获得治疗和加速':'空投已回收';
      return {kind:spec.icon,title:spec.name,detail,routeEvent:true,
        routeVisual:e?'airdrop':stolen?'stolen':'reward',eventProgress:e?e.secured/e.claimTime:1,
        landed,danger,arrow:e && Math.abs(dx)>e.pickupWidth?Math.sign(dx):0,
        time:e?Math.ceil(spec.duration-e.elapsed):null,rewards:routeEventReward(kind,payload)};
    }
    let detail='✓',eventProgress=1;
    if(e?.kind==='supply') {eventProgress=1-e.target.hp/e.target.maxHp;detail='对准准星中的货箱射击';}
    if(e?.kind==='charge') {eventProgress=(e.nodes+e.held/1.4)/2;detail=`站入光区 ${e.nodes}/2`;}
    if(e?.kind==='bounty') {const kills=e.targets.filter(t=>t.combatDefeated).length;eventProgress=kills/e.targets.length;detail=`标记目标 ${kills}/${e.targets.length}`;}
    if(e?.kind==='iceCrossing') {eventProgress=e.passed/e.pads.length;detail=`穿过光带 ${e.passed}/${e.pads.length}`;}
    if(e?.kind==='relayBreach') {
      eventProgress=e.passed?1-.5*e.target.hp/e.target.maxHp:0;
      detail=e.passed?'击破中继':'穿过解锁带';
    }
    if(e && FRONTIER_EVENTS.has(e.kind)) {
      eventProgress=frontierProgress(e);
      detail=e.kind==='convoy'?(e.escorting?'正在护送':'沿标记靠近维修车'):e.kind==='nest'?'击破核心':`${e.broken}/3`;
    }
    const seconds=e?Math.max(0,spec.duration-e.elapsed):0;
    const visual=kind==='supply'?'cargo':kind==='convoy'?'escort':null;
    return {kind:spec.icon,artCell:spec.artCell,title:spec.name,detail,routeEvent:true,eventProgress,
      time:e?Math.ceil(seconds):null,rewards:routeEventReward(kind),
      ...(visual && {routeVisual:e?visual:'reward',remaining:seconds/spec.duration,escorting:e?.escorting})};
  }
}
export { RouteEventSystem };
