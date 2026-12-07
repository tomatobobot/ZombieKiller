import { THREE } from '../engine/three.js';
import { disposeBranch } from '../rendering/dispose.js';
import { ENEMY_ATTACKS, ENEMY_PRESSURE, attackKind, isChannel, isRangedAttack as rangedAttack, enemyAwakeDistance, attackWarning } from '../data/enemy-tactics.js';
import { wardTargets, finishReinforcementAttack, splitDefeatedEnemy } from './enemy-reinforcements.js';
import {supportTargets,finishExpandedAttack,applyExpandedHit,updateExpandedField} from './enemy-expansion-abilities.js';
import {createEnemyProjectile,updateEnemyProjectile} from '../rendering/enemy-projectile.js';

function segmentDistance(px,pz,ax,az,bx,bz) {
  const dx=bx-ax,dz=bz-az,length=dx*dx+dz*dz;
  const t=length ? THREE.MathUtils.clamp(((px-ax)*dx+(pz-az)*dz)/length,0,1) : 0;
  return Math.hypot(px-ax-dx*t,pz-az-dz*t);
}

class EnemyAbilitySystem {
  constructor(game) {
    this.game=game;this.pending=[];this.hazards=[];this.entries=[];this.announcedTypes=new Set();
    this.nextAttackAt=0;this.stats={started:0,landed:0,dodged:0,interrupted:0,squadLost:0,byKind:{}};
    this.handledDeaths=new WeakSet();
    this.root=new THREE.Group();this.root.name='怪物预警与投射物';game.scene.add(this.root);
  }
  get pressure() {return ENEMY_PRESSURE[this.game.activeDiff?.id] || ENEMY_PRESSURE.normal;}
  ring(x,z,radius,color,filled=false) {
    const geometry=filled?new THREE.CircleGeometry(radius,32):new THREE.RingGeometry(radius*.78,radius,32);
    const marker=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color,transparent:true,opacity:filled?.2:.85,side:THREE.DoubleSide,depthWrite:false,toneMapped:false,fog:false}));
    const outline=new THREE.Mesh(new THREE.RingGeometry(radius*.74,radius*1.06,32),new THREE.MeshBasicMaterial({color:'#21141D',transparent:true,opacity:.9,side:THREE.DoubleSide,depthWrite:false,toneMapped:false,fog:false}));
    outline.position.z=-.003;outline.renderOrder=9;marker.add(outline);
    if(filled) {
      const rim=new THREE.Mesh(new THREE.RingGeometry(radius*.88,radius,32),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9,side:THREE.DoubleSide,depthWrite:false,toneMapped:false,fog:false}));
      rim.renderOrder=11;rim.position.z=.003;marker.add(rim);
    }
    marker.rotation.x=-Math.PI/2;marker.position.set(x,.09,z);marker.renderOrder=10;this.root.add(marker);return marker;
  }
  remove(mesh) {if(!mesh) return;this.root.remove(mesh);disposeBranch(mesh);}
  armEntry(enemy,duration=.9) {
    if(this.entries.length>=8) return;
    enemy.entryTimer=duration;
    this.entries.push({enemy,timer:duration,total:duration,marker:this.ring(enemy.x,enemy.z,1.1,'#FFB45C')});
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
    if(!spec || !p || enemy.casting || enemy.dead || this.pending.length>=24) return false;
    if(kind==='ward' && (!wardTargets(game,enemy).length || this.pending.filter(c=>c.kind==='ward').length>=2)) return false;
    if((kind==='rally' || kind==='purify') && !supportTargets(game,enemy,kind).length) return false;
    if(['ward','rally','purify'].includes(kind) && this.pending.filter(c=>['ward','rally','purify'].includes(c.kind)).length>=2) return false;
    if(!isChannel(kind) && this.pending.filter(c=>!isChannel(c.kind)).length>=this.pressure.slots) return false;
    const total=attackWarning(kind,Math.hypot(enemy.x-p.x,enemy.z-p.z),this.pressure);
    let x=p.x,z=p.z+Math.max(0,p.forwardSpeed || 0)*(total+(spec.dash || 0)*.65);
    if(isChannel(kind) || kind==='detonate') {x=enemy.x;z=enemy.z;}
    else if(!rangedAttack(kind) && !spec.dash) z=THREE.MathUtils.clamp(z,enemy.z-3,enemy.z+3);
    const limit=game.currentChapter.roadWidth/2-Math.max(.7,enemy.radius);x=THREE.MathUtils.clamp(x,-limit,limit);
    if(!isChannel(kind) && !this.leavesEscape(x,z,spec.radius,total+(spec.dash || 0))) return false;
    const color=isChannel(kind) || rangedAttack(kind)?enemy.spec.accentColor:'#FF7345';
    const marker=this.ring(x,z,spec.radius,color);
    let projectile=null,path=null;
    if(rangedAttack(kind)) {
      projectile=createEnemyProjectile(game,kind,color);this.root.add(projectile,projectile.userData.trail);
      projectile.position.set(enemy.x,1.2,enemy.z);
    } else if(spec.dash) {
      const dx=x-enemy.x,dz=z-enemy.z,length=Math.max(.5,Math.hypot(dx,dz));
      path=new THREE.Mesh(new THREE.PlaneGeometry(.16,length),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false,toneMapped:false,fog:false}));
      path.rotation.set(-Math.PI/2,0,Math.atan2(-dx,-dz));path.position.set((x+enemy.x)/2,.115,(z+enemy.z)/2);path.renderOrder=10;
      const arrow=new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,.4,0),new THREE.Vector3(-.28,-.2,0),new THREE.Vector3(.28,-.2,0)]),new THREE.MeshBasicMaterial({color:'#FFF2D2',side:THREE.DoubleSide,depthWrite:false,toneMapped:false,fog:false}));
      arrow.position.set(0,length/2-.45,.005);arrow.renderOrder=11;path.add(arrow);
      this.root.add(path);
    }
    const cast={source:enemy,kind,x,z,startX:enemy.x,startZ:enemy.z,timer:total,total,marker,projectile,path,phase:'windup',lockedBefore:enemy.movementLocked};
    this.pending.push(cast);enemy.casting=true;
    if(rangedAttack(kind)) {enemy.attackState='aim';enemy.attackProgress=0;}
    if(!isChannel(kind) && !rangedAttack(kind)) {enemy.movementLocked=true;enemy.attackState='windup';}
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
      else {game.vfx.burst(x,.4,z,'#A4DB55',12,4,.7);game.vfx.shockwave(x,.1,z,'#A4DB55',1.65,.4);}
      if(this.contains(cast)) {
        const hit=this.damage(cast,kind==='spit'?2:1);
        if(kind==='frost' && hit===true) game.player.chillTimer=Math.max(game.player.chillTimer,3);
      }
      if(kind==='spit' && this.hazards.length<4) this.hazards.push({x,z,life:2.2,tick:.7,marker:this.ring(x,z,1.65,'#A4DB55',true)});
    } else if(!source.dead && kind==='heal') {
      for(const ally of game.enemies) {
        if(!ally.dead && !ally.isBoss && Math.hypot(ally.x-source.x,ally.z-source.z)<=10) ally.heal(ally.maxHp*.1);
      }
      game.vfx.shockwave(source.x,.2,source.z,'#CB87EA',10,.5);
    } else if(!source.dead && kind==='summon') {
      if(source.summons<6 && game.enemies.length<=880) {
        for(const side of [-1,1]) {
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
  release(cast,interrupted=false) {
    const source=cast.source;source.casting=false;source.movementLocked=cast.lockedBefore;
    source.attackProgress=0;
    source.attackState='ready';source.chargeState='ready';
    if(!isChannel(cast.kind) && !rangedAttack(cast.kind)) source.recoveryTimer=.55;
    if(interrupted) this.stats.interrupted++;
    for(const mesh of [cast.marker,cast.projectile?.userData.trail,cast.projectile,cast.path]) this.remove(mesh);
  }
  update(dt) {
    const game=this.game,p=game.player;
    if(game.fsm.currentStateId!=='PLAYING' || !p || p.count<=0) return;
    for(let i=this.entries.length-1;i>=0;i--) {
      const entry=this.entries[i];entry.timer-=dt;entry.enemy.entryTimer=Math.max(0,entry.timer);
      entry.marker.material.opacity=.35+.5*Math.sin(Math.PI*entry.timer/entry.total)**2;
      if(entry.timer<=0 || entry.enemy.dead) {entry.enemy.entryTimer=0;this.remove(entry.marker);this.entries.splice(i,1);}
    }
    for(let i=this.hazards.length-1;i>=0;i--) {
      const hazard=this.hazards[i];hazard.life-=dt;hazard.tick-=dt;
      if(hazard.life<=0) {this.remove(hazard.marker);this.hazards.splice(i,1);continue;}
      hazard.marker.material.opacity=.12+Math.min(.12,hazard.life*.1);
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
      if(source.dead && !rangedAttack(cast.kind)) {this.release(cast,true);this.pending.splice(i,1);continue;}
      cast.timer-=dt*(cast.phase==='dash'?Math.max(.3,source.slowFactor):1);
      const progress=THREE.MathUtils.clamp(1-cast.timer/cast.total,0,1);
      cast.marker.scale.setScalar(.85+progress*.15);
      if(isChannel(cast.kind)) cast.marker.position.set(source.x,.09,source.z);
      if(cast.projectile) {source.attackProgress=progress;updateEnemyProjectile(game,cast,progress);}
      if(cast.phase==='dash') {
        const previousX=source.x,previousZ=source.z;
        source.x=THREE.MathUtils.lerp(cast.startX,cast.x,progress);source.z=THREE.MathUtils.lerp(cast.startZ,cast.z,progress);
        source.group.position.set(source.x,0,source.z);
        if(!cast.hit && p.y<1.3 && segmentDistance(p.x,p.z,previousX,previousZ,source.x,source.z)<spec.radius+p.getRadius()*.18) {
          this.damage(cast,cast.kind==='rush'?3:source.spec.contactDamage || 1);cast.hit=true;
        }
      }
      if(cast.timer>0) continue;
      if(spec.dash && cast.phase==='windup') {
        cast.phase='dash';cast.timer=cast.total=spec.dash;source.attackState='dash';source.chargeState='dash';continue;
      }
      if(cast.phase!=='dash') this.finish(cast);
      this.release(cast);this.pending.splice(i,1);
    }
    const candidates=[];
    for(const enemy of game.enemies) {
      if(enemy.dead || enemy.isBoss || enemy.z<p.z-4 || enemy.z>p.z+enemyAwakeDistance(enemy) || enemy.entryTimer>0
        || enemy.group.visible===false || enemy.spawnFade!==undefined && enemy.spawnFade<.9) continue;
      enemy.abilityCooldown=Math.max(0,enemy.abilityCooldown-dt);
      if(enemy.casting || enemy.recoveryTimer>0 || enemy.abilityCooldown>0) continue;
      const kind=attackKind(enemy),spec=ENEMY_ATTACKS[kind];
      const distance=Math.hypot(enemy.x-p.x,enemy.z-p.z);
      if(!spec || distance>spec.range) continue;
      if(kind==='summon' && (enemy.summons>=6 || game.enemies.length>880)) continue;
      if(kind==='heal' && !game.enemies.some(ally=>!ally.dead && !ally.isBoss && ally.hp<ally.maxHp && Math.hypot(ally.x-enemy.x,ally.z-enemy.z)<10)) continue;
      if(kind==='ward' && !wardTargets(game,enemy).length) {enemy.abilityCooldown=.5;continue;}
      if((kind==='rally' || kind==='purify') && !supportTargets(game,enemy,kind).length) {enemy.abilityCooldown=.5;continue;}
      candidates.push({enemy,kind,priority:distance<8?0:spec.dash?1:rangedAttack(kind)?2:3});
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
    for(const cast of this.pending) this.release(cast);
    for(const entry of this.entries) entry.enemy.entryTimer=0;
    this.pending.length=0;this.hazards.length=0;this.entries.length=0;this.nextAttackAt=0;this.announcedTypes.clear();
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
