import { BUILD_CARDS, BUILD_PAIRS, FIRE_WEAPONS } from '../data/builds.js';
import { SHOT_STYLES, shotStyle } from '../data/skill-effects.js';
import { WEAPONS } from '../data/weapons.js';

// Each common zombie absorbs an initial burst at full damage. Beyond 12 m
// only the excess falls off. Use simulation time so pellets, splash, and
// chained hits share the same allowance regardless of frame rate.
function rangedDamage(game,enemy,bullet,damage) {
  if(bullet.counter || damage<=0 || enemy.typeId!=='LittleEnemy' || enemy.isMiniBoss) return damage;
  const gap=enemy.z-Math.max(game.player.z,bullet.originZ ?? game.player.z)-12;
  if(gap<=0) return damage;
  const capacity=enemy.maxHp*.32;
  const elapsed=game.runTime-(enemy.lastVolleyAt ?? game.runTime);
  const adjustment=enemy.patrolAdjustment || 0;
  const recovery=.34-.13*adjustment;
  const available=Math.min(capacity,(enemy.volleyRemaining ?? capacity)+elapsed*enemy.maxHp*recovery);
  const direct=Math.min(available,damage);
  enemy.volleyRemaining=available-direct;
  enemy.lastVolleyAt=game.runTime;
  // Fully evolved volleys can otherwise erase an entire patrol at the far
  // edge of the screen through splash and piercing alone.
  const distance=5-3.45*adjustment;
  return direct+(damage-direct)/(1+(gap/distance)**4);
}

class BuildSystem {
  constructor(game) { this.game=game; this.clear(); }

  clear() {
    this.modules=new Set();
    this.effects=new Map();
    this.queue=[];
    this.announced=new Set();
    this.supplyKills=0;
    this.procs={ shock:0, burn:0, drone:0 };
  }

  has(id) { return this.modules.has(id); }

  canAcquire(id) {
    const card=Object.hasOwn(BUILD_CARDS,id)?BUILD_CARDS[id]:null;
    return !!card && !this.has(id) && (!card.requires || this.has(card.requires))
      && (!card.group || ![...this.modules].some(owned=>BUILD_CARDS[owned].group===card.group));
  }

  acquire(id) {
    if(!this.canAcquire(id)) return false;
    this.modules.add(id);
    if(id==='droneCore') this.game.player.droneDamageMult=Math.min(3,this.game.player.droneDamageMult+0.25);
    this.game.skillFx.syncDrones();
    return true;
  }

  projectile(weapon, drone=false) {
    const elements={
      cold:!drone && (this.has('frostCore') || weapon.element==='cold'),
      fire:!drone && (this.has('pyroCore') || FIRE_WEAPONS.has(weapon.id)),
      electric:drone?this.has('droneRelay'):this.has('stormLink') || weapon.element==='electric'
    };
    const style=shotStyle(this.modules,elements,drone) || weapon.shotStyle || null;
    return {...elements,shotStyle:style,color:SHOT_STYLES[style]?.color || weapon.color};
  }

  status(enemy) {
    if(!this.effects.has(enemy)) this.effects.set(enemy,{ cold:0, burn:0, dps:0, tick:0 });
    return this.effects.get(enemy);
  }

  markCold(enemy,duration) {
    if(!enemy.dead) this.status(enemy).cold=Math.max(this.status(enemy).cold,duration);
  }

  hit(enemy,bullet,scale=1,secondary=false) {
    if(enemy.dead) return;
    this.game.skillFx.impact(enemy,bullet);
    const damage=rangedDamage(this.game,enemy,bullet,bullet.dmg*scale);
    const cold=(this.effects.get(enemy)?.cold || 0)>0 || enemy.slowTimer>0 && enemy.slowFactor<=0.6;
    if(bullet.fire) {
      const status=this.status(enemy);
      status.burn=this.has('deepEmbers')?4:2.5;status.dps=Math.max(status.dps,damage*0.36*(this.has('deepEmbers')?1.7:1));
    }
    this.game.combat.damageEnemy(enemy,damage,
      bullet.cold?Math.min(bullet.slowFactor ?? 1,0.6):bullet.slowFactor,
      bullet.cold?Math.max(bullet.slowDuration || 0,2):bullet.slowDuration,bullet.armorPierce || 0,bullet);
    if(bullet.knockback && !secondary && !enemy.dead && !enemy.isBoss && !enemy.movementLocked) {
      enemy.z+=bullet.knockback;enemy.group.position.z=enemy.z;
      this.game.combat.index.enemies.relocate(enemy);
    }
    if(!secondary && bullet.electric && cold && this.has('stormLink') && (enemy.comboReadyAt || 0)<=this.game.runTime) {
      if(this.enqueue('shock',enemy,damage*0.6)) {
        enemy.comboReadyAt=this.game.runTime+(this.has('thunderhead')?1.1:.7);
        this.procs.shock++;this.announce('shock','霜电连锁','#9DF4FF');
      }
    }
    if(enemy.dead && bullet.isDroneBolt && this.has('droneRelay')) {
      this.game.skillEnergy=Math.min(100,this.game.skillEnergy+this.droneEnergy());
      this.procs.drone++;
      if(this.has('supplyWing') && ++this.supplyKills%8===0) this.game.player.addShield(1);
    }
  }

  onKill(enemy) {
    const status=this.effects.get(enemy);
    this.effects.delete(enemy);
    if((status?.burn>0 || status?.burnTick) && this.has('fuelCatalyst')) {
      if(this.enqueue('burn',enemy,status.dps*1.8)) {
        this.procs.burn++;this.announce('burn','燃烧连爆','#FFB06A');
      }
    }
  }

  enqueue(kind,enemy,damage) {
    if(this.queue.length>=32) return false;
    this.queue.push({kind,x:enemy.x,z:enemy.z,damage,expires:this.game.runTime+0.7});
    return true;
  }

  announce(id,name,color) {
    if(this.announced.has(id)) return;
    this.announced.add(id);
    this.game.ui.showToast('流派联动',name,'组合效果已触发');
    this.game.hud.spawnFloater(this.game.player.x,3,this.game.player.z,name,color,21,1.1);
  }

  update(dt) {
    if(this.game.fsm.currentStateId!=='PLAYING') return;
    for(const [enemy,status] of this.effects) {
      if(enemy.dead || enemy.z<this.game.player.z-8 || enemy.z>this.game.player.z+120) {this.effects.delete(enemy);continue;}
      status.cold=Math.max(0,status.cold-dt);
      if(status.burn>0) {
        const elapsed=Math.min(dt,status.burn);
        status.burn-=elapsed;status.tick+=elapsed;
        if(status.tick>=0.25 || status.burn===0) {
          const damage=status.dps*status.tick;status.tick=0;
          status.burnTick=true;
          this.game.combat.damageEnemy(enemy,damage);
          status.burnTick=false;
          this.game.vfx.burst(enemy.x,0.9,enemy.z,'#FF8A45',2,2,0.5);
        }
      }
      if(status.cold===0 && status.burn===0) this.effects.delete(enemy);
    }
    // Chain reactions are queued and bounded instead of recursing through a whole swarm.
    let processed=0;
    while(processed<6 && this.queue.length) {
      const event=this.queue.shift();
      if(event.expires<this.game.runTime) continue;
      processed++;
      const radius=event.kind==='shock' ? (this.has('absoluteZero')?4.5:3.1) : this.has('wildfire')?3.9:this.has('deepEmbers')?2:2.7;
      const damage=event.damage*(event.kind==='shock' ? this.has('thunderhead')?1.65:this.has('absoluteZero')?.8:1 : this.has('wildfire')?.8:1);
      this.game.vfx.shockwave(event.x,0.12,event.z,event.kind==='shock'?'#9DF4FF':'#FF9E58',radius,0.35);
      this.game.skillFx.burst(event.kind,event.x,event.z,radius);
      let hits=0;
      for(const enemy of this.game.enemies) {
        if(enemy.dead) continue;
        const lim=radius+enemy.radius,dz=enemy.z-event.z;
        if(dz>lim || dz<-lim) continue;
        const dx=enemy.x-event.x;
        if(dx*dx+dz*dz>lim*lim) continue;
        this.game.combat.damageEnemy(enemy,damage,event.kind==='shock'?(this.has('absoluteZero')?.25:.45):1,event.kind==='shock'?(this.has('absoluteZero')?2:1.2):0);
        if(++hits>=6) break;
      }
    }
  }

  droneInterval() {return this.has('assaultWing')?.36:this.has('droneRelay')?.30:.42;}
  droneDamage() {return this.has('assaultWing')?1.6:this.has('supplyWing')?.8:1;}
  droneEnergy() {return this.has('assaultWing')?1:this.has('supplyWing')?8:3;}

  cardHint(id) {
    if(BUILD_CARDS[id]?.group) return '流派进阶二选一 · 选择后锁定该流派方向';
    if(id==='stormLink' && (this.has('frostCore') || WEAPONS[this.game.player.weaponId]?.element==='cold')) return '组合就绪：霜电连锁';
    if(id==='fuelCatalyst' && (this.has('pyroCore') || FIRE_WEAPONS.has(this.game.player.weaponId))) return '组合就绪：燃烧连爆';
    if(id==='droneRelay' && this.game.player.droneCount>0) return '组合就绪：无人机循环';
    if(BUILD_PAIRS[id]) return `后续可与「${BUILD_CARDS[BUILD_PAIRS[id]].name}」组合`;
    return '';
  }

  summary() {
    const labels=[];
    if(this.has('stormLink') && (this.has('frostCore') || WEAPONS[this.game.player?.weaponId]?.element==='cold')) labels.push('霜电连锁');
    if(this.has('fuelCatalyst') && (this.has('pyroCore') || FIRE_WEAPONS.has(this.game.player?.weaponId))) labels.push('燃烧连爆');
    if(this.has('droneRelay') && this.game.player?.droneCount>0) labels.push('无人机循环');
    for(const id of this.modules) if(BUILD_CARDS[id].group) labels.push(BUILD_CARDS[id].name);
    return labels.length?labels.join(' · '):[...this.modules].map(id=>BUILD_CARDS[id].name).join(' · ');
  }
}

export { BuildSystem };
