import {Audio} from '../platform/audio.js';

// Horizontal aim is the player's only targeting input. The three bands never overlap.
class BossParts {
  constructor(system,boss) {
    this.system=system;this.boss=boss;this.phase=1;
    const offset=Math.min(1.12,boss.radius*.7);
    this.parts=[
      ['gun','肩炮',offset,.73,.075,'#ffc572'],
      ['arm','重臂',-offset,.54,.085,'#81ddff'],
      ['heart','胸甲',0,.61,.105,'#ff8979']
    ].map(([id,name,dx,height,ratio,color])=>{
      const marker=system.game.skillFxArt.mesh(9,true);
      marker.name=name;marker.visible=false;marker.material.color.set(color);
      system.root.add(marker);
      return {id,name,dx,height,ratio,color,marker,remaining:1};
    });
    [this.gun,this.arm,this.heart]=this.parts;
    this.radius=offset*.5;
  }
  update() {
    const b=this.boss,g=this.system.game,ratio=b.hp/b.maxHp;
    const next=ratio<=.35?3:ratio<=.7?2:1;
    if(next>this.phase) {
      this.phase=next;
      g.vfx.shockwave(b.x,.22,b.z,'#ff914f',4,.48);
      g.world.shake(.16,.15);
      if(next===3) this.heart.remaining=0;
    }
    for(const part of this.parts) {
      const m=part.marker;
      m.visible=this.phase>=2 && (part.remaining>0 || part===this.heart);
      if(!m.visible) continue;
      m.position.set(b.x+part.dx,b.spriteH*part.height,b.z-.24);
      m.scale.setScalar((part.remaining?.58:.93)+Math.sin(g.runTime*9)*.08);
      m.quaternion.copy(g.camera.quaternion);m.material.opacity=part.remaining?.76:1;
    }
  }
  hit(bullet) {
    if(this.phase<2 || bullet.isTankShell || bullet.isDroneBolt || !(bullet.dmg>0)) return 1;
    const b=this.boss,g=this.system.game;
    const part=this.parts.find(p=>Math.abs(bullet.x-b.x-p.dx)<=this.radius);
    if(!part) return 1;
    if(!part.remaining) return part===this.heart?1.5:1;
    part.remaining=Math.max(0,part.remaining-bullet.dmg*(1+(bullet.armorPierce||0))/(part.ratio*b.maxHp));
    if(!part.remaining) {
      const pos=part.marker.position;
      g.vfx.burst(pos.x,pos.y,pos.z,part.color,20,5,.6);
      g.world.shake(.2,.16);Audio.playExplosion();
      g.hud.spawnFloater(pos.x,pos.y,pos.z,part.name+'击破',part.color,20,1);
      if(part===this.gun && this.system.phase?.kind==='weapon' && !this.system.phase.fired) {
        this.system.interrupt(b);
      }
    }
    return 1;
  }
}
export {BossParts};
