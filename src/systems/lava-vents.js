import {createLaneWarning} from '../rendering/lane-warning.js';
import {disposeBranch} from '../rendering/dispose.js';
import {Audio} from '../platform/audio.js';

// Chapter 6 only. Leave room for both the train crossing and the route forks.
const VENTS=[176,360,508,550,768,900,1098,1138,1292];
const LEAD=22;
const LANES=['左','中','右'];

class LavaVents {
  constructor(game,seed) {
    this.game=game;
    this.side=seed%2?0:2;
    this.index=0;this.markers=[];this.hint='';
  }
  clear() {
    for(const marker of this.markers) {
      marker.removeFromParent();
      disposeBranch(marker);
    }
    this.markers=[];this.hint='';
  }
  laneAt(x) {
    const w=this.game.currentChapter.roadWidth/3;
    return x>w/2?0:x< -w/2?2:1;
  }
  warn(z) {
    const g=this.game,ch=g.currentChapter;
    const current=this.laneAt(g.player.x);
    const safe=current===1?this.side:2-current;
    this.side=2-safe;
    this.hint=this.index===0?`熔岩喷发 · 离开${LANES[current]}道`:`熔岩喷发 · 走${LANES[safe]}道`;
    for(let i=0;i<3;i++) {
      const danger=this.index===0?i===current:i!==safe;
      const x=g.levels.laneX(ch,i);
      const marker=createLaneWarning({x,z,width:ch.roadWidth/3,length:8},danger?'#ff5528':'#44ffbe');
      marker.userData.danger=danger;
      g.worldGroup.add(marker);this.markers.push(marker);
    }
    Audio.playBossWindup('slam');
  }
  update(blocked) {
    const g=this.game,p=g.player;
    if(this.index===VENTS.length || g.fsm.currentStateId!=='PLAYING' || g.countdown>0 || !p || p.count<=0) return;
    if(g.bossEngaged) {this.clear();this.index=VENTS.length;return;}
    // Skip missed cues (including mid-route previews). Never hit without warning.
    while(!this.markers.length && this.index<VENTS.length && VENTS[this.index]-p.z<LEAD*.75) this.index++;
    if(this.index===VENTS.length) return;
    const z=VENTS[this.index],remaining=z-p.z;
    if(remaining>LEAD) return;
    if(blocked) {this.clear();this.index++;return;}
    if(!this.markers.length) this.warn(z);
    const pulse=.5+.5*Math.sin(g.runTime*14);
    const progress=1-Math.max(0,remaining)/LEAD;
    for(const marker of this.markers) {
      // The warning contracts onto the exact line where the lane is checked.
      marker.scale.z=1-.85*progress;
      marker.children[0].material.opacity=marker.userData.danger ? .16+.18*pulse+.25*progress : .22;
      marker.children[1].material.opacity=.7+.3*pulse;
    }
    if(remaining>0) return;
    for(const marker of this.markers) if(marker.userData.danger) {
      const x=marker.position.x;
      g.vfx.explode(x,.15,z,{type:'fire',radius:1.65,scale:.9});
      g.vfx.burst(x,.45,z,'#ffac39',16,8,.8);
    }
    Audio.playExplosion();
    if(p.y<1.2 && this.markers[this.laneAt(p.x)].userData.danger) {
      const loss=Math.ceil(p.count/(z<g.currentChapter.baseLength ? 4 : 3));
      g.interactions.damagePlayer(Math.max(2,loss),'熔岩喷发',{obstacle:true});
    }
    this.clear();this.index++;
  }
}
export {LavaVents};
