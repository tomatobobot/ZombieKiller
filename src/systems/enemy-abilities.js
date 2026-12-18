import {contactDistanceSquared} from '../core/swept-hit.js';
import {ROUTE_BUDGET} from '../data/route-packs.js';
import { THREE } from '../engine/three.js';
import { disposeBranch } from '../rendering/dispose.js';
import { ENEMY_ATTACKS, ENEMY_PRESSURE, attackKind, isChannel, isRangedAttack as rangedAttack, enemyAwakeDistance, attackWarning } from '../data/enemy-tactics.js';
import { wardTargets, finishReinforcementAttack, splitDefeatedEnemy } from './enemy-reinforcements.js';
import {supportTargets,finishExpandedAttack,applyExpandedHit,updateExpandedField,leaveAttackField} from './enemy-expansion-abilities.js';
import {createEnemyProjectile,updateEnemyProjectile} from '../rendering/enemy-projectile.js';
import {createEnemyField,updateEnemyField} from '../rendering/enemy-field.js';
import {EnemyAttackArt} from '../rendering/enemy-attack-art.js';

class EnemyAbilitySystem {
  constructor(game) {
    this.game=game;this.pending=[];this.hazards=[];this.entries=[];this.announcedTypes=new Set();
    this.nextAttackAt=0;this.nextInterceptAt=0;this.nextStoneAt=0;
    this.stats={started:0,landed:0,dodged:0,interrupted:0,squadLost:0,byKind:{}};
    this.handledDeaths=new WeakSet();
    this.root=new THREE.Group();this.root.name='怪物弹道与残留效果';game.scene.add(this.root);
  }
  get pressure() {return ENEMY_PRESSURE[this.game.activeDiff?.id] || ENEMY_PRESSURE.normal;}
  field(kind,x,z,radius,color) {
    const field=createEnemyField(this.game,kind,x,z,radius,color);
    this.root.add(field);return field;
  }
  remove(mesh) {if(!mesh) return;this.root.remove(mesh);disposeBranch(mesh);}
  armEntry(enemy,duration=.9) {
    if(this.entries.length>=8) return;
    enemy.entryTimer=duration;
    this.entries.push({enemy,timer:duration});
    this.game.vfx.dustPuff(enemy.x,enemy.z,1.1);
  }
  leavesEscape(x,z,radius,delay) {
    const p=this.game.player,half=this.game.currentChapter.roadWidth/2;
    const limit=Math.max(1.2,half-Math.min(1.6,p.getRadius()*.65));
    const zones=[{x,z,radius}];
    for(const cast of this.pending) {
      const impactIn=cast.timer+(cast.phase==='windup'?(ENEMY_ATTACKS[cast.kind].dash || 0):0);
      if(isChannel(cast.kind) || Math.abs(impactIn-delay)>.65) continue;
      zones.push({x:cast.x,z:cast.z,radius:ENEMY_ATTACKS[cast.kind].radius});
    }
    for(const hazard of this.hazards) if(hazard.life>delay) zones.push({...hazard,radius:hazard.radius || 1.65});
    return [-1,-.5,0,.5,1].some(lane=>zones.every(zone=>Math.abs(zone.z-z)>zone.radius+1.3 || Math.abs(lane*limit-zone.x)>zone.radius+p.getRadius()*.18+.15));
  }
  cast(enemy,kind) {
    const spec=ENEMY_ATTACKS[kind],game=this.game,p=game.player;
    if(!spec || !p || enemy.casting || enemy.attackArt?.active || enemy.dead || this.pending.length>=24) return false;
    if(kind==='stone' && game.runTime<this.nextStoneAt) return false;
    if(kind==='ward' && (!wardTargets(game,enemy).length || this.pending.filter(c=>c.kind==='ward').length>=2)) return false;
    if((kind==='rally' || kind==='purify') && !supportTargets(game,enemy,kind).length) return false;
    if(['ward','rally','purify'].includes(kind) && this.pending.filter(c=>['ward','rally','purify'].includes(c.kind)).length>=2) return false;
    if(!isChannel(kind) && this.pending.filter(c=>!isChannel(c.kind)).length>=this.pressure.slots) return false;
    const total=attackWarning(kind,Math.hypot(enemy.x-p.x,enemy.z-p.z),this.pressure);
    let x=p.x,z=p.z+Math.max(0,p.forwardSpeed || 0)*(total+(spec.dash || 0)*.65);
    if(isChannel(kind) || kind==='detonate') {x=enemy.x;z=enemy.z;}
    else if(!rangedAttack(kind) && !spec.dash) z=THREE.MathUtils.clamp(z,enemy.z-3,enemy.z+3);
    const limit=game.currentChapter.roadWidth/2-Math.max(.7,enemy.radius);x=THREE.MathUtils.clamp(x,-limit,limit);
    if(kind==='intercept') {
      // The horde shares a cooldown, including when the first attacker is interrupted.
      const reach=Math.min(spec.range,game.currentChapter.roadWidth/2);
      if(game.runTime<this.nextInterceptAt || enemy.z<z || Math.hypot(enemy.x-x,enemy.z-z)>reach) return false;
    }
    if(!isChannel(kind) && !this.leavesEscape(x,z,spec.radius,total+(spec.dash || 0))) return false;
    const color=kind==='stone'?'#FFB15F':isChannel(kind) || rangedAttack(kind)?enemy.spec.accentColor:'#FF7345';
    let projectile=null;
    if(rangedAttack(kind)) {
      projectile=createEnemyProjectile(game,kind,color);this.root.add(projectile,projectile.userData.trail);
      projectile.position.set(enemy.x,1.2,enemy.z);
      projectile.visible=projectile.userData.trail.visible=false;
    }
    const launchDelay=rangedAttack(kind)?Math.min(.5,total*.4):0;
    const cast={source:enemy,kind,x,z,startX:enemy.x,startZ:enemy.z,timer:total,total,projectile,dustTimer:0,phase:'windup',lockedBefore:enemy.movementLocked,
      launchDelay,flightTime:total-launchDelay,arcHeight:spec.arcHeight,launched:false};
    this.pending.push(cast);enemy.casting=true;
    if(kind==='intercept') this.nextInterceptAt=game.runTime+spec.cooldown*this.pressure.cooldown;
    // Against smaller squads, ranged specialists already supply the pressure.
    if(kind==='stone' || p.count<40 && rangedAttack(kind)) {
      this.nextStoneAt=game.runTime+ENEMY_ATTACKS.stone.cooldown*this.pressure.cooldown;
    }
    enemy.attackState=rangedAttack(kind)?'aim':isChannel(kind)?'channel':'windup';enemy.attackProgress=0;
    enemy.movementLocked=true;
    enemy.attackArt ||= new EnemyAttackArt(enemy,game);enemy.attackArt.begin(cast);
    if(kind==='rush') enemy.chargeState='windup';
    if(!isChannel(kind)) {this.stats.started++;this.stats.byKind[kind]=(this.stats.byKind[kind] || 0)+1;this.nextAttackAt=game.runTime+this.pressure.stagger;}
    return true;
  }
  damage(cast,amount) {
    const before=this.game.player.count;
    amount=Math.max(amount,Math.ceil(before*(cast.hazard?.025:ENEMY_ATTACKS[cast.kind].squadFraction || 0)));
    const result=this.game.interactions.damagePlayer(amount,ENEMY_ATTACKS[cast.kind].label || (cast.kind==='spit'?'腐蚀毒液':cast.kind==='frost'?'冰霜弹':'怪物攻击'));
    if(result===true || result==='shield') this.stats.landed++;
    if(result==='dodge') this.stats.dodged++;
    this.stats.squadLost+=Math.max(0,before-this.game.player.count);
    return result;
  }
  contains(cast) {
    const p=this.game.player,spec=ENEMY_ATTACKS[cast.kind];
    return p.y<1.3 && Math.hypot(p.x-cast.x,p.z-cast.z)<spec.radius+p.getRadius()*.18;
  }
  finish(cast) {
    const {source,kind,x,z}=cast,game=this.game;
    if(finishReinforcementAttack(this,cast)) return;
    if(finishExpandedAttack(this,cast)) return;
    if(rangedAttack(kind)) {
      if(kind==='frost') game.vfx.explode(x,.15,z,{type:'cryo',radius:1.8,scale:.7});
      else if(kind==='stone') {game.vfx.burst(x,.3,z,'#FFB15F',8,3,.5);game.vfx.dustPuff(x,z,1.15);}
      else {game.vfx.burst(x,.4,z,'#A4DB55',12,4,.7);game.vfx.shockwave(x,.1,z,'#A4DB55',1.65,.4);}
      if(this.contains(cast)) {
        const hit=this.damage(cast,kind==='spit'?2:1);
        if(kind==='frost' && hit===true) game.player.chillTimer=Math.max(game.player.chillTimer,3);
      }
      if(kind==='spit' && this.hazards.length<4) this.hazards.push({x,z,life:2.2,tick:.7,marker:this.field(kind,x,z,1.65,'#A4DB55')});
    } else if(!source.dead && kind==='heal') {
      for(const ally of game.enemies) {
        if(!ally.dead && !ally.isBoss && Math.hypot(ally.x-source.x,ally.z-source.z)<=10) ally.heal(ally.maxHp*.1);
      }
      game.vfx.shockwave(source.x,.2,source.z,'#CB87EA',10,.5);
    } else if(!source.dead && kind==='summon') {
      let slots=Math.min(6-source.summons,880-game.enemies.length);
      if(source.expedition) slots=Math.min(slots,ROUTE_BUDGET.maxAlive-game.enemies.filter(e=>e.expedition && !e.dead).length);
      if(slots>0) {
        for(const side of [-1,1]) {
          if(slots--<=0) break;
          const limit=game.currentChapter.roadWidth/2-.6;
          const summoned=game.levels.spawnEnemy('RunnerEnemy',THREE.MathUtils.clamp(source.x+side*1.1,-limit,limit),source.z-1.5,Math.max(.6,source.hpScale*.6),source.speedScale);
          summoned.expedition=!!source.expedition;source.summons++;
        }
        game.vfx.shockwave(source.x,.2,source.z,'#D57C8B',3,.5);
      }
    } else if(!source.dead) {
      const damage=source.isMiniBoss?4:kind==='slam' || kind==='rush'?3:kind==='detonate'?3:source.spec.contactDamage || 1;
      game.vfx.shockwave(x,.1,z,source.spec.accentColor,ENEMY_ATTACKS[kind].radius,.35);
      if(this.contains(cast)) this.damage(cast,damage);
      if(kind==='detonate') {source.kill();game.vfx.explode(x,.3,z,{type:'fire',radius:2.8,scale:.8});}
    }
  }
  release(cast,interrupted=false,advancedDt=0) {
    const source=cast.source;source.casting=false;source.chargeState='ready';
    if(interrupted)source.attackArt?.cancel();
    else source.attackArt?.release(isChannel(cast.kind) || rangedAttack(cast.kind)?5:ENEMY_ATTACKS[cast.kind].dash?7:6,Math.max(0,-cast.timer),advancedDt);
    if(!source.attackArt?.active) {
      source.movementLocked=cast.lockedBefore;source.attackProgress=0;source.attackState='ready';
    }
    if(!isChannel(cast.kind) && !rangedAttack(cast.kind)) source.recoveryTimer=.55;
    if(interrupted) this.stats.interrupted++;
    for(const mesh of [cast.projectile?.userData.trail,cast.projectile]) this.remove(mesh);
  }
  update(dt,playerFromX=this.game.player?.x,playerFromZ=this.game.player?.z) {
    const game=this.game,p=game.player;
    if(game.fsm.currentStateId!=='PLAYING' || !p || p.count<=0) return;
    for(let i=this.entries.length-1;i>=0;i--) {
      const entry=this.entries[i];entry.timer-=dt;entry.enemy.entryTimer=Math.max(0,entry.timer);
      if(entry.timer<=0 || entry.enemy.dead) {entry.enemy.entryTimer=0;this.entries.splice(i,1);}
    }
    for(let i=this.hazards.length-1;i>=0;i--) {
      const hazard=this.hazards[i];hazard.life-=dt;hazard.tick-=dt;
      if(hazard.life<=0) {this.remove(hazard.marker);this.hazards.splice(i,1);continue;}
      updateEnemyField(game,hazard.marker,hazard.life,game.runTime);
      updateExpandedField(game,hazard,dt);
      if(hazard.tick<=0) {
        hazard.tick=.8;
        if(p.y<1.3 && Math.hypot(p.x-hazard.x,p.z-hazard.z)<(hazard.radius || 1.65)) {
          const kind=hazard.kind || 'spit';applyExpandedHit(game,kind,this.damage({...hazard,kind,hazard:true},1));
        }
      }
    }
    for(let i=this.pending.length-1;i>=0;i--) {
      const cast=this.pending[i],source=cast.source,spec=ENEMY_ATTACKS[cast.kind];
      if(source.dead && !cast.launched) {this.release(cast,true);this.pending.splice(i,1);continue;}
      cast.timer-=dt*(cast.phase==='dash'?Math.max(.3,source.slowFactor):1);
      const progress=THREE.MathUtils.clamp(1-cast.timer/cast.total,0,1);
      source.attackProgress=progress;
      if(cast.projectile) {
        const elapsed=cast.total-cast.timer;
        if(!cast.launched && elapsed>=cast.launchDelay) {
          // Release from the authored hand/muzzle pose, never the idle body
          // centre. A projectile that has left the hand survives caster death.
          source.attackArt.release(5,elapsed-cast.launchDelay,dt);
          const origin=source.attackArt.origin();
          cast.startX=origin.x;cast.startY=origin.y;cast.startZ=origin.z;cast.endY=.3;
          cast.launched=true;cast.phase='flight';
          cast.projectile.visible=cast.projectile.userData.trail.visible=true;
          if(cast.kind==='stone' && !this.announcedTypes.has('stone')) {
            this.announcedTypes.add('stone');
            game.hud.spawnFloater(cast.x,2.4,cast.z,'投石 · 横移躲避','#FFB15F',19,cast.flightTime);
          }
        }
        if(cast.launched)updateEnemyProjectile(game,cast,THREE.MathUtils.clamp((elapsed-cast.launchDelay)/cast.flightTime,0,1));
      }
      if(cast.phase==='dash') {
        const previousX=source.x,previousZ=source.z;
        source.x=THREE.MathUtils.lerp(cast.startX,cast.x,progress);source.z=THREE.MathUtils.lerp(cast.startZ,cast.z,progress);
        source.group.position.set(source.x,0,source.z);
        cast.dustTimer-=dt;
        if(cast.dustTimer<=0) {game.vfx.dustPuff(source.x,source.z,.85);cast.dustTimer=.1;}
        const blocked=cast.kind==='intercept' && (p.hasBulldozer || source.contactCooldown>0);
        if(!blocked && !cast.hit && p.y<1.3
          && contactDistanceSquared(playerFromX-previousX,playerFromZ-previousZ,p.x-source.x,p.z-source.z)
            <(spec.radius+p.getRadius()*.18)**2) {
          const hit=this.damage(cast,cast.kind==='rush'?3:source.spec.contactDamage || 1);
          if(cast.kind==='iceRam') applyExpandedHit(game,cast.kind,hit);
          cast.hit=Boolean(hit);
        }
      }
      if(cast.timer>0) continue;
      if(spec.dash && cast.phase==='windup') {
        cast.phase='dash';cast.timer=cast.total=spec.dash;source.attackState='dash';source.chargeState='dash';continue;
      }
      if(cast.phase==='dash') {
        // Recovery must not turn the same lunge into a second body hit.
        if(cast.hit || cast.kind==='intercept') source.contactCooldown=.9;
        leaveAttackField(this,cast);
      } else this.finish(cast);
      this.release(cast,false,dt);this.pending.splice(i,1);
    }
    const nearby=this._nearby ||= [];nearby.length=0;
    const minNearby=p.z-14,maxNearby=p.z+96;
    for(const enemy of game.enemies) {
      enemy.attackArt?.update(dt);
      if(!enemy.dead && !enemy.isBoss && enemy.z>=minNearby && enemy.z<=maxNearby) nearby.push(enemy);
    }
    const candidates=[];
    // One thrower per horde. The rest keep closing for a swipe or interception.
    const canThrow=game.runTime>=this.nextStoneAt && !game.bossEngaged && !game.challenge && !game.endless && game.currentChapter.id>1 &&
      p.forwardSpeed>0 && p.count>=12 && game.firepower.tier>0;
    for(const enemy of nearby) {
      if(enemy.z<p.z-4 || enemy.z>p.z+enemyAwakeDistance(enemy) || enemy.entryTimer>0
        || enemy.group.visible===false || enemy.spawnFade!==undefined && enemy.spawnFade<.9) continue;
      enemy.abilityCooldown=Math.max(0,enemy.abilityCooldown-dt);
      if(enemy.airdropTarget || enemy.casting || enemy.attackArt?.active || enemy.recoveryTimer>0 || enemy.abilityCooldown>0) continue;
      const dx=enemy.x-p.x,dz=enemy.z-p.z,d2=dx*dx+dz*dz;
      const kind=canThrow && enemy.routeEnemy && enemy.typeId==='LittleEnemy' && dz>=20?'stone':attackKind(enemy,p);
      const spec=ENEMY_ATTACKS[kind];
      if(!spec) continue;
      // For a running squad the reach is measured from the predicted meeting
      // point in cast(), not the squad's current position.
      if(kind==='intercept') {
        if(game.runTime<this.nextInterceptAt || dz<0 || dz>p.forwardSpeed*(spec.windup+spec.dash)+spec.range || Math.abs(dx)>spec.range
          || enemy.contactCooldown>0 || p.hasBulldozer || p.y>=1.3) continue;
      } else if(d2>spec.range*spec.range) continue;
      if(kind==='summon' && (enemy.summons>=6 || game.enemies.length>880)) continue;
      if(kind==='heal' && !nearby.some(ally=>ally.hp<ally.maxHp && (ally.x-enemy.x)**2+(ally.z-enemy.z)**2<100)) continue;
      if(kind==='ward' && !wardTargets(game,enemy,nearby).length) {enemy.abilityCooldown=.5;continue;}
      if((kind==='rally' || kind==='purify') && !supportTargets(game,enemy,kind,nearby).length) {enemy.abilityCooldown=.5;continue;}
      candidates.push({enemy,kind,priority:d2<64?0:spec.dash?1:rangedAttack(kind)?2:3});
    }
    candidates.sort((a,b)=>a.priority-b.priority || (a.enemy.lastAttackAt || 0)-(b.enemy.lastAttackAt || 0));
    for(const {enemy,kind} of candidates) {
      if(!isChannel(kind) && game.runTime<this.nextAttackAt) continue;
      if(this.cast(enemy,kind)) {
        enemy.abilityCooldown=ENEMY_ATTACKS[kind].cooldown*this.pressure.cooldown;
        enemy.lastAttackAt=game.runTime;
      }
    }
  }
  clear() {
    for(const cast of this.pending) {cast.source.attackArt?.cancel();this.release(cast);}
    for(const enemy of this.game.enemies)enemy.attackArt?.cancel();
    for(const entry of this.entries) entry.enemy.entryTimer=0;
    this.pending.length=0;this.hazards.length=0;this.entries.length=0;this.nextAttackAt=0;this.nextInterceptAt=0;this.nextStoneAt=0;this.announcedTypes.clear();
    this.handledDeaths=new WeakSet();
    this.stats={started:0,landed:0,dodged:0,interrupted:0,squadLost:0,byKind:{}};disposeBranch(this.root);
  }
  onDefeated(enemy) {
    if(this.handledDeaths.has(enemy)) return;
    this.handledDeaths.add(enemy);splitDefeatedEnemy(this.game,enemy);
  }
  dispose() {this.clear();this.game.scene.remove(this.root);}
}
export { EnemyAbilitySystem };
