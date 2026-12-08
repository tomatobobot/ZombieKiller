import { THREE } from '../engine/three.js';
import { EnemyEntity } from '../entities/enemy.js';
import { Audio } from '../platform/audio.js';
import {BOSS_THEMES,BOSS_COMBAT} from '../data/bosses.js';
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
    const fill=new THREE.Mesh(new THREE.PlaneGeometry(zone.width,zone.length),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.025,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false,depthTest:true,toneMapped:false}));
    fill.renderOrder=10;
    fill.rotation.x=-Math.PI/2;
    const edge=new THREE.LineSegments(new THREE.EdgesGeometry(fill.geometry),new THREE.LineBasicMaterial({color,transparent:true,opacity:.55,depthTest:true,depthWrite:false,toneMapped:false}));
    edge.renderOrder=11;
    edge.rotation.copy(fill.rotation);group.add(fill,edge);
    const borderMat=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.55,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false,toneMapped:false});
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
      themed.releaseAt=bossReleaseAt(themed);boss.art.begin('cast',themed.releaseAt,BOSS_ATTACK_STYLES[themed.kind]);
      themed.hand=boss.art.hand;
      const origin=boss.art.origin('cast',themed.hand);
      for(const shot of themed.shots || []) {shot.hand=themed.hand;if(!shot.overhead) {shot.startX=origin.x;shot.startY=origin.y;shot.startZ=origin.z;}}
      Audio.playBossWindup(BOSS_ATTACK_STYLES[themed.kind]);
      themed.sweep=createBossSweepView(game,boss,themed);if(themed.sweep) this.root.add(themed.sweep);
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
    const target=kind==='charge'?{
      x:zones[0].x,
      z:leadTargetZ(game,boss,duration+GLACIER_DASH_DURATION)+boss.radius*.8
    }:null;
    this.phase={kind,elapsed:0,duration,zones,impactZ:p.z,markers:zones.map(z=>this.marker(z,theme.color)),start:{x:boss.x,z:boss.z},target,balls:[]};
    this.phase.releaseAt=kind==='cannon'?duration*.3:bossReleaseAt(this.phase);
    boss.art.begin('cast',this.phase.releaseAt,kind==='cannon'?'weapon':BOSS_ATTACK_STYLES[kind]);Audio.playBossWindup(BOSS_ATTACK_STYLES[kind]);
    this.phase.hand=boss.art.hand;
    if(kind==='cannon') {
      const origin=boss.art.origin('weapon');
      this.phase.shots=zones.map(zone=>{const projectile=createEnemyProjectile(game,'mortar',theme.color,0,game.bossFxArt);
        projectile.visible=false;projectile.userData.trail.visible=false;projectile.userData.figure.scale.set(.72,.95,1);this.root.add(projectile,projectile.userData.trail);
        return {projectile,x:zone.x,z:p.z,startX:origin.x,startY:origin.y,startZ:origin.z,endY:.1,arcHeight:3,boss:true};});
    }
    this.phase.sweep=createBossSweepView(game,boss,this.phase);if(this.phase.sweep) this.root.add(this.phase.sweep);
    boss.phaseLabel=`${theme.attacks[attack]} · ${kind==='chain'?'移向另一侧':'离开亮起的区域'}`;
    game.ui.dom.expeditionHud.classList.add('hidden');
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
      game.vfx.shockwave(zone.x,.14,game.player.z,phase.kind==='fissure'?'#A5EEFF':'#FFBA6B',zone.width,.5);
      if(phase.kind==='fissure') {
        phase.markers[i].children[0].material.opacity=.06;
        const view=createBossFieldView(game,boss,'fissure',zone);this.root.add(view);
        this.hazards.push({kind:'fissure',zone,marker:phase.markers[i],view,life:3,tick:0});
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
    this.phase=null;this.cooldown=boss.enraged?.85:BOSS_COMBAT.recovery;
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
    if(!game.bossEngaged) return;
    if(!boss.theme) {this.updateClassic(boss,dt);return;}
    this.chill=Math.max(0,this.chill-dt);
    boss.vulnerableTimer=Math.max(0,(boss.vulnerableTimer || 0)-dt);
    for(let i=this.hazards.length-1;i>=0;i--) {
      const hazard=this.hazards[i];hazard.life-=dt;hazard.tick-=dt;
      if(hazard.life<=0) {this.remove(hazard.marker);if(hazard.view) this.remove(hazard.view);this.hazards.splice(i,1);continue;}
      if(hazard.view) updateBossFieldView(game,boss,hazard.view,dt);
      updateField(this,hazard,dt);
    }
    const phase=this.phase;
    if(!phase) {
      if(this.enrageTimer>0) {
        this.enrageTimer=Math.max(0,this.enrageTimer-dt);boss.strafeSpeed=0;
        if(!this.enrageTimer) {boss.art.begin('idle');this.cooldown=0;}
        return;
      }
      if(!boss.enraged && boss.hp<boss.maxHp*.5 && !this.hazards.length) {
        boss.enraged=true;this.enrageTimer=.65;boss.strafeSpeed=0;boss.art.begin('roar',.65,'roar');
        game.vfx.shockwave(boss.x,.12,boss.z,boss.attackTint,3,.55);Audio.playBossWindup('roar');return;
      }
      const channel=this.hazards.find(h=>['drain','laser','powerline'].includes(h.kind));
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
      const eased=t*t*(3-2*t);
      boss.x=THREE.MathUtils.lerp(phase.from.x,phase.start.x,eased);
      boss.z=THREE.MathUtils.lerp(phase.from.z,Math.max(phase.start.z,game.player.z+11.5),eased);
      boss.group.position.set(boss.x,0,boss.z);
      if(t===1) {boss.art.begin('settle');this.recover(boss);}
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
      if(!phase.hit && crossed && this.contains(zone)) phase.hit=Boolean(this.damage(3,'冰脊冲锋'));
      if(t===1) {
        phase.markers.forEach(m=>this.remove(m));
        phase.dashing=false;phase.returning=true;phase.elapsed=0;phase.duration=Math.max(1.4,Math.min(2.4,Math.abs(phase.start.z-boss.z)/6));phase.from={x:boss.x,z:boss.z};
        boss.art.begin('return');
        boss.phaseLabel='冲锋结束 · 准备反击';
      }
    } else {
      phase.markers.forEach(marker=>{marker.children[0].material.opacity=.025+.075*t;marker.children[0].scale.y=Math.max(.01,t);marker.children[0].position.z=(1-t)*phase.zones[phase.markers.indexOf(marker)].length/2;});
      if(phase.elapsed>=Math.max(0,phase.releaseAt ?? phase.duration) && !phase.released) {
        phase.released=true;boss.art.release('cast',boss.art.style==='slam'?phase.duration-phase.releaseAt:0);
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
