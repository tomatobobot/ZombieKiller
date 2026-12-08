import {THREE} from '../engine/three.js';
import {BOSS_POSE_TIMING} from '../data/boss-art.js';
import {BOSS_MOTION} from '../data/boss-motion.js';
import {BossSequenceView} from './boss-sequence-view.js';

// Combat owns release events; chronological full-body recovery plays through
// independently of projectile flight. No rigid-piece puppet remains visible.
class BossArt {
  constructor(boss,game) {
    this.boss=boss;this.family=boss.theme==='harbor'?'harbor':boss.theme==='arctic_glacier'?'glacier':'generic';
    this.spec=BOSS_MOTION[this.family];this.view=new BossSequenceView(boss,this.spec,game,this.family);this.mesh=this.view.mesh;
    boss.sheetTex.userData.levelOwned=false;boss.group.userData.dispose=()=>this.dispose();
    this.mode='idle';this.style='throw';this.clip='walk';this.action='walk';this.hand='left';this.handCounts={};this.frameFloat=0;this.frame=0;this.elapsed=0;this.clock=0;this.walkPhase=0;
    this.lastX=boss.x;this.lastZ=boss.z;this.transitionAge=1;this.duration=1;this.update(0);
  }
  select(clip) {
    if(clip===this.clip) return;
    this.previousClip=this.clip;this.previousFrame=Math.min(this.spec[this.clip].frames.length-1,Math.round(this.frameFloat));this.transitionAge=0;this.clip=clip;
  }
  selectAction(action) {
    this.action=action;
    const right=this.hand==='right';
    this.select(right && this.family!=='harbor' && (action==='weapon' || action==='throw')?'rightCast':right && this.family==='harbor' && action==='sweep'?'rightSweep':action);
  }
  chooseHand(action,kind) {
    if(action==='weapon' && this.family==='harbor') return 'cannon';
    if(kind==='roar' || action==='slam' || action==='walk' || action==='sweep' && this.family!=='harbor') return 'both';
    const turn=this.handCounts[action] || 0;this.handCounts[action]=turn+1;
    return turn%2?'right':'left';
  }
  begin(kind,duration=0,style='throw') {
    this.mode=kind;this.style=style;this.duration=duration;this.elapsed=0;this.releaseKind=null;this.holding=false;
    const action=kind==='weapon' || style==='weapon'?'weapon':kind==='roar'?'channel':kind==='dash' || kind==='return' || kind==='idle' || kind==='settle' || style==='rush'?'walk':style==='slam' || style==='sweep' || style==='channel'?style:'throw';
    this.hand=this.chooseHand(action,kind);this.selectAction(action);
    this.frameFloat=0;
  }
  release(kind='cast',contactDelay=0) {
    this.mode='release';this.releaseKind=kind;this.elapsed=0;this.contactDelay=contactDelay;this.releaseStart=this.spec[this.clip].release ?? 5;
    this.frameFloat=this.releaseStart;this.draw(); // Update source coordinates before emitting.
  }
  canMove() {return this.mode==='idle' || this.mode==='return';}
  origin(kind='weapon',hand=this.hand) {return this.view.origin(this.clip,this.frameFloat,kind,hand);}
  update(dt,phase) {
    if(this.disposed) return;
    const b=this.boss;this.elapsed+=dt;this.clock+=dt;this.transitionAge+=dt;
    if((this.mode==='weapon' || this.mode==='cast') && phase) this.elapsed=phase.elapsed;
    const distance=Math.hypot(b.x-this.lastX,b.z-this.lastZ);
    if(distance<Math.max(2,dt*35)) {
      const step=distance/1.5*12;
      const advance=this.mode==='dash'?Math.min(step,dt*18):this.mode==='return'?-Math.min(step,dt*14):step;
      this.walkPhase=(this.walkPhase+advance+12)%12;
    }
    this.lastX=b.x;this.lastZ=b.z;
    if(b.attackState==='channel' && this.style==='channel') {
      if(!this.holding) {
        this.selectAction('channel');
        this.holding=true;this.holdStart=this.frameFloat;this.holdAge=0;
      }
      const settle=THREE.MathUtils.smoothstep(this.holdAge,0,.24);
      this.frameFloat=THREE.MathUtils.lerp(this.holdStart,6+Math.sin(this.holdAge*2.5)*.35,settle);
      this.holdAge+=dt;
    } else {
      if(this.holding) {
        this.holding=false;this.mode='release';this.elapsed=0;
        this.releaseStart=this.frameFloat;this.contactDelay=0;
      }
      const clip=this.spec[this.clip],release=clip.release ?? 5,last=clip.frames.length-1,contact=clip.contact ?? 6;
      if(this.mode==='weapon' || this.mode==='cast') this.frameFloat=Math.min(release,release*this.elapsed/Math.max(.001,this.duration));
      else if(this.mode==='release') {
        const length=this.releaseKind==='weapon'?BOSS_POSE_TIMING.weaponFollow:BOSS_POSE_TIMING.castFollow;
        if(this.contactDelay>0 && this.elapsed<this.contactDelay) this.frameFloat=release+(contact-release)*this.elapsed/this.contactDelay;
        else {
          const start=this.contactDelay>0?contact:this.releaseStart;
          const age=this.elapsed-this.contactDelay;
          this.frameFloat=start+(last-start)*Math.min(1,age/length);
          if(age>=length) {this.mode='idle';this.elapsed=0;}
        }
      } else if(this.mode==='roar') this.frameFloat=Math.min(11,this.elapsed/Math.max(.001,this.duration)*11);
      else if(this.mode==='dash' || this.mode==='return' || Math.abs(b.strafeSpeed || 0)>.01) {this.selectAction('walk');this.frameFloat=this.walkPhase;}
      else {this.selectAction('walk');this.frameFloat=0;if(this.mode==='settle' && this.elapsed>=BOSS_POSE_TIMING.settle) this.mode='idle';}
    }
    this.draw();
  }
  draw() {
    const count=this.spec[this.clip].frames.length;
    this.frame=Math.min(count-1,Math.floor(this.frameFloat));this.pose=`${this.action}:${this.frame}`;this.boss.lastFrameIdx=this.frame;
    const next=this.clip==='walk'?(this.frame+1)%count:Math.min(count-1,this.frame+1);
    const mix=this.frameFloat-this.frame;
    if(this.transitionAge<.09 && this.previousClip) this.view.setFrame(
      this.previousClip,this.previousFrame,this.clip,this.frame,THREE.MathUtils.smoothstep(this.transitionAge,0,.09)
    );
    else this.view.setFrame(this.clip,this.frame,this.clip,next,mix);
    if(this.boss.spriteMesh.visible) {this.boss.setFrame(this.clip==='walk'?Math.floor(this.frame/3)%this.boss.frames:1);this.boss.spriteMesh.scale.set(1,1,1);}
  }
  dispose() {
    if(this.disposed) return;this.disposed=true;this.view.dispose();
    this.boss.sheetTex.userData.cancelReady?.();this.boss.sheetTex.dispose();
  }
}
export {BossArt};
