import {THREE} from '../engine/three.js';
import {SpatialSequenceView} from './spatial-sequence-view.js';
import {BossMotionFields} from './boss-motion-field.js';

class BossSequenceView extends SpatialSequenceView {
  constructor(boss,clips,game,family) {
    game.bossMotionFields ||= new BossMotionFields();
    super(boss,clips,game,game.bossMotionFields.get(family),{name:'首领完整身体连续帧',stableSilhouette:true});
  }
  origin(clipName,frame,kind,hand='left') {
    const clip=this.clips[clipName],[,,w,h]=clip.frames[0];
    const nativeFrame=Math.min(clip.frames.length-1,Math.max(0,frame));
    const base=Math.floor(nativeFrame),next=Math.min(clip.frames.length-1,base+1);
    const ground=THREE.MathUtils.lerp(clip.frameGround[base],clip.frameGround[next],nativeFrame-base);
    const cannon=kind==='weapon' && this.boss.theme==='harbor';
    const points=cannon?MUZZLE:HAND[clipName] || HAND.weapon;
    if(clipName==='slam') frame=frame<=(clip.release ?? 5)?frame/(clip.release ?? 5)*5:frame<=(clip.contact ?? 6)?5+(frame-(clip.release ?? 5))/((clip.contact ?? 6)-(clip.release ?? 5)):6+(frame-(clip.contact ?? 6))/(clip.frames.length-1-(clip.contact ?? 6))*5;
    const i=Math.min(10,Math.floor(frame)),t=Math.min(1,frame-i),a=points[i],b=points[i+1];
    let u=THREE.MathUtils.lerp(a[0],b[0],t);
    if(!cannon && clipName==='channel' && hand==='right') u=1-u;
    const x=u*w,y=THREE.MathUtils.lerp(a[1],b[1],t)*h;
    this.point.set(-(x-clip.root)/clip.standing*this.boss.spriteH,(ground-y)/clip.standing*this.boss.spriteH,-.12);
    this.boss.group.updateWorldMatrix(true,false);this.point.applyMatrix4(this.boss.group.matrixWorld);
    return {x:this.point.x,y:this.point.y,z:this.point.z};
  }
}
const MUZZLE=Array.from({length:12},(_,i)=>[i===6?.79:.78,i===6?.25:.23]);
const HAND={
  walk:[[.35,.65],[.34,.63],[.34,.60],[.33,.57],[.34,.55],[.34,.56],[.35,.60],[.35,.62],[.35,.64],[.35,.65],[.35,.65],[.35,.65]],
  weapon:[[.35,.65],[.34,.60],[.31,.52],[.30,.43],[.29,.38],[.26,.35],[.26,.36],[.28,.42],[.31,.50],[.34,.57],[.35,.62],[.35,.65]],
  throw:[[.35,.65],[.34,.60],[.32,.51],[.30,.37],[.31,.19],[.25,.35],[.25,.44],[.29,.50],[.32,.55],[.34,.60],[.35,.64],[.35,.65]],
  slam:[[.35,.65],[.35,.66],[.35,.60],[.35,.39],[.35,.17],[.35,.08],[.35,.91],[.35,.91],[.35,.81],[.35,.72],[.35,.67],[.35,.65]],
  sweep:[[.35,.65],[.40,.58],[.46,.51],[.50,.45],[.35,.41],[.20,.40],[.16,.42],[.25,.47],[.30,.53],[.33,.58],[.35,.63],[.35,.65]],
  channel:[[.35,.65],[.36,.64],[.39,.59],[.40,.54],[.39,.49],[.38,.46],[.38,.46],[.38,.46],[.39,.51],[.38,.57],[.36,.62],[.35,.65]]
};
HAND.rightCast=[[.65,.65],[.65,.64],[.68,.56],[.70,.46],[.73,.20],[.75,.29],[.71,.49],[.69,.54],[.67,.58],[.66,.62],[.65,.65],[.65,.65]];
HAND.rightSweep=[[.72,.62],[.74,.55],[.77,.47],[.80,.42],[.84,.33],[.84,.34],[.66,.44],[.65,.45],[.65,.49],[.65,.55],[.69,.62],[.72,.62]];
export {BossSequenceView};
