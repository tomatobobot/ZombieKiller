import {createLaneWarning} from '../rendering/lane-warning.js';
import { THREE } from '../engine/three.js';
import { Audio } from '../platform/audio.js';
import {BOSS_THEMES,BOSS_COMBAT,BOSS_DAMAGE} from '../data/bosses.js';
import { disposeBranch } from '../rendering/dispose.js';
import {themedPhase,impactThemed,updateField} from './themed-boss-patterns.js';
import {beginBossWeapon,updateBossWeapon,leadTargetZ} from './boss-weapons.js';
import {repositionBoss} from './boss-movement.js';
import {updateEnemyProjectile} from '../rendering/enemy-projectile.js';
import {bossLaneZone} from './boss-pattern-zones.js';
import {BossArt} from '../rendering/boss-art.js';
import {SkillFxArt} from '../rendering/skill-fx-art.js';
import {BOSS_ATTACK_STYLES,bossReleaseAt} from '../data/boss-attacks.js';
import {createEnemyProjectile} from '../rendering/enemy-projectile.js';
import {createBossFieldView,updateBossFieldView,createBossSweepView,updateBossSweepView} from '../rendering/boss-attack-view.js';
import {BossShoulder,GLACIER_SHOULDER_CHAPTER} from './boss-shoulder.js';

import {BossParts} from './boss-parts.js';

const GLACIER_DASH_DURATION=.55;

/** Fixed targets, visible windups and bounded hazards, independent of decorative VFX. */
class BossSystem {
  constructor(game) {this.game=game;this.clear();}
  clear() {
    if(this.root) {this.game.scene.remove(this.root);disposeBranch(this.root);}
    this.root=null;this.phase=null;this.hazards=[];this.covers=[];this.cooldown=BOSS_COMBAT.opening;this.attackIndex=0;this.chill=0;this.weaponNext=true;this.enrageTimer=0;
  }
  configure(boss,chapter) {
    const theme=BOSS_THEMES[chapter.biome];
    if(!theme) return;
    boss.theme=chapter.biome;boss.displayName=theme.name;boss.movementLocked=true;
    boss.art=new BossArt(boss,this.game);
    this.game.bossFxArt ||= new SkillFxArt({key:'boss_projectiles_v1',columns:4,rows:3});
    boss.patrolSide=1;boss.strafeSpeed=0;
    boss.attackTint.set(theme.color);
    boss.phaseLabel='观察预警，寻找反击时机';
    this.root=new THREE.Group();this.root.name='首领攻击预警';this.game.scene.add(this.root);
    if(chapter.id===GLACIER_SHOULDER_CHAPTER) boss.shoulder=new BossShoulder(this.game,boss,this.root);
    else boss.parts=new BossParts(this,boss);
  }
  engage(boss) {
    const game=this.game,p=game.player;
    if(!boss || boss!==game.boss || boss.dead || !p || game.fsm.currentStateId!=='PLAYING') return;
    if(Math.hypot(boss.x-p.x,boss.z-p.z)>BOSS_COMBAT.range+boss.radius) return;
    game.bossEngaged=true;
  }
  damage(minimum,label,attack=BOSS_DAMAGE.skill) {
    const game=this.game;
    const difficulty=game.activeDiff?.id==='nightmare'?1.25:game.activeDiff?.id==='hard'?1.1:1;
    const rage=game.boss?.enraged?BOSS_DAMAGE.enragedMultiplier:1;
    // Keep the original small-squad damage. Ramp up smoothly from 20 to 60 units.
    const pressure=THREE.MathUtils.clamp((game.player.count-20)/40,0,1);
    let fraction=THREE.MathUtils.lerp(attack.base,attack.full,pressure);
    let shieldCost=attack.shields;
    if(game.boss?.parts?.arm.remaining===0 && attack===BOSS_DAMAGE.skill) {
      minimum=Math.ceil(minimum*.5);fraction*=.5;shieldCost=Math.ceil(shieldCost*.5);
    }
    return game.interactions.damagePlayer(Math.max(minimum,Math.ceil(game.player.count*fraction*difficulty*rage)),label,{shieldCost});
  }
  marker(zone,color) {
    const group=createLaneWarning(zone,color);this.root.add(group);return group;
  }
  remove(node) {this.root?.remove(node);disposeBranch(node);}
  contains(zone) {
    const p=this.game.player;
    return p.y<1.2 && Math.abs(p.x-zone.x)<zone.width/2+.2 && Math.abs(p.z-zone.z)<zone.length/2;
  }
  interrupt(boss) {
    const phase=this.phase;
    this.remove(phase.charge);
    for(const {projectile} of phase.shots) {
      this.remove(projectile.userData.trail);this.remove(projectile);
    }
    boss.art.begin('idle');
    this.recover(boss);
    this.cooldown=1.25;
    boss.phaseLabel='肩炮损毁 · 蓄力中断';
  }
  begin(boss) {
    const game=this.game, p=game.player, ch=game.currentChapter;
    // A melee charge must never cross an entire long-range engagement in half a second.
    if(boss.theme==='arctic_glacier' && this.attackIndex%2===0 && boss.z-p.z>28) {
      if(boss.parts?.gun.remaining===0) this.attackIndex++;
      else {beginBossWeapon(this,boss);return;}
    }
    const theme=BOSS_THEMES[boss.theme];
    if(boss.theme==='harbor' && boss.parts?.gun.remaining===0 && this.attackIndex%2===0) this.attackIndex++;
    const attack=this.attackIndex++%2;
    boss.strafeSpeed=0;
    this.weaponNext=true;boss.attackState='windup';boss.attackProgress=0;
    const themed=themedPhase(this,boss,attack);
    if(themed) {
      this.phase=themed;boss.phaseLabel=theme.attacks[attack];
      themed.releaseAt=bossReleaseAt(themed);boss.art.begin('cast',themed.releaseAt,BOSS_ATTACK_STYLES[themed.kind]);
      themed.hand=boss.art.hand;
      const origin=boss.art.origin('cast',themed.hand);
      for(const shot of themed.shots || []) {shot.hand=themed.hand;if(!shot.overhead) {shot.startX=origin.x;shot.startY=origin.y;shot.startZ=origin.z;}}
      Audio.playBossWindup(BOSS_ATTACK_STYLES[themed.kind]);
      themed.sweep=createBossSweepView(game,boss,themed);if(themed.sweep) this.root.add(themed.sweep);
      return;
    }
    const laneW=ch.roadWidth/ch.lanes;
    const lane=THREE.MathUtils.clamp(Math.floor((p.x+ch.roadWidth/2)/laneW),0,ch.lanes-1);
    const kind=boss.theme==='harbor' ? attack===0?'cannon':'chain' : attack===0?'charge':'fissure';
    const lanes=[lane];
    const fractured=kind==='fissure' && boss.shoulder?.broken && ch.lanes>=3;
    if(fractured) lanes.push(lane<(ch.lanes-1)/2?lane+1:lane-1);
    else if(boss.hp/boss.maxHp<.5 && attack===1 && ch.lanes>=3) lanes.push((lane+1)%ch.lanes);
    const minZ=p.z-7, maxZ=boss.z+5;
    let zones=lanes.map(i=>bossLaneZone(ch,i,(minZ+maxZ)/2,maxZ-minZ));
    if(boss.theme==='harbor' && attack===1) zones=[{x:(p.x>=0?1:-1)*ch.roadWidth/4,z:(minZ+maxZ)/2,width:ch.roadWidth/2-.35,length:maxZ-minZ}];
    if(kind==='charge' && boss.shoulder) zones[0]=boss.shoulder.narrowCharge(zones[0],p.x);
    const duration=kind==='charge'?1.15:fractured?1.4:BOSS_COMBAT.skillWindup;
    const target=kind==='charge'?{
      x:zones[0].x,
      z:leadTargetZ(game,boss,duration+GLACIER_DASH_DURATION)+boss.radius*.8
    }:null;
    const impactZ=leadTargetZ(game,boss,duration);
    this.phase={kind,elapsed:0,duration,zones,impactZ,markers:zones.map(z=>this.marker(z,theme.color)),start:{x:boss.x,z:boss.z},target,balls:[]};
    this.phase.releaseAt=kind==='cannon'?duration*.3:bossReleaseAt(this.phase);
    boss.art.begin('cast',this.phase.releaseAt,kind==='cannon'?'weapon':BOSS_ATTACK_STYLES[kind]);Audio.playBossWindup(BOSS_ATTACK_STYLES[kind]);
    this.phase.hand=boss.art.hand;
    if(kind==='cannon') {
      const origin=boss.art.origin('weapon');
      this.phase.shots=zones.map(zone=>{const projectile=createEnemyProjectile(game,'mortar',theme.color,0,game.bossFxArt);
        projectile.visible=false;projectile.userData.trail.visible=false;projectile.userData.figure.scale.set(.72,.95,1);this.root.add(projectile,projectile.userData.trail);
        return {projectile,x:zone.x,z:impactZ,startX:origin.x,startY:origin.y,startZ:origin.z,endY:.1,arcHeight:3,boss:true};});
    }
    this.phase.sweep=createBossSweepView(game,boss,this.phase);if(this.phase.sweep) this.root.add(this.phase.sweep);
    boss.phaseLabel=fractured?'双道冰裂 · 离开亮起的车道':`${theme.attacks[attack]} · ${kind==='chain'?'移向另一侧':'离开亮起的区域'}`;
  }
  impact(boss,phase) {
    const game=this.game;
    if(!phase.fired && !phase.released) boss.art.release('cast');
    if(impactThemed(this,boss,phase)) {game.world.shake(.2,.18);Audio.playExplosion();return;}
    if(phase.kind==='charge') {
      phase.elapsed=0;phase.duration=GLACIER_DASH_DURATION;phase.dashing=true;
      boss.art.begin('dash');
      boss.phaseLabel='冰脊冲锋 · 侧移闪避';return;
    }
    if(phase.sweep) this.remove(phase.sweep);
    for(let i=0;i<phase.zones.length;i++) {
      const zone=phase.zones[i];
      game.vfx.shockwave(zone.x,.14,phase.impactZ,phase.kind==='fissure'?'#A5EEFF':'#FFBA6B',zone.width,.5);
      if(phase.kind==='fissure') {
        phase.markers[i].children[0].material.opacity=.06;
        const view=createBossFieldView(game,boss,'fissure',zone);this.root.add(view);
        const hazard={kind:'fissure',zone,marker:phase.markers[i],view,life:BOSS_COMBAT.fissureLife,tick:0};
        this.hazards.push(hazard);
        updateField(this,hazard,0,'冻土裂隙');
      } else {
        if(this.contains(zone)) this.damage(2,'舰长攻击');
        this.remove(phase.markers[i]);
      }
    }
    phase.balls.forEach(ball=>this.remove(ball));
    for(const shot of phase.shots || []) {this.remove(shot.projectile.userData.trail);this.remove(shot.projectile);}
    game.world.shake(.2,.18);Audio.playExplosion();
    this.recover(boss);
  }
  recover(boss) {
    this.phase=null;this.cooldown=boss.enraged?BOSS_COMBAT.enragedRecovery:BOSS_COMBAT.recovery;
    boss.attackState='ready';boss.attackProgress=0;
    boss.vulnerableTimer=1.25;boss.phaseLabel='破绽显露 · 伤害 +20%';
  }
  update(dt, previousPlayerZ=this.game.player?.z) {
    if(this.game.fsm.currentStateId!=='PLAYING') return;
    this.updateCombat(dt,previousPlayerZ);
    const boss=this.game.boss;
    if(boss?.art && !boss.dead && this.game.bossEngaged) boss.art.update(dt,this.phase);
  }
  updateCombat(dt,previousPlayerZ) {
    const game=this.game,boss=game.boss;
    if(game.fsm.currentStateId!=='PLAYING') return;
    if(!boss || boss.dead) {if(this.root) this.clear();return;}
    this.engage(boss);
    this.chill=Math.max(0,this.chill-dt);
    if(!game.bossEngaged || !boss.theme) return;
    boss.parts?.update();
    boss.shoulder?.update(dt);
    boss.vulnerableTimer=Math.max(0,(boss.vulnerableTimer || 0)-dt);
    for(let i=this.hazards.length-1;i>=0;i--) {
      const hazard=this.hazards[i];hazard.life-=dt;hazard.tick-=dt;
      if(hazard.life<=0) {this.remove(hazard.marker);if(hazard.view) this.remove(hazard.view);this.hazards.splice(i,1);continue;}
      if(hazard.view) updateBossFieldView(game,boss,hazard.view,dt);
      updateField(this,hazard,dt);
    }
    const phase=this.phase;
    if(!phase) {
      if(boss.shoulder?.exposed) {
        boss.strafeSpeed=0;
        this.cooldown-=dt;
        return;
      }
      if(this.enrageTimer>0) {
        this.enrageTimer=Math.max(0,this.enrageTimer-dt);boss.strafeSpeed=0;
        if(!this.enrageTimer) {boss.art.begin('idle');this.cooldown=0;}
        return;
      }
      if(!boss.enraged && boss.hp<boss.maxHp*.5 && !this.hazards.length && boss.art.canMove()) {
        boss.enraged=true;this.enrageTimer=.65;boss.strafeSpeed=0;boss.art.begin('roar',.65,'roar');
        game.vfx.shockwave(boss.x,.12,boss.z,boss.attackTint,3,.55);Audio.playBossWindup('roar');return;
      }
      const channel=this.hazards.find(h=>['drain','laser','powerline'].includes(h.kind));
      if(!channel && boss.art.canMove()) repositionBoss(boss,game.currentChapter,dt);
      else boss.strafeSpeed=0;
      boss.attackState=channel?'channel':'ready';boss.attackProgress=channel?1-channel.life/channel.duration:0;
      this.cooldown-=dt*(boss.parts?.phase===3?1.35:1);
      if(boss.parts?.gun.remaining===0) this.weaponNext=false;
      // Charge the next weapon near the end of a residual field. The full
      // weapon windup is longer than this overlap, so impacts stay separate.
      const fieldClearing=this.weaponNext && !channel && this.hazards.every(h=>h.life<=BOSS_COMBAT.fieldWindupOverlap);
      if(this.cooldown<=0 && (!this.hazards.length || fieldClearing) && boss.art.canMove()) {
        if(this.weaponNext) beginBossWeapon(this,boss);else this.begin(boss);
      }
      else if(!boss.vulnerableTimer && !boss.shoulder?.breakNotice) boss.phaseLabel=this.chill>0?'寒意侵袭 · 离开冰面':'移动躲避，准备下一轮攻击';
      return;
    }
    phase.elapsed+=dt;
    if(phase.kind==='weapon') {updateBossWeapon(this,boss,phase);return;}
    const t=Math.min(1,phase.elapsed/phase.duration);
    boss.attackProgress=t;boss.attackState=phase.dashing?'dash':phase.returning?'return':'windup';
    if(phase.returning) {
      const eased=t*t*(3-2*t);
      boss.x=THREE.MathUtils.lerp(phase.from.x,phase.start.x,eased);
      boss.z=THREE.MathUtils.lerp(phase.from.z,Math.max(phase.start.z,game.player.z+11.5),eased);
      boss.group.position.set(boss.x,0,boss.z);
      if(t===1) {
        boss.art.begin('settle');
        this.recover(boss);
        if(boss.shoulder && (!phase.chargeContact || phase.chargeContact==='dodge')) {
          boss.shoulder.expose();
          this.cooldown=Math.max(this.cooldown,boss.shoulder.remaining);
        }
      }
    } else if(phase.dashing) {
      const eased=t*t*(3-2*t);
      const previousBossZ=boss.z,p=game.player,zone=phase.zones[0];
      boss.x=THREE.MathUtils.lerp(phase.start.x,phase.target.x,eased);
      boss.z=THREE.MathUtils.lerp(phase.start.z,phase.target.z,eased);
      boss.group.position.set(boss.x,0,boss.z);
      const startGap=previousBossZ-previousPlayerZ,endGap=boss.z-p.z;
      const reach=boss.radius+1;
      const crossed=Math.min(startGap,endGap)<reach && Math.max(startGap,endGap)>-reach;
      // An existing invulnerability window may expire while the charge is
      // still in contact. Only damage, a shield block or a dodge uses the hit.
      if(!phase.hit && crossed && this.contains(zone)) {
        const hit=this.damage(3,'冰脊冲锋');
        phase.hit=Boolean(hit);
        phase.chargeContact=hit || 'protected';
      }
      if(t===1) {
        phase.markers.forEach(m=>this.remove(m));
        phase.dashing=false;phase.returning=true;phase.elapsed=0;phase.duration=Math.max(1,Math.min(1.8,Math.abs(phase.start.z-boss.z)/8));phase.from={x:boss.x,z:boss.z};
        boss.art.begin('return');
        boss.phaseLabel='冲锋结束 · 准备反击';
      }
    } else {
      phase.markers.forEach(marker=>{marker.children[0].material.opacity=.025+.075*t;marker.children[0].scale.y=Math.max(.01,t);marker.children[0].position.z=(1-t)*phase.zones[phase.markers.indexOf(marker)].length/2;});
      if(phase.elapsed>=Math.max(0,phase.releaseAt ?? phase.duration) && !phase.released) {
        phase.released=true;
        const needsContactPose=boss.art.style==='slam' || boss.art.style==='channel';
        boss.art.release('cast',needsContactPose?phase.duration-phase.releaseAt:0);
      }
      if(phase.sweep) updateBossSweepView(game,boss,phase,phase.sweep,Math.max(0,Math.min(1,(phase.elapsed-phase.releaseAt)/Math.max(.01,phase.duration-phase.releaseAt))));
      const flight=Math.max(0,(t-.3)/.7);
      if((phase.balls.length || phase.shots?.length) && flight>0 && !phase.fired) {
        phase.fired=true;Audio.playBossAttack(phase.kind==='cannon'?'mortar':'venom');
        const origin=boss.art.origin(phase.kind==='cannon'?'weapon':'cast',phase.hand);
        for(const shot of phase.shots || []) if(!shot.overhead) {shot.startX=origin.x;shot.startY=origin.y;shot.startZ=origin.z;}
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
}
export { BossSystem };
