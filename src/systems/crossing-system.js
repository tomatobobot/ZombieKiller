import {crossingPlan,obstacleAt,DECK_LENGTH} from '../data/crossings.js';
import {formationHitTime} from './formation-contact.js';
import {sweptHit} from '../core/swept-hit.js';
import {CrossingView} from '../rendering/crossing-view.js';
import {trainSweep,trainContact,trainImpact,trainExposure,trainTick,RAIL_TICK_SECONDS} from './train-impact.js';
import {Audio} from '../platform/audio.js';

class CrossingSystem {
  constructor(game) {this.game=game;}
  clear() {
    this.view?.dispose();
    this.view=null;
    this.plan=null;
    this.locked=false;
    this.hitObstacle=false;
    this.railTickAt=null;
    this.hitDeck=false;
    this.protectedAt='';
    this.warned=false;
    this.hint='';
    this.finished=false;
  }
  build(chapter,events,seed) {
    this.clear();
    const g=this.game;
    this.plan=crossingPlan(chapter,events,[...g.gates,...g.doors,...g.props,...g.survivors],seed,!!g.endless);
    if(this.plan) this.view=new CrossingView(g,this.plan);
  }
  updateRail(previousX,previousZ) {
    const g=this.game,p=g.player;
    const train=p.y<1.2 && trainSweep(this.plan,previousZ,p.z);
    if(train && !this.hitObstacle) {
      const hit=trainContact(train,p,previousX,previousZ);
      if(hit) {
        this.hitObstacle=true;
        trainImpact(g,train,hit);
      }
    }
    let exposed=train && this.hitObstacle ? trainExposure(train,p) : 0;
    if(!exposed) {
      this.railTickAt=null;
      return;
    }
    // Game time freezes during pause and card selection. Re-entry starts a
    // fresh interval but never repeats the nose impact or its dodge bonus.
    this.railTickAt ??= g.runTime+RAIL_TICK_SECONDS;
    while(g.runTime+1e-9>=this.railTickAt) {
      this.railTickAt+=RAIL_TICK_SECONDS;
      trainTick(g,train,exposed);
      // Casualties can remove the last soldier on the rail in this very step.
      exposed=trainExposure(train,p);
      if(!exposed) {this.railTickAt=null;break;}
    }
  }
  strike(label,damage) {
    const g=this.game,p=g.player;
    if(p.invulnTimer>0 && this.protectedAt===label) return false;
    const result=g.interactions.damagePlayer(damage,label,{obstacle:true});
    if(!result) this.protectedAt=label;
    if(result===true && label==='涌水') p.chillTimer=Math.max(p.chillTimer,1.5);
    return Boolean(result);
  }
  // All moving obstacles are evaluated in the same coordinates as their meshes.
  // Sweep in relative space so a boost, dash or mobile frame skip cannot tunnel.
  update(previousX,previousZ) {
    const g=this.game,p=g.player,c=this.plan;
    if(!c || this.finished || g.fsm.currentStateId!=='PLAYING' || !p || p.count<=0 || g.countdown>0) return;
    if(p.z<c.z-125) return;
    if(p.z>c.deckZ+22 || g.bossEngaged) {
      this.finished=true;this.hint='';this.view.dispose();this.view=null;return;
    }
    const distance=c.z-p.z;
    if(!this.warned && distance<=c.lead && distance>0) {
      this.warned=true;
      if(c.kind==='rail') Audio.playTrainHorn();
      else Audio.playCrossing();
    }
    const onGround=p.y<1.2;
    if(c.kind==='rail') {
      this.updateRail(previousX,previousZ);
    } else if(onGround && !this.hitObstacle && previousZ<=c.z+6 && p.z>=c.z-5) {
      // Only the central, constant-speed part of the tractor path can reach
      // the squad. Clip long frames at the bends before sweeping.
      const from=c.kind==='runway'?Math.max(previousZ,c.z-5):previousZ;
      const to=c.kind==='runway'?Math.min(p.z,c.z+5):p.z;
      const slope=p.z===previousZ?0:(p.x-previousX)/(p.z-previousZ);
      const before=obstacleAt(c,from),now=obstacleAt(c,to);
      const ax=previousX+(from-previousZ)*slope-before.x,bx=p.x+(to-p.z)*slope-now.x;
      const t=from<=to?formationHitTime(p,ax,from-before.z,bx,to-now.z,now.width/2,now.length/2):Infinity;
      if(Number.isFinite(t)) {
        const graze=Math.abs(ax+(bx-ax)*t)>now.width/2;
        if(c.kind==='press') this.hitObstacle=this.strike('冲压机',graze?1:Math.max(2,Math.ceil(p.count*.15)));
        else if(c.kind==='runway') this.hitObstacle=this.strike('牵引车',graze?1:Math.max(2,Math.ceil(p.count*.10)));
        else this.hitObstacle=this.strike('涌水',1);
      }
    }
    if(p.count<=0) return;
    if(onGround && !this.locked && sweptHit(previousX,previousZ,p.x,p.z,c.x,c.padZ,c.width*.4,1.35)) {
      this.locked=true;
      p.addShield(1);
      g.skillEnergy=Math.min(100,g.skillEnergy+10);
      g.vfx.shockwave(c.x,.15,c.padZ,'#73FFCE',2,.34);
      Audio.playGatePositive();
    }
    if(onGround && !this.locked && !this.hitDeck && p.z>=c.deckZ-6 && previousZ<=c.deckZ+7) {
      // Only feet inside the opening count. Leave a small lip at both sides
      // so an outer soldier standing on the rim cannot pull the squad in.
      const ax=previousX-c.deckX,bx=p.x-c.deckX;
      const az=previousZ-c.deckZ,bz=p.z-c.deckZ;
      const center=sweptHit(ax,az,bx,bz,0,0,c.width*.47,DECK_LENGTH*.5);
      const edge=formationHitTime(p,ax,az,bx,bz,c.width*.47-.36,DECK_LENGTH*.5,0);
      if(center || Number.isFinite(edge)) {
        this.hitDeck=this.strike('断桥',center?Math.ceil(p.count*.1):1);
      }
    }
    this.hint='';
    if(this.railTickAt!==null) {
      this.hint='高铁持续伤害 · 立即离轨';
    } else if(c.kind==='rail' && distance<=c.lead && distance> -6) {
      this.hint=this.hitObstacle?'高铁通过中 · 远离红轨':'高铁驶入 · 避开红轨或闪避';
    } else if(!this.locked && p.z<c.padZ && c.deckZ-p.z<c.lead+7) {
      this.hint='踩绿色踏板锁桥 · +1盾 +10充能';
    }
    this.view.sync(p.z,g.runTime,this.locked,this.railTickAt!==null);
  }
}
export {CrossingSystem};
