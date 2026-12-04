import { THREE } from '../engine/three.js';
import { ObjectPool } from '../core/runtime.js';
import { SHOT_STYLES } from '../data/skill-effects.js';

class SkillEffects {
  constructor(game,art) {
    this.game=game;this.art=art;this.statuses=new Map();
    this.bursts=new ObjectPool(()=>{
      const mesh=art.mesh(9,true);mesh.visible=false;game.scene.add(mesh);
      return {mesh,life:0,duration:0,size:1};
    },effect=>{effect.mesh.visible=false;});
    this.statusPool=new ObjectPool(()=>{
      const cold=art.mesh(14,true),fire=art.mesh(15,true);
      const root=new THREE.Group();root.add(cold,fire);root.visible=false;game.scene.add(root);
      return {root,cold,fire,enemy:null};
    },effect=>{effect.root.visible=false;effect.enemy=null;});
  }

  spawn(cell,x,y,z,size=1,duration=.26) {
    const limit=this.game.quality.level==='low'?12:this.game.quality.level==='medium'?24:32;
    if(!this.art.ready || this.bursts.active.length>=limit) return;
    const effect=this.bursts.acquire();effect.life=effect.duration=duration;effect.size=size;
    effect.mesh.geometry=this.art.geometries[cell];effect.mesh.material.opacity=.85;
    effect.mesh.position.set(x,y,z);effect.mesh.scale.setScalar(size*.65);
    effect.mesh.quaternion.copy(this.game.camera.quaternion);effect.mesh.visible=true;
    return effect;
  }

  impact(enemy,bullet) {
    const style=SHOT_STYLES[bullet.shotStyle];
    if(!style || (enemy.nextSkillImpactAt || 0)>this.game.runTime) return;
    enemy.nextSkillImpactAt=this.game.runTime+.1;
    this.spawn(style.impact,enemy.x,enemy.spriteH*.5,enemy.z,style.width*1.6);
    if(bullet.cold && bullet.fire) this.spawn(10,enemy.x+.2,enemy.spriteH*.4,enemy.z,1.1);
  }

  burst(kind,x,z,radius) {
    const frost=kind==='shock',storm=frost && this.game.builds.has('thunderhead');
    this.spawn(storm?11:frost?9:10,x,.65,z,Math.min(5,radius*1.25),.42);
    if(frost && this.game.builds.has('absoluteZero')) this.spawn(14,x,.65,z,radius*1.1,.7);
    if(storm) {
      for(let i=0;i<3;i++) {
        const angle=i*Math.PI*2/3;
        this.game.vfx.spawnLightning(x,3.4,z,x+Math.cos(angle)*radius,.15,z+Math.sin(angle)*radius,'#C6A1FF',.2);
      }
    }
  }

  update(dt) {
    const game=this.game;
    if(game.fsm.currentStateId!=='PLAYING') return;
    for(let i=this.bursts.active.length-1;i>=0;i--) {
      const effect=this.bursts.active[i];effect.life-=dt;
      if(effect.life<=0) {this.bursts.releaseAt(i);continue;}
      const progress=1-effect.life/effect.duration;
      effect.mesh.scale.setScalar(effect.size*(.65+progress*.5));
      effect.mesh.material.opacity=.85*(1-progress);
      effect.mesh.quaternion.copy(game.camera.quaternion);
    }
    for(const [enemy,effect] of this.statuses) {
      const status=game.builds.effects.get(enemy);
      if(enemy.dead || !status || enemy.z<game.player.z-8 || enemy.z>game.player.z+48) {
        const index=this.statusPool.active.indexOf(effect);this.statusPool.releaseAt(index);this.statuses.delete(enemy);
      }
    }
    for(const [enemy,status] of game.builds.effects) {
      if(!this.art.ready || enemy.dead || (!status.cold && !status.burn) || enemy.z<game.player.z-8 || enemy.z>game.player.z+48) continue;
      let effect=this.statuses.get(enemy);
      if(!effect) {
        const limit=game.quality.level==='low'?10:20;
        if(this.statuses.size>=limit) continue;
        effect=this.statusPool.acquire();effect.enemy=enemy;this.statuses.set(enemy,effect);
      }
      effect.root.visible=true;effect.root.position.set(enemy.x,0,enemy.z);
      const scale=Math.max(1.1,Math.min(2.5,enemy.radius*2.2));
      effect.cold.visible=status.cold>0;effect.fire.visible=status.burn>0;
      effect.cold.position.y=.3;effect.cold.scale.setScalar(scale);
      effect.fire.position.y=.5;effect.fire.scale.setScalar(scale*(.95+Math.sin(game.runTime*11)*.07));
      effect.cold.material.opacity=.72;effect.fire.material.opacity=.8;
      effect.cold.quaternion.copy(game.camera.quaternion);effect.fire.quaternion.copy(game.camera.quaternion);
    }
    this.syncDrones();
  }

  syncDrones() {
    const player=this.game.player;
    if(!player) return;
    const kind=this.game.builds.has('assaultWing')?'assault':this.game.builds.has('supplyWing')?'supply':null;
    for(const drone of player.drones) {
      if(kind && !drone.userData.evolvedFigure) {
        const figure=this.art.mesh();figure.position.set(0,.7,0);figure.rotation.y=Math.PI;figure.scale.set(1.4,1.4,1);
        drone.userData.bodyGroup.add(figure);drone.userData.evolvedFigure=figure;
      }
      const figure=drone.userData.evolvedFigure;
      if(figure) {figure.geometry=this.art.geometries[kind==='assault'?13:12];figure.visible=!!kind && this.art.ready;}
      drone.userData.art.figure.visible=!kind || !this.art.ready;
      drone.userData.muzzleSprite.material.color.set(kind==='assault'?'#FFB047':kind==='supply'?'#80F1AC':'#69DFFF');
    }
  }

  clear() {this.bursts.clear();this.statusPool.clear();this.statuses.clear();}
}

export { SkillEffects };
