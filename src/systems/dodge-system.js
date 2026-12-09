import {COUNTER} from '../data/formations.js';
const DODGE = { distance:2.6, duration:.24, invulnerability:.2, perfectWindow:.12, cooldown:3.2, energy:12 };

class DodgeSystem {
  constructor(game) {this.game=game;this.clear();}
  clear() {
    if(this.game.player) this.game.player.dodgeX=null;
    if(this.game.player) this.game.player.counterReady=false;
    this.counterTimer=0;this.counterVolleys=0;
    this.active=false;this.elapsed=0;this.cooldown=0;this.rewarded=false;this.perfectCount=0;
    this.resetDirection();
  }
  resetDirection() {this.lastDirection=0;this.lastIntentAt=-Infinity;}
  setDirection(direction) {if(direction) {this.lastDirection=Math.sign(direction);this.lastIntentAt=this.game.runTime;}}
  trigger(direction) {
    const game=this.game,p=game.player;
    if(game.fsm.currentStateId!=='PLAYING' || !p || p.count<=0 || this.cooldown>0 || this.active || game.subFsm.currentStateId==='FLYING') return false;
    const input=(game.keys.left?1:0)-(game.keys.right?1:0);
    const drag=Math.abs(p.targetX-p.x)>.15 ? Math.sign(p.targetX-p.x) : 0;
    const recent=game.runTime-this.lastIntentAt<.5 ? this.lastDirection : 0;
    const side=Math.sign(direction || input || drag || recent || (p.x>=0?-1:1));
    const limit=p.steeringLimit(game.currentChapter.roadWidth/2);
    this.from=p.x;this.to=Math.max(-limit,Math.min(limit,p.x+side*DODGE.distance));
    if(Math.abs(this.to-this.from)<.25) return false;
    this.active=true;this.elapsed=0;this.cooldown=DODGE.cooldown;this.rewarded=false;
    game.vfx.shockwave(p.x,.09,p.z,'#A3F5FF',1.1,.22);game.ui.syncDodgeUi();return true;
  }
  update(dt) {
    if(this.game.fsm.currentStateId!=='PLAYING') return;
    const p=this.game.player;
    this.counterTimer=Math.max(0,this.counterTimer-dt);p.counterReady=this.counterTimer>0;
    this.cooldown=Math.max(0,this.cooldown-dt);
    if(this.active) {
      this.elapsed=Math.min(DODGE.duration,this.elapsed+dt);
      const t=this.elapsed/DODGE.duration, eased=t*t*(3-2*t);
      p.dodgeX=this.from+(this.to-this.from)*eased;p.targetX=p.dodgeX;
      if(this.elapsed>=DODGE.duration) this.active=false;
    } else p.dodgeX=null;
    this.game.ui.syncDodgeUi();
  }
  avoidsDamage() {return this.active && this.elapsed<=DODGE.invulnerability;}
  evade() {
    if(this.rewarded || this.elapsed>DODGE.perfectWindow) return;
    this.rewarded=true;this.perfectCount++;
    this.counterTimer=COUNTER.duration;this.game.player.counterReady=true;
    this.game.player.triggerLevelUpRing('#FFE29B');
    const game=this.game,before=game.skillEnergy;
    game.skillEnergy=Math.min(100,before+DODGE.energy);
    const gain=game.skillEnergy-before;
    game.ui.syncSkillUi();
    game.hud.spawnFloater(game.player.x,game.player.y+2.5,game.player.z,`精准闪避${gain?` +${gain}充能`:''}`,'#A3F5FF',21,1);
  }
  consumeCounter() {
    if(this.counterTimer<=0 || this.game.fsm.currentStateId!=='PLAYING') return false;
    this.counterTimer=0;this.counterVolleys++;this.game.player.counterReady=false;return true;
  }
}
export { DodgeSystem, DODGE };
