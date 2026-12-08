import {Assets} from '../assets/asset-store.js';
import {BOSS_POSE_TIMING} from '../data/boss-art.js';
import {BOSS_RIGS} from '../data/boss-rig.js';
import {createSheetCloneTexture} from './entity-resources.js';
import {BossRig} from './boss-rig.js';

// The semantic pose remains inspectable; the visible character is continuously
// articulated, never switched between full-body cards once its atlas arrives.
class BossArt {
  constructor(boss,game) {
    this.boss=boss;this.spec=BOSS_RIGS[boss.theme] || BOSS_RIGS.default;
    this.texture=createSheetCloneTexture(this.spec.key,1);this.texture.userData.levelOwned=false;
    boss.sheetTex.userData.levelOwned=false;
    this.rig=new BossRig(boss,this.texture,game);
    this.mode='idle';this.style='throw';this.elapsed=0;this.clock=0;this.frame=0;this.pose='walk:1';this.disposed=false;
    boss.group.userData.dispose=()=>this.dispose();
    this.update(0);
  }
  begin(kind,duration=0,style='throw') {this.mode=kind;this.style=style;this.duration=duration;this.elapsed=0;this.releaseKind=null;}
  release(kind='cast') {this.mode='release';this.releaseKind=kind;this.elapsed=0;}
  canMove() {return this.mode==='idle' || this.mode==='return';}
  origin(kind='weapon') {return this.rig.origin(kind);}
  update(dt,phase) {
    if(this.disposed) return;
    this.elapsed+=dt;this.clock+=dt;
    if((this.mode==='weapon' || this.mode==='cast') && phase) this.elapsed=phase.elapsed;
    const b=this.boss,t=Math.min(1,this.elapsed/Math.max(.001,this.duration));
    let frame=0,walking=false;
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
      walking=true;b.stridePhase+=Math.hypot(b.x-(this.lastX ?? b.x),b.z-(this.lastZ ?? b.z))*1.8;
      frame=Math.floor(b.stridePhase)%b.frames;b.lastFrameIdx=frame;
    }
    this.frame=frame;this.pose=`${walking?'walk':'action'}:${frame}`;
    this.rig.update(dt,this);
    const ready=!!Assets.loadedKeys[this.spec.key];
    this.rig.mesh.visible=ready;b.spriteMesh.visible=!ready;
    if(!ready) {b.setFrame(walking?frame:1);b.spriteMesh.scale.set(1,1,1);b.spriteMesh.position.set(0,b.spriteH/2,0);}
    this.lastX=b.x;this.lastZ=b.z;
  }
  dispose() {
    if(this.disposed) return;this.disposed=true;
    for(const texture of [this.texture,this.boss.sheetTex]) {texture.userData.cancelReady?.();texture.dispose();}
  }
}
export {BossArt};
