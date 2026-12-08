import {THREE} from '../engine/three.js';
import {Assets} from '../assets/asset-store.js';
import {ENEMY_MOTION} from '../data/enemy-motion.js';
import {ENEMY_MOTION_FIELD} from '../data/enemy-motion-field.js';
import {isRangedAttack,isChannel,ENEMY_ATTACKS} from '../data/enemy-tactics.js';
import {SpatialSequenceView} from './spatial-sequence-view.js';
import {SpatialMotionFields} from './spatial-motion-fields.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const ENTER=.08,FOLLOW=.38,EXIT=.1;
// Combat owns the release/contact events. Recovery has its own short clock,
// so a flying projectile never holds its caster in a frozen aiming pose.
class EnemyAttackArt {
  constructor(enemy,game) {
    this.enemy=enemy;this.game=game;this.clips=ENEMY_MOTION[enemy.typeId] || ENEMY_MOTION.LittleEnemy;
    game.enemyMotionFields ||= new SpatialMotionFields(ENEMY_MOTION_FIELD);
    this.view=new SpatialSequenceView(enemy,this.clips,game,game.enemyMotionFields.get(ENEMY_MOTION[enemy.typeId]?enemy.typeId:'LittleEnemy'),
      {spanScale:1.4,segments:16,name:'怪物攻击连续姿态'});
    this.point=new THREE.Vector3();this.active=false;this.mode='idle';this.frameFloat=0;
  }
  begin(cast) {
    this.cast=cast;this.active=true;this.mode='windup';this.frameFloat=0;this.age=0;
    this.walkFrame=this.enemy.lastFrameIdx%this.enemy.frames;
    // Never pop from a fallback body into the middle of a delayed atlas.
    this.enabled=!!Assets.loadedKeys[this.clips.attack.key];this.draw();
  }
  release(frame=6,overshoot=0,advancedDt=0) {
    if(!this.active || this.mode!=='windup')return;
    this.mode='follow';this.followStart=frame;this.frameFloat=frame;
    this.age=Math.max(0,overshoot)-advancedDt;
    this.enemy.attackState='recover';this.draw();
  }
  origin() {
    const e=this.enemy,clip=this.clips.attack,[u,v]=clip.origin,[,,w,h]=clip.frames[clip.release];
    this.point.set(-(u*w-clip.root)/clip.standing*e.spriteH,(clip.ground-v*h)/clip.standing*e.spriteH,-.12);
    e.group.position.set(e.x,0,e.z);e.group.updateWorldMatrix(true,false);this.point.applyMatrix4(e.group.matrixWorld);
    return {x:this.point.x,y:this.point.y,z:this.point.z};
  }
  update(dt) {
    if(!this.active || this.disposed)return;
    if(this.enemy.dead) {this.cancel();return;}
    if(this.mode==='windup') {
      const c=this.cast,elapsed=Math.max(0,c.total-c.timer);
      if(c.phase==='dash') {this.frameFloat=5+2*clamp(elapsed/c.total);this.age+=dt;}
      else {
        const t=clamp(elapsed/(c.launchDelay || c.total));this.age=elapsed;
        const contact=isRangedAttack(c.kind) || isChannel(c.kind) || ENEMY_ATTACKS[c.kind].dash?5:6;
        // Slow weight transfer, then a fast strike; never hold the last card
        // for the whole warning and switch abruptly at damage time.
        this.frameFloat=t<.7?4*t/.7:4+(contact-4)*(t-.7)/.3;
      }
    } else {
      this.age=Math.max(0,this.age+dt);
      const t=clamp(this.age/FOLLOW);
      this.frameFloat=this.followStart+(11-this.followStart)*Math.sin(t*Math.PI/2);
      if(this.age>=FOLLOW+EXIT) {this.cancel();return;}
      if(this.age>=FOLLOW)this.mode='exit';
    }
    this.draw();
  }
  draw() {
    if(!this.enabled) {this.view.mesh.visible=false;this.enemy.spriteMesh.visible=true;return;}
    if(this.mode==='windup' && this.age<ENTER) {
      this.view.setFrame('walk',this.walkFrame,'attack',0,clamp(this.age/ENTER));
    } else if(this.mode==='exit') {
      this.view.setFrame('attack',11,'walk',this.walkFrame,clamp((this.age-FOLLOW)/EXIT));
    } else {
      const frame=Math.min(11,Math.floor(this.frameFloat));
      this.view.setFrame('attack',frame,'attack',Math.min(11,frame+1),this.frameFloat-frame);
    }
  }
  cancel() {
    if(this.active) {
      this.enemy.movementLocked=this.cast.lockedBefore;
      this.enemy.attackState='ready';this.enemy.attackProgress=0;
    }
    this.active=false;this.mode='idle';this.view.mesh.visible=false;
    this.enemy.spriteMesh.visible=true;
  }
  dispose() {if(this.disposed)return;this.cancel();this.disposed=true;this.view.dispose();}
}
export {EnemyAttackArt};
