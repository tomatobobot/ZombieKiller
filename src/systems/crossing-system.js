import {crossingPlan,obstacleAt,DECK_LENGTH} from '../data/crossings.js';
import {sweptHit} from '../core/swept-hit.js';
import {CrossingView} from '../rendering/crossing-view.js';
import {trainSweep,trainContact,trainImpact} from './train-impact.js';
import {Audio} from '../platform/audio.js';

class CrossingSystem {
  constructor(game) {this.game=game;}
  clear() {
    this.view?.dispose();
    this.view=null;
    this.plan=null;
    this.locked=false;
    this.hitObstacle=false;
    this.hitDeck=false;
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
    if(onGround && !this.hitObstacle && c.kind==='rail') {
      const train=trainSweep(c,previousZ,p.z);
      const hit=train && trainContact(train,p,previousX,previousZ);
      if(hit) {
        this.hitObstacle=true;
        trainImpact(g,train,hit);
      }
    } else if(onGround && !this.hitObstacle && previousZ<=c.z+8 && p.z>=c.z-5) {
      const before=obstacleAt(c,previousZ),now=obstacleAt(c,p.z);
      if(sweptHit(previousX-before.x,previousZ-before.z,p.x-now.x,p.z-now.z,0,0,now.width/2,now.length/2)) {
        this.hitObstacle=true;
        if(c.kind==='press') g.interactions.damagePlayer(Math.max(2,Math.ceil(p.count*.15)),'冲压机');
        else if(c.kind==='runway') g.interactions.damagePlayer(Math.max(2,Math.ceil(p.count*.10)),'牵引车');
        else if(g.interactions.damagePlayer(1,'涌水')===true) p.chillTimer=Math.max(p.chillTimer,1.5);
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
    if(onGround && !this.locked && !this.hitDeck &&
      sweptHit(previousX,previousZ,p.x,p.z,c.deckX,c.deckZ,c.width*.47,DECK_LENGTH*.5)) {
      this.hitDeck=true;
      g.interactions.damagePlayer(Math.ceil(p.count*.1),'断桥');
    }
    this.hint='';
    if(c.kind==='rail' && !this.hitObstacle && distance<=c.lead && distance> -6) {
      this.hint='高铁驶入 · 避开红轨或闪避';
    } else if(!this.locked && p.z<c.padZ && c.deckZ-p.z<c.lead+7) {
      this.hint='踩绿色踏板锁桥 · +1盾 +10充能';
    }
    this.view.sync(p.z,g.runTime,this.locked);
  }
}
export {CrossingSystem};
