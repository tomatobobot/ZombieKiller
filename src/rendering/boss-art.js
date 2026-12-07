import {Assets} from '../assets/asset-store.js';
import {BOSS_ART,BOSS_POSE_TIMING} from '../data/boss-art.js';
import {createSheetCloneTexture} from './entity-resources.js';

/** One mesh, two shared-source atlases. Combat events drive the pose clock;
 * projectile travel never holds a firing pose or stretches recoil duration.
 */
class BossArt {
  constructor(boss) {
    this.boss=boss;this.spec=BOSS_ART[boss.theme] || BOSS_ART.default;
    this.texture=createSheetCloneTexture(this.spec.key,8,{columns:4,rows:2,column:0,row:0});
    this.texture.userData.levelOwned=false;boss.sheetTex.userData.levelOwned=false;
    this.mode='idle';this.elapsed=0;this.clock=0;this.frame=0;this.pose='walk:1';this.disposed=false;
    boss.group.userData.dispose=()=>this.dispose();
    this.show(false,1);
  }
  begin(kind,duration=0) {this.mode=kind;this.duration=duration;this.elapsed=0;this.releaseKind=null;}
  release(kind='cast') {this.mode='release';this.releaseKind=kind;this.elapsed=0;}
  canMove() {return this.mode==='idle' || this.mode==='return';}
  origin(kind='weapon') {
    const b=this.boss,point=this.spec.origins[kind],pivot=this.spec.pivots[point.frame];
    return {x:b.x+(pivot.x-point.u)*b.spriteH*this.spec.aspect*this.spec.scale,
      y:b.spriteH*this.spec.scale*(pivot.foot-point.v),z:b.z-.65};
  }
  show(actions,frame) {
    const b=this.boss,mesh=b.spriteMesh;
    // A delayed image never makes the boss disappear or replay a walking pose
    // as an attack. Publication switches to the current pose, not frame zero.
    actions=actions && !!Assets.loadedKeys[this.spec.key];
    if(!actions && this.mode!=='idle' && this.mode!=='return') frame=1;
    if(actions) {
      this.texture.repeat.set(.25,.5);
      this.texture.offset.set((frame%4)/4,(1-Math.floor(frame/4))/2);
      b.spriteMat.map=this.texture;
    } else {
      b.spriteMat.map=b.sheetTex;b.setFrame(frame);b.lastFrameIdx=frame;
    }
    this.frame=frame;this.pose=`${actions?'action':'walk'}:${frame}`;
    const pivot=(actions?this.spec.pivots:this.spec.walkPivots)[frame] || {x:.5,foot:actions ? .94 : 1};
    const scale=actions?this.spec.scale:1;
    const width=b.spriteH*(actions?this.spec.aspect:mesh.geometry.parameters.width/b.spriteH)*scale;
    mesh.scale.set(width/mesh.geometry.parameters.width,scale,1);
    mesh.position.set((pivot.x-.5)*width,b.spriteH*scale*(pivot.foot-.5),0);
    mesh.rotation.set(0,Math.PI,0);
  }
  update(dt,phase) {
    if(this.disposed) return;
    this.elapsed+=dt;this.clock+=dt;
    if((this.mode==='weapon' || this.mode==='cast') && phase) this.elapsed=phase.elapsed;
    const b=this.boss,t=Math.min(1,this.elapsed/Math.max(.001,this.duration));
    let frame=0,actions=true;
    if(this.mode==='weapon') frame=t<.18?0:t<.48?1:6;
    else if(this.mode==='cast') frame=t<.16?0:t<.5?1:2;
    else if(this.mode==='dash') frame=2;
    else if(this.mode==='release') {
      const length=this.releaseKind==='weapon'?BOSS_POSE_TIMING.weaponFollow:BOSS_POSE_TIMING.castFollow;
      const p=this.elapsed/length;
      frame=this.releaseKind==='weapon'?(p<.4?7:p<.78?5:0):(p<.25?3:p<.55?4:p<.88?5:0);
      if(p>=1) {this.mode='idle';this.elapsed=0;}
    } else if(this.mode==='settle') {
      frame=5;if(this.elapsed>=BOSS_POSE_TIMING.settle) {this.mode='idle';this.elapsed=0;}
    } else if(b.attackState==='channel') frame=3;
    else if(this.mode==='return' || Math.abs(b.strafeSpeed || 0)>.01) {
      actions=false;
      const speed=this.mode==='return'?Math.hypot(b.x-(this.lastX ?? b.x),b.z-(this.lastZ ?? b.z))/Math.max(.001,dt):Math.abs(b.strafeSpeed);
      b.stridePhase+=speed*dt*1.8;frame=Math.floor(b.stridePhase)%b.frames;
    }
    this.show(actions,frame);this.lastX=b.x;this.lastZ=b.z;
  }
  dispose() {
    if(this.disposed) return;this.disposed=true;
    for(const texture of [this.texture,this.boss.sheetTex]) {texture.userData.cancelReady?.();texture.dispose();}
  }
}

export {BossArt};
