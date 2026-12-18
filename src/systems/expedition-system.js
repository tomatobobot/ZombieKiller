import { THREE } from '../engine/three.js';
import { ENCOUNTERS, UPGRADES, encounterPlan, upgradeChoices } from '../data/expeditions.js';
import { BUILD_CORES } from '../data/builds.js';
import { RouteChoiceSystem } from './route-choice-system.js';
import {CrossingSystem} from './crossing-system.js';
import {LavaVents} from './lava-vents.js';
import {LastStand} from './last-stand.js';
import { RouteDirector } from './route-director.js';
import { RouteEventSystem } from './route-event-system.js';
import { grantSupport } from './support-rewards.js';
import {encounterMembers} from '../data/enemy-encounters.js';
import {ROUTE_BUDGET} from '../data/route-packs.js';
import {createLaneWarning} from '../rendering/lane-warning.js';
import {disposeBranch} from '../rendering/dispose.js';
import {Audio} from '../platform/audio.js';

const RAID_RADIUS=1.8;

class ExpeditionSystem {
  constructor(game) { this.game = game;this.lastStand=new LastStand(game); this.crossing=new CrossingSystem(game); this.route=new RouteDirector(game); this.branches=new RouteChoiceSystem(game); this.events=new RouteEventSystem(game); this.clear(); }

  get hazardHint() {return this.vents?.hint || this.crossing.hint || (this.lastStand.danger ? this.lastStand.hint : '');}

  clear() {
    this.vents?.clear();this.vents=null;
    this.crossing.clear();this.lastStand.clear();
    this.openingCore=null;
    this.stages = []; this.active = null; this.pendingChoices = [];
    this.elapsed = 0; this.wave = 0; this.enemies = []; this.clearStrikes();
    this.completed = 0; this.missed=0;this.selected = []; this.bonusSelected=[]; this.rewardContext=null; this.route.clear(); this.branches.clear();
    this.events.clear();this.hit = false; this.raidClock = 0; this.raidCount = 0;
  }

  clearStrikes() {
    for(const strike of this.strikes || []) if(strike.marker) {
      strike.marker.removeFromParent();disposeBranch(strike.marker);
    }
    this.strikes=[];
  }

  build(chapter) {
    this.clear();
    this.seed = Math.floor(Math.random() * 6);
    if(this.game.endless || (chapter.id===1 && this.game.activeDiff.id==='normal')) {
      this.openingCore=BUILD_CORES[this.seed%BUILD_CORES.length];
    }
    if(chapter.id===6) this.vents=new LavaVents(this.game,this.seed);
    this.stages = encounterPlan(chapter, this.seed);
    this.route.build(chapter);
    this.branches.build(chapter);
    this.events.build(chapter,this.stages,this.branches.choices,this.seed);
    this.crossing.build(chapter,this.events.events,this.seed);
    const root = new THREE.Group(); root.name = '远征任务点';
    this.game.worldGroup.add(root);
    for (const stage of this.stages) {
      const marker = new THREE.Group(); marker.position.z = stage.z;
      marker.name = stage.name;
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.3,1.55,40),new THREE.MeshBasicMaterial({color:stage.color,side:THREE.DoubleSide,forceSinglePass:true,transparent:true,opacity:0.65,depthWrite:false}));
      ring.rotation.x = -Math.PI/2; ring.position.set(chapter.roadWidth/2+1,0.06,0);
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.15,0.4,3.2,12),new THREE.MeshStandardMaterial({color:'#CBDCD8',emissive:stage.color,emissiveIntensity:0.35}));
      beacon.position.set(chapter.roadWidth/2+1,1.6,0);
      marker.add(ring,beacon);root.add(marker);stage.marker=marker;
    }
  }

  begin(stage) {
    this.events.finish(false);
    stage.state='active';this.active=stage;this.elapsed=0;this.wave=0;this.waveClock=0;this.enemies=[];
    this.strikes=[];this.raidClock=0;this.raidCount=0;this.hit=false;
    this.game.ui.showToast(`遭遇 ${stage.index+1}/3`,stage.name,stage.instruction);
    if(stage.kind!=='airraid') this.spawnWave();
  }

  spawnWave() {
    const {game}=this, stage=this.active, ch=game.currentChapter;
    const hp=(ch.hpScale || 1+(ch.id-1)*0.14)*0.65;
    const count=stage.kind==='hunt'?5:6+Math.min(4,Math.floor(ch.id/40));
    const capacity=Math.max(0,ROUTE_BUDGET.maxAlive-game.enemies.filter(e=>!e.dead && e.expedition).length);
    if(capacity===0) return false;
    const plan=encounterMembers(ch,this.wave,count,stage.kind==='hunt'?Math.floor(count/2):-1);
    if(stage.kind==='hunt') plan.sort((a,b)=>Number(b.elite)-Number(a.elite));
    for(const member of plan.slice(0,capacity)) {
      const {index:i,type,elite}=member;
      const x=(i/(count-1)-0.5)*ch.roadWidth*0.72;
      const e=elite?game.levels.spawnMiniBoss(x,game.player.z+23,hp):game.levels.spawnEnemy(type,x,game.player.z+member.distance,hp*game.activeDiff.hpMult,game.activeDiff.speedMult);
      e.encounterRole=member.role;
      if(member.role==='flank') game.enemyAbilities.armEntry(e);
      e.expedition=true;this.enemies.push(e);
    }
    this.wave++;
    this.waveClock=0;
    return true;
  }

  update(dt) {
    const {game}=this;
    if(game.fsm.currentStateId!=='PLAYING' || !game.player || game.player.count<=0) return;
    if(game.challenge?.arena) {game.challenge.update(game,dt);return;}
    if(this.openingCore && game.runTime>=12) {
      const core=this.openingCore;this.openingCore=null;
      if(grantSupport(game,UPGRADES[core].effects)) {
        game.player.triggerLevelUpRing('#9ae5d6');
        Audio.playWeaponUp();
      }
    }
    for(let i=game.enemies.length-1;i>=0;i--) {
      const enemy=game.enemies[i];
      if(enemy.expedition && (enemy.dead || enemy.z<game.player.z-12)) {
        if(!enemy.dead) enemy.routeEscaped=true;
        enemy.kill();enemy.dispose();game.enemies.splice(i,1);
      }
    }
    this.branches.update(dt);
    if(game.fsm.currentStateId!=='PLAYING') return;
    const stage=this.stages.find(s=>s.state!=='done');
    if(stage && !this.active && game.player.z>=stage.z-0.1) this.begin(stage);
    if(this.active) {
      this.elapsed+=dt;
      if(game.bossEngaged) this.complete(false);
      else if(this.active.kind==='airraid') {
        this.updateRaid(dt);
        if(this.strikes.length===0 && this.raidCount>=4 && game.player.count>0) this.complete();
      } else {
        this.waveClock+=dt;
        const escaped=this.enemies.some(e=>e.routeEscaped || e.dead && !e.combatDefeated);
        const expired=this.elapsed>=this.active.timeLimit || game.player.z>this.active.z+game.currentChapter.moveSpeed*this.active.timeLimit;
        const cleared=this.enemies.every(e=>e.combatDefeated);
        if(cleared && this.wave>=this.active.waves) this.complete();
        else if(escaped || expired) this.complete(false);
        else if(this.wave<this.active.waves && (cleared || this.waveClock>=this.active.waveInterval)) this.spawnWave();
      }
    }
    if(game.fsm.currentStateId==='PLAYING') {
      this.events.update(dt,!!(this.active || this.branches.active));
      if(this.vents) {
        const event=this.events.active;
        const occupied=this.active || this.branches.active || this.crossing.hint || this.lastStand.hint;
        this.vents.update(occupied || (event && event.kind!=='bounty'));
        if(game.player.count<=0) return;
      }
      this.lastStand.update(this.active || this.branches.active || this.route.restTimer>0);
      this.route.update(dt,this.active || this.branches.active);
    }
  }

  updateRaid(dt) {
    const {game}=this;
    this.raidClock-=dt;
    if(this.raidCount<4 && this.raidClock<=0) {
      const ch=game.currentChapter,p=game.player,laneW=ch.roadWidth/ch.lanes;
      const lane=this.active.fissures?Math.max(0,Math.min(ch.lanes-1,Math.floor((ch.roadWidth/2-p.x)/laneW))):(ch.id+this.raidCount)%ch.lanes;
      // On two-lane bridges both lane centers are outside blast range of the seam.
      // Aim once at warning time and leave the marked point fixed.
      const x=this.active.aimed?p.x:game.levels.laneX(ch,lane),z=p.z+(p.forwardSpeed || ch.moveSpeed)*1.4;
      const strike={x,z,timer:1.4,aimed:this.active.aimed};
      if(this.active.fissures) {
        strike.zone={x,z,width:laneW,length:8};
        strike.marker=createLaneWarning(strike.zone,this.active.color);game.worldGroup.add(strike.marker);
        Audio.playBossWindup('fissure');
      } else game.vfx.spawnAirstrikeTelegraph(x,z,1.4,RAID_RADIUS);
      this.strikes.push(strike);this.raidClock=2.1;this.raidCount++;
    }
    for(let i=this.strikes.length-1;i>=0;i--) {
      const strike=this.strikes[i];strike.timer-=dt;
      if(strike.timer>0) {
        if(strike.marker) strike.marker.children[0].material.opacity=.035+.13*(1-strike.timer/1.4);
        continue;
      }
      this.strikes.splice(i,1);
      const {zone,marker}=strike,p=game.player;
      if(marker) {marker.removeFromParent();disposeBranch(marker);}
      game.vfx.explode(strike.x,0.1,strike.z,{type:zone?'cryo':'fire',radius:RAID_RADIUS,scale:0.7});
      const inside=zone?Math.abs(p.x-zone.x)<zone.width/2 && Math.abs(p.z-zone.z)<zone.length/2
        :Math.hypot(p.x-strike.x,p.z-strike.z)<RAID_RADIUS;
      if(p.y<1.2 && inside) {
        const damage=strike.aimed?Math.max(2,Math.ceil(p.count*.2)):2;
        const result=game.interactions.damagePlayer(damage,zone?'冰桥裂隙':'空袭');
        if(result===true || result==='shield') this.hit=true;
        if(zone && result===true) p.chillTimer=Math.max(p.chillTimer,2);
      }
    }
  }

  complete(success=true) {
    const stage=this.active;
    if(!stage || stage.state!=='active') return;
    stage.state='done';stage.success=success;stage.marker.visible=false;
    this.active=null;this.clearStrikes();
    if(!success) {this.missed++;return;}
    this.completed++;
    this.game.runGold+=50+(stage.kind==='airraid'&&!this.hit?40:0);
    this.game.skillEnergy=Math.min(100,this.game.skillEnergy+20);
    this.rewardContext='mission';
    this.pendingChoices=upgradeChoices(this.game.currentChapter.id,stage.index,this.seed,[...this.game.builds.modules]);
    this.game.fsm.changeState('CHOOSING');
    this.game.ui.showUpgrades(this.pendingChoices,stage.name);
  }

  offerBonus(name) {
    if(this.game.fsm.currentStateId!=='PLAYING' || this.game.player.count<=0) return false;
    this.rewardContext='branch';
    this.pendingChoices=upgradeChoices(this.game.currentChapter.id,2,this.seed,[...this.game.builds.modules]);
    this.game.fsm.changeState('CHOOSING');this.game.ui.showUpgrades(this.pendingChoices,name);return true;
  }

  choose(id) {
    if(this.game.fsm.currentStateId!=='CHOOSING' || !this.pendingChoices.includes(id) || this.game.player.count<=0) return false;
    if(!grantSupport(this.game,UPGRADES[id].effects)) return false;
    if(this.game.challenge?.id==='rush') {
      this.game.challenge.next(this.game,id);
      return true;
    }
    (this.rewardContext==='branch'?this.bonusSelected:this.selected).push(id);this.pendingChoices=[];this.rewardContext=null;
    this.game.fsm.changeState('PLAYING');
    this.game.threeCanvas.focus?.();
    this.game.ui.showToast('强化已装配',UPGRADES[id].name,UPGRADES[id].description);
    return true;
  }

  syncHud() {
    const {game}=this;
    const progress=Math.min(100,Math.max(0,game.player.z/game.currentChapter.length*100));
    if(game.challenge?.arena) {
      const c=game.challenge;
      game.ui.syncExpedition({title:c.title,detail:c.id==='defense'?game.enemies.length+' 敌':'瞄准亮点',kind:'elite',
        progress:c.id==='defense'?c.wave*5:c.round*100/3,upcoming:true,completed:c.round});
      return;
    }
    const hint=!this.active && ((!this.branches.active && this.events.hint()) || this.branches.hint());
    if(hint) {game.ui.syncExpedition({...hint,progress,completed:this.completed});return;}
    const stage=this.active || this.stages.find(s=>s.state!=='done');
    let detail,distance;
    if(this.active) {
      const remaining=this.enemies.filter(e=>!e.dead).length;
      if (this.active.kind === 'airraid') detail = `${Math.max(0,Math.ceil(this.active.duration-this.elapsed))}s`;
      else if (this.active.kind === 'hunt') detail = `${remaining} 敌`;
      else detail = `${this.wave}/${this.active.waves} 波 · ${remaining} 敌`;
    } else {
      distance=Math.max(0,(stage?.z ?? game.currentChapter.length)-game.player.z);
      detail=`${Math.ceil(distance)}m`;
    }
    game.ui.syncExpedition({title:stage?stage.name:'首领决战',kind:stage?.kind || 'elite',instruction:stage?.instruction,detail,distance,progress,completed:this.completed,upcoming:!this.active});
  }
}

export { ExpeditionSystem, ENCOUNTERS };
