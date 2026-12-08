import {THREE} from '../engine/three.js';
import {BOSS_RIGS} from '../data/boss-rig.js';
import {buildBossGeometry,makeBossBones,BOSS_ATTACHMENTS} from './boss-rig-geometry.js';
import {solveBossLimb} from './boss-ik.js';

const smooth=t=>{t=THREE.MathUtils.clamp(t,0,1);return t*t*(3-2*t);};
const mix=THREE.MathUtils.lerp;
const white=new THREE.Color(0xffffff);
class BossRigLibrary {
  constructor() {this.geometries=new Map();}
  get(spec,bones) {
    if(!this.geometries.has(spec.key)) {
      const geometry=buildBossGeometry(spec.parts,bones,BOSS_ATTACHMENTS,spec.size);geometry.userData.shared=true;
      this.geometries.set(spec.key,geometry);
    }
    return this.geometries.get(spec.key);
  }
  dispose() {this.geometries.forEach(g=>g.dispose());this.geometries.clear();}
}

class BossRig {
  constructor(boss,texture,game) {
    this.boss=boss;this.spec=BOSS_RIGS[boss.theme] || BOSS_RIGS.default;
    this.bones=makeBossBones();
    game.bossRigLibrary ||= new BossRigLibrary();
    this.front=new THREE.MeshBasicMaterial({map:texture,alphaTest:.14,side:THREE.DoubleSide,forceSinglePass:true});
    this.side=new THREE.MeshStandardMaterial({map:texture,alphaTest:.14,color:0xb8b8b8,roughness:.85,metalness:.12});
    this.mesh=new THREE.SkinnedMesh(game.bossRigLibrary.get(this.spec,this.bones),[this.front,this.side]);
    this.mesh.name='连续关节首领';this.mesh.add(this.bones.root);
    this.mesh.bind(new THREE.Skeleton(this.bones.list));this.mesh.rotation.y=Math.PI;
    this.mesh.frustumCulled=false;this.mesh.visible=false;
    this.mesh.userData.dispose=()=>this.mesh.skeleton.dispose();boss.group.add(this.mesh);
    this.clock=0;this.targetL=new THREE.Vector3();this.targetR=new THREE.Vector3();this.tmp=new THREE.Vector3();this.pole=new THREE.Vector3();this.inverse=new THREE.Matrix4();
    this.feet=[-1,1].map(sign=>({sign,x:boss.x-sign*.36,z:boss.z,y:0,step:1,fromX:boss.x-sign*.36,fromZ:boss.z,toX:boss.x-sign*.36,toZ:boss.z}));
    this.lastX=boss.x;this.lastZ=boss.z;
    this.current=new Float64Array(10);this.target=new Float64Array(10);
    this.handL=new THREE.Vector3(-.94,-.03,.16);this.handR=new THREE.Vector3(.94,-.03,.16);
    this.lastMode='idle';this.update(0,{mode:'idle',elapsed:0,duration:1,style:'throw'});
  }
  update(dt,art) {
    this.clock+=dt;
    if(Math.hypot(this.boss.x-this.lastX,this.boss.z-this.lastZ)>Math.max(2,dt*35)) {
      // Authored base lengths are extended after construction; a chapter/QA
      // placement is not a several-hundred-meter walking step.
      for(const foot of this.feet) {foot.x=foot.fromX=foot.toX=this.boss.x-foot.sign*.36;foot.z=foot.fromZ=foot.toZ=this.boss.z;foot.step=1;foot.y=0;}
      this.lastX=this.boss.x;this.lastZ=this.boss.z;
    }
    const b=this.boss,B=this.bones,t=smooth(art.elapsed/Math.max(.001,art.duration));
    const T=this.target;T.fill(0);T[0]=-.10+Math.sin(this.clock*2.1)*.008;
    this.targetL.set(-.94,-.03,.16);this.targetR.set(.94,-.03,.16);
    const releasing=art.mode==='release',u=smooth(art.elapsed/(art.style==='slam'?.18:.19));
    const recovery=smooth((art.elapsed-.22)/.38),weight=releasing?1-recovery:1;
    const action=art.mode==='weapon' || art.mode==='cast' || releasing || b.attackState==='channel' || art.mode==='roar';
    if(action) {
      const p=releasing?weight:t;
      if(art.mode==='roar') {T[1]=-.08*Math.sin(t*Math.PI);this.targetL.set(-1.25,1.5,.4);this.targetR.set(1.25,1.5,.4);}
      else if(art.style==='slam') {
        this.targetL.set(-.65,2.05,.1);this.targetR.set(.65,2.05,.1);T[1]=-.12*p;T[0]=-.12*p;
        if(releasing) {T[0]=mix(-.12,-1.08,u)*weight;T[1]=mix(-.12,.65,u)*weight;
          this.targetL.set(-.6,mix(2.05,-.9,u),mix(.1,.85,u));this.targetR.copy(this.targetL);this.targetR.x=.6;}
      } else if(art.style==='sweep') {
        T[2]=mix(0,-.4,p);this.targetL.set(-.9,.7,-.4);this.targetR.set(.85,.5,.2);
        if(releasing) {T[2]=mix(-.4,.44,u)*weight;this.targetL.set(mix(-.9,.7,u),.55,mix(-.4,1.05,u));}
      } else if(art.style==='channel' || b.attackState==='channel') {
        T[1]=.08*p;this.targetL.set(-.55,.9,1.2);this.targetR.set(.55,.7,1.1);
      } else if(art.mode==='weapon' || art.releaseKind==='weapon') {
        T[1]=.06*p;this.targetL.set(-.5,.7,1.1);this.targetR.set(.6,.55,.75);
        if(b.theme==='harbor') {this.targetL.set(-.75,.35,.7);this.targetR.set(.6,.6,.5);}
        if(releasing) {const kick=Math.exp(-art.elapsed*18);T[1]=-.13*kick;T[3]=-.08*kick;T[4]=-.14*kick;}
      } else {
        T[1]=-.10*p;T[2]=.22*p;this.targetL.set(-.8,1.8,-.35);this.targetR.set(.9,.25,.35);
        if(releasing) {T[1]=mix(-.10,.18,u)*weight;T[2]=mix(.22,-.18,u)*weight;
          this.targetL.set(mix(-.8,-.4,u),mix(1.8,.75,u),mix(-.35,1.3,u));}
      }
      if(art.mode!=='weapon' && art.mode!=='cast' && b.attackState!=='channel' && art.style!=='channel' && art.mode!=='roar') {
        this.targetL.lerp(this.tmp.set(-.94,-.03,.16),recovery);this.targetR.lerp(this.tmp.set(.94,-.03,.16),recovery);
      } else if(!releasing) {
        this.targetL.lerp(this.tmp.set(-.94,-.03,.16),1-t);this.targetR.lerp(this.tmp.set(.94,-.03,.16),1-t);
      }
    }
    if(art.mode==='dash') {T[0]=-.18;T[1]=.42;this.targetL.set(-1,.2,-.2);this.targetR.set(1,.2,-.2);}
    if(art.mode==='return') {T[0]=-.18;T[1]=-.08;}
    // Exponential damping carries the present pose through an interruption.
    const blend=dt>0?1-Math.exp(-dt*(releasing?24:14)):1;
    for(let i=0;i<T.length;i++) this.current[i]=mix(this.current[i],T[i],blend);
    B.root.position.set(0,1.68+this.current[0],this.current[3]);
    B.spine.rotation.set(this.current[1],this.current[2],0);B.head.rotation.x=-this.current[1]*.35;
    if(art.style==='slam' && releasing) {
      this.inverse.makeRotationFromEuler(B.spine.rotation).setPosition(B.root.position).invert();
      this.targetL.lerp(this.tmp.set(-.6,.15,1.2).applyMatrix4(this.inverse),u*weight);
      this.targetR.lerp(this.tmp.set(.6,.15,1.2).applyMatrix4(this.inverse),u*weight);
    }
    this.handL.lerp(this.targetL,blend);this.handR.lerp(this.targetR,blend);
    B.capR.position.z=.02+this.current[4];
    solveBossLimb(B.armL,B.elbowL,this.handL,this.pole.set(-1,.1,.25),.76,.78);
    solveBossLimb(B.armR,B.elbowR,this.handR,this.pole.set(1,.1,.25),.76,.78);
    this.updateFeet(dt,art);
    B.root.updateMatrixWorld(true);
    this.front.color.copy(b.spriteMat.color).lerp(white,.8);
    this.lastMode=art.mode;this.lastX=b.x;this.lastZ=b.z;
  }
  updateFeet(dt,art) {
    const b=this.boss,B=this.bones,travel=Math.hypot(b.x-this.lastX,b.z-this.lastZ),moving=travel>1e-5;
    const running=art.mode==='dash' || art.mode==='return';
    for(const foot of this.feet) {
      const destinationX=b.x-foot.sign*.36,destinationZ=b.z;
      const drift=Math.hypot(destinationX-foot.x,destinationZ-foot.z);
      const other=this.feet[foot.sign===-1?1:0];
      if(foot.step>=1 && (drift>(running?.23:.18) || !moving && drift>.08) && other.step>=1) {
        foot.fromX=foot.x;foot.fromZ=foot.z;foot.toX=destinationX+(b.x-this.lastX)*5;foot.toZ=destinationZ+(b.z-this.lastZ)*5;foot.step=0;
      }
      const speed=travel/Math.max(.001,dt),stepTime=running?Math.max(.08,Math.min(.16,.75/Math.max(1,speed))):.24;
      foot.step=Math.min(1,foot.step+dt/stepTime);
      const t=smooth(foot.step);foot.x=mix(foot.fromX,foot.toX,t);foot.z=mix(foot.fromZ,foot.toZ,t);
      foot.y=foot.step<1?Math.sin(foot.step*Math.PI)*(running?.19:.12):0;
      this.tmp.set(-(foot.x-b.x),foot.y-(1.68+this.current[0]),-(foot.z-b.z)-this.current[3]);
      solveBossLimb(B[`thigh${foot.sign===-1?'L':'R'}`],B[`knee${foot.sign===-1?'L':'R'}`],this.tmp,this.pole.set(0,0,1),.76,.9);
    }
  }
  origin(kind='weapon') {
    const bone=kind==='weapon' && this.boss.theme==='harbor'?this.bones.muzzle:this.bones.handL;
    this.mesh.updateWorldMatrix(true,true);bone.getWorldPosition(this.tmp);
    return {x:this.tmp.x,y:this.tmp.y,z:this.tmp.z};
  }
}
export {BossRig,BossRigLibrary};
