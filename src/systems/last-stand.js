import {ROUTE_BUDGET} from '../data/route-packs.js';
import {createLaneWarning} from '../rendering/lane-warning.js';
import {disposeBranch} from '../rendering/dispose.js';
import {Audio} from '../platform/audio.js';

const events={
  harbor:['舰炮支援','#60eace','support'],
  arctic_glacier:['冰层断裂','#99deff','ice'],
  glacier_bastion:['冰层断裂','#99deff','ice'],
  desert_ruins:['流沙塌陷','#ffd096','sand'],
  sunset_canyon:['峡谷落石','#ffae70','rock'],
  lava_foundry:['熔岩喷发','#ff733c','lava'],
  toxic_swamp:['毒雾泄漏','#c3ed62','toxic'],
  overgrown_city:['废车殉爆','#ffac66','rock'],
  orbital_deck:['轨道支援','#60eace','support']
};

// A single burst before the boss. Both the horde and later patrols share the live cap.
class LastStand {
  constructor(game) {this.game=game;this.clear();}
  clear() {
    if(this.marker) {this.marker.removeFromParent();disposeBranch(this.marker);}
    this.marker=null;this.zone=null;this.started=false;this.finished=false;this.hint='';
  }
  get danger() {return !!this.marker && this.kind!=='support';}
  finish() {this.clear();this.finished=true;}
  update(blocked) {
    const g=this.game,p=g.player,ch=g.currentChapter,remaining=ch.length-p.z;
    if(this.finished || remaining>184) return;
    if(g.bossEngaged || remaining<87) return this.finish();
    if(!this.started) {
      if(blocked || remaining<135) return;
      const living=g.enemies.filter(e=>!e.dead && e.expedition).length;
      const count=Math.min(26,ROUTE_BUDGET.maxAlive-living);
      if(count<8) return;
      this.started=true;
      for(let i=0;i<count;i++) {
        const x=((i%6+.5)/6-.5)*ch.roadWidth*.88;
        const e=g.levels.spawnEnemy('LittleEnemy',x,p.z+37+Math.floor(i/6)*3+(i%2)*1.4,
          (ch.hpScale || 1)*g.activeDiff.hpMult*.42,g.activeDiff.speedMult);
        e.expedition=true;e.spawnFade=0;
      }
      const supply=Math.min(40,100-g.skillEnergy);
      g.skillEnergy+=supply;
      [this.name,this.color,this.kind]=events[ch.biome] || ['桥面坍塌','#ff8761','rock'];
      this.center=p.z+32;
      this.hint=supply?'尸潮来袭 · 充能 +'+supply:'尸潮来袭 · 轰炸就绪';
      Audio.playCrossing();
    }
    const dz=this.center-p.z;
    const occupied=blocked || ['charge','iceCrossing','convoy','relayBreach'].includes(g.expedition.events.active?.kind);
    if(this.danger && occupied) return this.finish();
    if(!this.marker && dz<26) {
      // A checkpoint jump can skip the warning window entirely.
      if(dz<18) return this.finish();
      // Do not draw an unsafe zone under another mandatory lane objective.
      if(occupied) this.kind='support';
      const ally=this.kind==='support',w=ch.roadWidth/2;
      if(ally && !['harbor','orbital_deck'].includes(ch.biome)) {this.name='火力支援';this.color='#60eace';}
      // Include the middle lane (or seam) without moving the outer edge off the road.
      const middle=ch.lanes%2?w/ch.lanes:.5;
      const side=p.x>=0?1:-1;
      this.zone={x:ally?0:side*(w-middle)/2,width:ally?2*w:w+middle,length:9,z:this.center};
      this.marker=createLaneWarning(this.zone,this.color);g.scene.add(this.marker);
      this.hint=this.name+(ally?' · 引敌入圈':side>0?' · 向右避开':' · 向左避开');
      if(!ally) Audio.playBossWindup('slam');
    }
    if(this.marker) this.marker.children[0].material.opacity=.16+.09*Math.sin(g.runTime*12);
    if(dz<=(this.kind==='support'?10:3)) {
      const {x,width,z}=this.zone;
      const ally=this.kind==='support';
      if(ally || this.kind==='lava' || this.kind==='rock') {
        g.vfx.explode(x,.25,z,{type:ally?'airstrike':'fire',radius:width*.52,scale:1.05});
      }
      g.vfx.shockwave(x,.16,z,this.color,width*.6,.48);
      g.vfx.burst(x,.45,z,this.color,26,7,1.1);
      g.world.shake(.18,.2);Audio.playExplosion();
      if(ally) {
        for(const e of g.enemies) if(!e.dead && !e.isBoss && Math.abs(e.z-z)<5.5)
          g.combat.damageEnemy(e,180*(ch.hpScale || 1));
      } else if(Math.abs(p.x-x)<width/2 && p.y<1.2) {
        const lava=this.kind==='lava';
        const loss=Math.max(lava?2:1,Math.ceil(p.count*(lava?.15:.1)));
        const hit=g.interactions.damagePlayer(loss,this.name,{obstacle:true});
        if(hit===true) {
          if(this.kind==='ice' || this.kind==='sand') g.bosses.chill=1.1;
          if(this.kind==='toxic') g.skillEnergy=Math.max(0,g.skillEnergy-10);
        }
      }
      this.finish();
    }
  }
}
export {LastStand};
