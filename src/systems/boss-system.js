import { THREE } from '../engine/three.js';
import { EnemyEntity } from '../entities/enemy.js';
import { Audio } from '../platform/audio.js';
import {BOSS_THEMES,BOSS_COMBAT} from '../data/bosses.js';
import { disposeBranch } from '../rendering/dispose.js';
import {themedPhase,impactThemed,updateField} from './themed-boss-patterns.js';
import {beginBossWeapon,updateBossWeapon} from './boss-weapons.js';
import {repositionBoss} from './boss-movement.js';
import {updateEnemyProjectile} from '../rendering/enemy-projectile.js';
import {bossLaneZone} from './boss-pattern-zones.js';
import {BossArt} from '../rendering/boss-art.js';

/** Fixed targets, visible windups and bounded hazards, independent of decorative VFX. */
class BossSystem {
  constructor(game) {this.game=game;this.clear();}
  clear() {
    if(this.root) {this.game.scene.remove(this.root);disposeBranch(this.root);}
    this.root=null;this.phase=null;this.hazards=[];this.covers=[];this.cooldown=BOSS_COMBAT.opening;this.attackIndex=0;this.chill=0;this.weaponNext=true;
  }
  configure(boss,chapter) {
    const theme=BOSS_THEMES[chapter.biome];
    if(!theme) return;
    boss.theme=chapter.biome;boss.displayName=theme.name;boss.movementLocked=true;
    boss.art=new BossArt(boss);
    boss.patrolSide=1;boss.strafeSpeed=0;
    boss.attackTint.set(theme.color);
    boss.phaseLabel='观察预警，寻找反击时机';
    this.root=new THREE.Group();this.root.name='首领攻击预警';this.game.scene.add(this.root);
  }
  engage(boss) {
    const game=this.game,p=game.player;
    if(!boss || boss!==game.boss || boss.dead || !p || game.fsm.currentStateId!=='PLAYING') return;
    if(Math.hypot(boss.x-p.x,boss.z-p.z)>BOSS_COMBAT.range+boss.radius) return;
    game.bossEngaged=true;
  }
  damage(minimum,label,fraction=.09) {
    const game=this.game,mult=game.activeDiff?.id==='nightmare'?1.25:game.activeDiff?.id==='hard'?1.1:1;
    return game.interactions.damagePlayer(Math.max(minimum,Math.ceil(game.player.count*fraction*mult)),label);
  }
  marker(zone,color) {
    const group=new THREE.Group();
    const fill=new THREE.Mesh(new THREE.PlaneGeometry(zone.width,zone.length),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.3,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false,depthTest:true,toneMapped:false}));
    fill.renderOrder=10;
    fill.rotation.x=-Math.PI/2;
    const edge=new THREE.LineSegments(new THREE.EdgesGeometry(fill.geometry),new THREE.LineBasicMaterial({color,transparent:true,opacity:.95,depthTest:true,depthWrite:false,toneMapped:false}));
    edge.renderOrder=11;
    edge.rotation.copy(fill.rotation);group.add(fill,edge);
    const borderMat=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.95,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false,toneMapped:false});
    for(const side of [-1,1]) {
      const rail=new THREE.Mesh(new THREE.PlaneGeometry(.07,zone.length),borderMat);
      rail.rotation.x=-Math.PI/2;rail.position.set(side*zone.width/2,.01,0);rail.renderOrder=11;
      const cap=new THREE.Mesh(new THREE.PlaneGeometry(zone.width,.07),borderMat);
      cap.rotation.x=-Math.PI/2;cap.position.set(0,.01,side*zone.length/2);cap.renderOrder=11;
      group.add(rail,cap);
    }
    group.position.set(zone.x,.085,zone.z);this.root.add(group);
    return group;
  }
  remove(node) {this.root?.remove(node);disposeBranch(node);}
  contains(zone) {
    const p=this.game.player;
    return p.y<1.2 && Math.abs(p.x-zone.x)<zone.width/2+.2 && Math.abs(p.z-zone.z)<zone.length/2;
  }
  begin(boss) {
    const game=this.game, p=game.player, ch=game.currentChapter;
    // A melee charge must never cross an entire long-range engagement in half a second.
    if(boss.theme==='arctic_glacier' && this.attackIndex%2===0 && boss.z-p.z>28) {beginBossWeapon(this,boss);return;}
    const theme=BOSS_THEMES[boss.theme], attack=this.attackIndex++%2;
    boss.strafeSpeed=0;
    this.weaponNext=true;boss.attackState='windup';boss.attackProgress=0;
    const themed=themedPhase(this,boss,attack);
    if(themed) {
      this.phase=themed;boss.phaseLabel=theme.attacks[attack];
      boss.art.begin('cast',themed.duration*((themed.shots?.length || themed.balls.length) ? .3 : 1));
      game.ui.dom.expeditionHud.classList.add('hidden');return;
    }
    const laneW=ch.roadWidth/ch.lanes;
    const lane=THREE.MathUtils.clamp(Math.floor((p.x+ch.roadWidth/2)/laneW),0,ch.lanes-1);
    const lanes=[lane];
    if(boss.hp/boss.maxHp<.5 && attack===1 && ch.lanes>=3) lanes.push((lane+1)%ch.lanes);
    const minZ=p.z-7, maxZ=boss.z+5;
    let zones=lanes.map(i=>bossLaneZone(ch,i,(minZ+maxZ)/2,maxZ-minZ));
    if(boss.theme==='harbor' && attack===1) zones=[{x:(p.x>=0?1:-1)*ch.roadWidth/4,z:(minZ+maxZ)/2,width:ch.roadWidth/2-.35,length:maxZ-minZ}];
    const kind=boss.theme==='harbor' ? attack===0?'cannon':'chain' : attack===0?'charge':'fissure';
    const duration=kind==='charge'?1.5:1.35;
    this.phase={kind,elapsed:0,duration,zones,impactZ:p.z,markers:zones.map(z=>this.marker(z,theme.color)),start:{x:boss.x,z:boss.z},target:{x:zones[0].x,z:p.z-3},balls:[]};
    boss.art.begin('cast',kind==='cannon'?duration*.3:duration);
    if(kind==='cannon') {
      const boats=game.world.river?.boats || [];
      const ship=[...boats].sort((a,b)=>Math.abs(a.z-boss.z)-Math.abs(b.z-boss.z))[0];
      this.phase.launch={x:ship?.x || ch.roadWidth/2+8,y:1.5,z:boss.z+4};
      for(const zone of zones) {
        const ball=new THREE.Mesh(new THREE.SphereGeometry(.19,10,8),new THREE.MeshBasicMaterial({color:'#FFE3B0'}));
        ball.visible=false;this.root.add(ball);this.phase.balls.push(ball);
      }
    }
    boss.phaseLabel=`${theme.attacks[attack]} · ${kind==='chain'?'移向另一侧':'离开亮起的区域'}`;
    game.ui.dom.expeditionHud.classList.add('hidden');
  }
  impact(boss,phase) {
    const game=this.game;
    if(!phase.fired) boss.art.release('cast');
    if(impactThemed(this,boss,phase)) {game.world.shake(.2,.18);Audio.playExplosion();return;}
    if(phase.kind==='charge') {
      phase.elapsed=0;phase.duration=.55;phase.dashing=true;
      boss.art.begin('dash');
      boss.phaseLabel='冰脊冲锋 · 侧移闪避';return;
    }
    for(let i=0;i<phase.zones.length;i++) {
      const zone=phase.zones[i];
      game.vfx.shockwave(zone.x,.14,game.player.z,phase.kind==='fissure'?'#A5EEFF':'#FFBA6B',zone.width,.5);
      if(phase.kind==='fissure') {
        phase.markers[i].children[0].material.opacity=.42;
        this.hazards.push({kind:'fissure',zone,marker:phase.markers[i],life:3,tick:0});
      } else {
        if(this.contains(zone)) this.damage(2,'舰长攻击');
        this.remove(phase.markers[i]);
      }
    }
    phase.balls.forEach(ball=>this.remove(ball));
    game.world.shake(.2,.18);Audio.playExplosion();
    this.recover(boss);
  }
  recover(boss) {
    this.phase=null;this.cooldown=boss.hp/boss.maxHp<.5?1.05:BOSS_COMBAT.recovery;
    boss.attackState='ready';boss.attackProgress=0;
    boss.vulnerableTimer=1.25;boss.phaseLabel='破绽显露 · 伤害 +20%';
  }
  update(dt) {
    if(this.game.fsm.currentStateId!=='PLAYING') return;
    this.updateCombat(dt);
    const boss=this.game.boss;
    if(boss?.art && !boss.dead && this.game.bossEngaged) boss.art.update(dt,this.phase);
  }
  updateCombat(dt) {
    const game=this.game,boss=game.boss;
    if(game.fsm.currentStateId!=='PLAYING') return;
    if(!boss || boss.dead) {if(this.root) this.clear();return;}
    this.engage(boss);
    if(!game.bossEngaged) return;
    if(!boss.theme) {this.updateClassic(boss,dt);return;}
    this.chill=Math.max(0,this.chill-dt);
    boss.vulnerableTimer=Math.max(0,(boss.vulnerableTimer || 0)-dt);
    for(let i=this.hazards.length-1;i>=0;i--) {
      const hazard=this.hazards[i];hazard.life-=dt;hazard.tick-=dt;
      if(hazard.life<=0) {this.remove(hazard.marker);this.hazards.splice(i,1);continue;}
      updateField(this,hazard,dt);
    }
    const phase=this.phase;
    if(!phase) {
      const channel=this.hazards.find(h=>h.kind==='drain');
      if(!channel && boss.art.canMove()) repositionBoss(boss,game.currentChapter,dt);
      else boss.strafeSpeed=0;
      boss.attackState=channel?'channel':'ready';boss.attackProgress=channel?1-channel.life/2.4:0;
      this.cooldown-=dt;
      if(this.cooldown<=0 && !this.hazards.length) {
        if(this.weaponNext) beginBossWeapon(this,boss);else this.begin(boss);
      }
      else if(!boss.vulnerableTimer) boss.phaseLabel=this.chill>0?'寒意侵袭 · 离开冰面':'移动躲避，准备下一轮攻击';
      return;
    }
    phase.elapsed+=dt;
    if(phase.kind==='weapon') {updateBossWeapon(this,boss,phase);return;}
    const t=Math.min(1,phase.elapsed/phase.duration);
    boss.attackProgress=t;boss.attackState=phase.dashing?'dash':phase.returning?'return':'windup';
    if(phase.returning) {
      boss.x=THREE.MathUtils.lerp(phase.from.x,phase.start.x,t);
      boss.z=THREE.MathUtils.lerp(phase.from.z,Math.max(phase.start.z,game.player.z+14),t);
      boss.group.position.set(boss.x,0,boss.z);
      if(t===1) {boss.art.begin('settle');this.recover(boss);}
    } else if(phase.dashing) {
      boss.x=THREE.MathUtils.lerp(phase.start.x,phase.target.x,t);
      boss.z=THREE.MathUtils.lerp(phase.start.z,phase.target.z,t);
      boss.group.position.set(boss.x,0,boss.z);
      if(!phase.hit && Math.abs(game.player.x-phase.target.x)<phase.zones[0].width/2+.2 && Math.abs(boss.z-game.player.z)<boss.radius+1 && game.player.y<1.2) {this.damage(3,'冰脊冲锋');phase.hit=true;}
      if(t===1) {
        phase.markers.forEach(m=>this.remove(m));
        phase.dashing=false;phase.returning=true;phase.elapsed=0;phase.duration=.9;phase.from={x:boss.x,z:boss.z};
        boss.art.begin('return');
        boss.phaseLabel='冲锋结束 · 准备反击';
      }
    } else {
      phase.markers.forEach(marker=>{marker.children[0].material.opacity=.18+.18*Math.sin(t*Math.PI*5)**2;});
      const flight=Math.max(0,(t-.3)/.7);
      if((phase.balls.length || phase.shots?.length) && flight>0 && !phase.fired) {
        phase.fired=true;boss.art.release('cast');
      }
      phase.balls.forEach((ball,i)=>{const a=phase.launch,z=phase.zones[i];ball.visible=flight>0;ball.position.set(THREE.MathUtils.lerp(a.x,z.x,flight),THREE.MathUtils.lerp(a.y,.1,flight)+Math.sin(flight*Math.PI)*5,THREE.MathUtils.lerp(a.z,phase.impactZ,flight));});
      if(phase.shots) {
        for(const shot of phase.shots) {
          shot.projectile.visible=flight>0;shot.projectile.userData.trail.visible=flight>0;
          if(flight>0) updateEnemyProjectile(game,shot,flight);
        }
      }
      if(t===1) this.impact(boss,phase);
    }
  }

  updateClassic(e,dt) {
    const game=this.game,p=game.player, halfW=game.currentChapter.roadWidth/2,diff=game.activeDiff;
    e.stompCooldown-=dt;
    if(e.stompCooldown<=0) {
      e.stompCooldown=2.4;game.vfx.shockwave(e.x,.12,e.z,'#FF2A55',5.8,.48);
      game.world.shake(.32,.3);Audio.playExplosion();
      if(Math.hypot(p.x-e.x,p.z-e.z)<6.4 && p.y<1.2) game.interactions.damagePlayer(3,'震地冲击');
    }
    e.summonCooldown-=dt;
    if(e.summonCooldown<=0) {
      e.summonCooldown=diff.summonInterval || 3.8;e.summonWaveCount++;
      for(const ox of [-3,-1.6,0,1.6,3]) game.enemies.push(new EnemyEntity(game.scene,'LittleEnemy',THREE.MathUtils.clamp(e.x+ox,-halfW+.6,halfW-.6),e.z-2.2,1.35*diff.hpMult,null,false,diff.speedMult));
      if(e.summonWaveCount%2===0) game.enemies.push(new EnemyEntity(game.scene,'PanHuEnemy',THREE.MathUtils.clamp(e.x,-halfW+.8,halfW-.8),e.z-2.6,1.25*diff.hpMult,null,false,diff.speedMult));
      game.vfx.shockwave(e.x,.14,e.z-1.5,'#0BF8FE',4.8,.45);
      game.hud.spawnFloater(e.x,3.1,e.z,'BOSS 召唤尸潮!','#FF9E1B',20,1);
    }
    if(game.currentChapter.id>=4) {
      e.meteorCooldown-=dt;
      if(e.meteorCooldown<=0) {
        e.meteorCooldown=5.2;
        const x=THREE.MathUtils.clamp(p.x,-halfW+1.2,halfW-1.2),z=Math.min(e.z-2.5,p.z+1.8);
        game.pendingMeteors.push({x,z,timer:1.15});game.vfx.spawnAirstrikeTelegraph(x,z,1.15);
      }
    }
  }
}
export { BossSystem };
