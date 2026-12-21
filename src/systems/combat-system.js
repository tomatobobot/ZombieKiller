import { Audio } from '../platform/audio.js';
import {FORMATIONS,COUNTER} from '../data/formations.js';
import {patrolAdjustment,hasHeavyFire} from '../data/route-packs.js';
import {ZTargetIndex} from '../core/z-target-index.js';
import {ProjectileTrace} from '../core/projectile-trace.js';
import {THREE} from '../engine/three.js';

const DRONE_RANGE=36,DRONE_SHOT_SPEED=56;
const TANK_RANGE=44,TANK_SHOT_SPEED=40;

// Stack speed bonuses with diminishing returns above ten volleys a second.
// The rate approaches 14 Hz even when overdrive, boost and kill buffs coincide.
function volleyInterval(hz) {
  const excess=Math.max(0,hz-10);
  return 1/(excess?10+4*excess/(4+excess):hz);
}

class CombatSystem {
  constructor(game) {
    this.game = game;
    this.supportMuzzle = new THREE.Vector3();
    this.targets={gates:[],doors:[],props:[],enemies:[]};this.trace=new ProjectileTrace();
    this.index={gates:new ZTargetIndex(),doors:new ZTargetIndex(),props:new ZTargetIndex(),enemies:new ZTargetIndex()};
  }
  clear() {this.trace.clear();for(const key of ['gates','doors','props','enemies']) {this.index[key].clear();this.targets[key].length=0;}}

  updateShooting(dt) {
    const boost=this.game.firepower,wcfg=boost.weapon;
    const rateMult = this.game.player.getEffectiveFireRateMult ? this.game.player.getEffectiveFireRateMult() : this.game.player.fireRateMult;
    const requestedHz=Math.max(.4,rateMult)/(wcfg.fireInterval*(this.game.runTime<boost.fastUntil?.83:1));
    const interval=volleyInterval(requestedHz);
    this.game.player.fireTimer -= dt;

    if (this.game.player.fireTimer <= 0) {
      const elements = this.game.builds.projectile(wcfg);
      this.game.player.fireTimer = Math.max(0, this.game.player.fireTimer + interval);
      this.game.player.getMuzzlePositions(this.game.muzzleScratch);
      const counter=this.game.muzzleScratch.length>0 && this.game.dodge.consumeCounter();
      const formation=FORMATIONS[this.game.player.formationMode];
      this.game.player.triggerMuzzleFlash(counter?'#FFE29B':elements.color,this.game.muzzleScratch);
      const critical=++boost.volley%12===0 && boost.tier>0;
      const adjustment=patrolAdjustment(this.game);
      const heavy=hasHeavyFire(this.game) && adjustment>0;
      const power=this.game.player.getPowerScale(1-.45*adjustment,1-(heavy?.78:.45)*adjustment);
      // Combine modest rate bonuses into each volley. Stacked buffs still have a ceiling.
      const rateDamage=Math.min(1.35,requestedHz*interval);
      const volleyDamage=wcfg.dmg*rateDamage*(critical?1.5:1)*(this.game.runTime<boost.powerUntil?1.25:1)*power*(counter?COUNTER.damage:1);
      const life=wcfg.range/wcfg.bulletSpeed;

      // Distribute the evolved fan over the team to bound the number of projectiles.
      const size=this.game.muzzleScratch.length;
      const compact=size>=8 || interval<.12;
      const pellets=boost.tier?Math.min(wcfg.pellets,Math.floor(16/Math.max(1,size))):wcfg.pellets;
      let muzzle=0;
      for (const m of this.game.muzzleScratch) {
        const offset=(muzzle++ + boost.volley)%wcfg.pellets;
        for (let i=0;i<pellets;i++) {
          const p=pellets===wcfg.pellets?i:(offset+Math.floor(i*wcfg.pellets/pellets))%wcfg.pellets;
          const fan=Math.max(-1,Math.min(1,(m.x-this.game.player.x)/Math.max(.5,this.game.player.getRadius())))*formation.fan;
          const spreadAngle = fan+((wcfg.unlock || boost.tier) && wcfg.pellets>1
            ? (p/(wcfg.pellets-1)-.5)*wcfg.spread*2.2
            : (Math.random() - 0.5) * wcfg.spread * (wcfg.pellets > 1 ? 2.2 : 1))*formation.spread;
          this.game.bullets.spawn({
            ...elements,source:wcfg.id,critical,compact,
            x: m.x,
            y: m.y,
            z: m.z,
            vx: Math.sin(spreadAngle) * wcfg.bulletSpeed,
            vz: Math.cos(spreadAngle) * wcfg.bulletSpeed,
            dmg: volleyDamage / pellets,
            pierce: wcfg.pierce+(counter?COUNTER.pierce:0),
            armorPierce:Math.min(.7,formation.armorPierce+(wcfg.armorPierce || 0)),counter,
            knockback:counter?COUNTER.knockback:wcfg.knockback || 0,
            splashRadius: wcfg.splashRadius,
            life,
            chainCount: Math.max(wcfg.chainCount || 0,this.game.builds.has('stormLink')?1:0),
            chainRadius: wcfg.chainRadius || 3.6,
            slowFactor: wcfg.slowFactor,
            slowDuration: wcfg.slowDuration
          });
        }
      }
      Audio.playShoot(wcfg.id);
    }

    if (this.game.player.droneCount > 0 && this.game.player.drones.length > 0) {
      this.game.player.droneFireTimer -= dt;
      if (this.game.player.droneFireTimer <= 0) {
        this.game.player.droneFireTimer = this.game.builds.droneInterval();
        let targetEnemy = null;
        let bestDistSq = DRONE_RANGE * DRONE_RANGE;
        const px = this.game.player.x, pz = this.game.player.z, minDz = pz - 2, maxDz = pz + DRONE_RANGE;
        for (const e of this.game.enemies) {
          if (e.dead || e.z < minDz || e.z > maxDz) continue;
          const dx = e.x - px, dz = e.z - pz, d2 = dx * dx + dz * dz;
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            targetEnemy = e;
          }
        }
        for (const drone of this.game.player.drones) {
          const {x:sx,y:sy,z:sz}=drone.userData.muzzleSprite.getWorldPosition(this.supportMuzzle);
          let vx = 0;
          let vz = DRONE_SHOT_SPEED;
          if (targetEnemy) {
            const dx = targetEnemy.x - sx;
            const dz = targetEnemy.z - sz;
            const len = Math.hypot(dx, dz) || 1;
            vx = (dx / len) * DRONE_SHOT_SPEED;
            vz = (dz / len) * DRONE_SHOT_SPEED;
          }
          this.game.bullets.spawn({
            ...this.game.builds.projectile(wcfg,true),
            x: sx,
            y: sy,
            z: sz,
            vx,
            vz,
            dmg: 22 * this.game.player.damageMult * (this.game.player.droneDamageMult || 1) * this.game.builds.droneDamage(),
            pierce: 1,
            life: DRONE_RANGE/DRONE_SHOT_SPEED,
            isDroneBolt: true,source:'无人机',
            chainCount: this.game.builds.has('droneRelay') ? 1 : 0, chainRadius: 3.6
          });
          drone.userData.muzzleTimer = 0.08;
          drone.userData.muzzleSprite.material.opacity = 0.95;
        }
      }
    }

    if (this.game.player.hasTank) {
      this.game.player.tankFireTimer -= dt;
      if (this.game.player.tankFireTimer <= 0) {
        this.game.player.tankFireTimer = this.game.challenge?.id==='vehicle'?.425:.85;
        this.game.player.triggerTankRecoil();
        const {x,y,z}=this.game.player.tankMesh.userData.muzzleSprite.getWorldPosition(this.supportMuzzle);
        this.game.vfx.burst(x,y,z,'#FFAE24',10,6.5,.85);
        this.game.vfx.burst(x,y,z-.1,'#B8C4D4',5,3.2,.7);
        this.game.bullets.spawn({
          x,
          y,
          z,
          vx: 0,
          vz: TANK_SHOT_SPEED,
          life: TANK_RANGE/TANK_SHOT_SPEED,
          dmg: 68 * this.game.player.damageMult,
          color: '#FF9E1B',
          pierce: 1,
          splashRadius: 2.3,
          isTankShell: true,source:'坦克'
        });
        Audio.playExplosion();
      }
    }
  }

  _traceBullet(b,endX,endZ) {
    const trace=this.trace,fromZ=Math.min(b.prevZ,endZ),toZ=Math.max(b.prevZ,endZ);
    trace.begin(b,endX,endZ);
    const events=this.game.expedition.events;
    trace.addTime('objective',events.active?.target,events.bulletHitTime(b,endX,endZ));
    const straight=b.vx===0;
    // Preserve the cheap straight-shot rejection before calculating contact
    // time. Only genuine intersections enter the shared, reusable hit list.
    for(const g of (this.targets.gates=this.index.gates.linear?this.index.gates.all:this.index.gates.query(fromZ,toZ))) {
      if(!g.canHitScrew || Math.abs(b.y-(g.y+1.1))>1.8) continue;
      if(straight && (Math.abs(b.x-g.x)>g.width*.5 || toZ<g.z-.6 || fromZ>g.z+.6)) continue;
      trace.add('gate',g,g.width*.5,.6);
    }
    for(const d of (this.targets.doors=this.index.doors.linear?this.index.doors.all:this.index.doors.query(fromZ,toZ))) {
      if(d.dead || Math.abs(b.y-(d.y+1.1))>1.6) continue;
      if(straight && (Math.abs(b.x-d.x)>d.width*.52 || toZ<d.z-.45 || fromZ>d.z+.45)) continue;
      trace.add('door',d,d.width*.52,.45);
    }
    for(const p of (this.targets.props=this.index.props.linear?this.index.props.all:this.index.props.query(fromZ,toZ))) {
      if(p.dead || !p.isShootable() || Math.abs(b.y-(p.y+.8))>1.7) continue;
      if(straight && (Math.abs(b.x-p.x)>p.radius+.25 || toZ<p.z-p.radius-.3 || fromZ>p.z+p.radius+.3)) continue;
      trace.add('prop',p,p.radius+.25,p.radius+.3);
    }
    for(const e of (this.targets.enemies=this.index.enemies.linear?this.index.enemies.all:this.index.enemies.query(fromZ,toZ))) {
      if(e.dead || b.hitSet.has(e)) continue;
      if(straight && (Math.abs(b.x-e.x)>e.radius+.22 || toZ<e.z-e.radius-.35 || fromZ>e.z+e.radius+.35)) continue;
      trace.add('enemy',e,e.radius+.22,e.radius+.35);
    }
    return trace.ordered();
  }

  updateBullets(dt) {
    const active=this.game.bullets.pool.active;
    if(!active.length) return;
    let minZ=Infinity,maxZ=-Infinity;
    for(const b of active) {
      const end=b.z+b.vz*Math.max(0,Math.min(dt,b.life));
      minZ=Math.min(minZ,b.z,end);maxZ=Math.max(maxZ,b.z,end);
    }
    for(const key of ['gates','doors','props']) {
      this.index[key].rebuild(this.game[key],minZ,maxZ);this.targets[key]=this.index[key].all;
    }
    // Pad enemy Z window so splash/chain/bomber secondary queries can reuse the index safely.
    this.index.enemies.rebuild(this.game.enemies,minZ-10,maxZ+10);this.targets.enemies=this.index.enemies.all;
    for(let i=active.length-1;i>=0;i--) {
      const b=active[i];
      if(b.life<=0) {this.game.bullets.pool.releaseAt(i);continue;}
      const travel=Math.max(0,Math.min(dt,b.life));b.life-=travel;
      b.prevX=b.x;b.prevZ=b.z;
      const endX=b.x+b.vx*travel,endZ=b.z+b.vz*travel;
      let consumed=false;
      for(const hit of this._traceBullet(b,endX,endZ)) {
        const e=hit.entity;
        if(e.dead || e.consumed || hit.kind==='enemy' && b.hitSet.has(e)) continue;
        b.x=b.prevX+(endX-b.prevX)*hit.time;b.z=b.prevZ+(endZ-b.prevZ)*hit.time;
        if(hit.kind==='objective') {
          if(!this.game.expedition.events.hitBullet(b,e)) continue;
          consumed=true;break;
        }
        if(hit.kind==='gate') {
          const res=e.onBulletHit(b.dmg);if(!res.hit) continue;
          this.game.vfx.burst(b.x,b.y,b.z,res.flipped?'#6CFD0F':'#FFD23F',res.flipped?14:4,5,.7);
          if(res.flipped) {
            Audio.playGateFlip();this.game.hud.spawnFloater(e.x,e.y+2.7,e.z,'门已翻转!','#6CFD0F',20,1);
          } else Audio.playScrewHit();
          consumed=true;break;
        }
        if(hit.kind==='door') {
          const killed=e.takeDamage(b.dmg);
          this.game.vfx.burst(b.x,b.y,b.z,e.kind==='LaserDoor'?'#FF4E4E':'#C88D4B',killed?16:4,6,.75);
          if(killed) {
            this.game.runGold+=25;this.game.player.addUnits(e.rewardUnits);
            this.game.hud.spawnFloater(e.x,e.y+2.2,e.z,`破门 +${e.rewardUnits}人`,'#6CFD0F',19,1);Audio.playEnemyDie();
          }
          consumed=true;break;
        }
        if(hit.kind==='prop') {
          if(!e.isShootable()) continue;
          const killed=e.takeDamage(b.dmg);
          this.game.vfx.burst(b.x,b.y,b.z,e.kind==='iceWall'?'#6EE7FF':'#FFD23F',killed?14:3,6,.7);
          if(killed) this.game.interactions.breakProp(e,{ignited:b.fire});
          consumed=true;break;
        }
        b.hitSet.add(e);
        e.shoulder?.hit(b);
        this.game.builds.hit(e,b,e.parts?.hit(b) ?? 1);

        if (b.splashRadius > 0) {
          // Dense volleys can obscure the approaching group. Combine only the
          // visual blasts, keeping the individual splash hits below.
          if (e.typeId!=='LittleEnemy' || e.dead || !(e.nextBlastAt>this.game.runTime)) {
            e.nextBlastAt=this.game.runTime+.12;
            this.game.vfx.explode(b.x, 0.5, b.z, {
              type: 'rocket',
              radius: b.splashRadius,
              scale: b.isTankShell ? 0.95 : 0.72
            });
          }
          const sr = b.splashRadius, bx = b.x, bz = b.z;
          this.index.enemies.forEachInRange(bz - sr, bz + sr, other => {
            if (other === e || other.dead) return;
            const dx = other.x - bx, dz = other.z - bz, lim = sr + other.radius;
            if (dx * dx + dz * dz <= lim * lim) this.game.builds.hit(other, b, 0.65, true);
          });
        }

        if (b.chainCount > 0) {
          let jumps = b.chainCount;
          let prevX = e.x;
          let prevZ = e.z;
          const cr = b.chainRadius;
          const color = b.shotStyle==='storm'?'#C6A1FF':b.isDroneBolt?b.sheathMat.color:'#4DE8FF';
          while (jumps > 0) {
            let nextTarget = null;
            this.index.enemies.forEachInRange(prevZ - cr, prevZ + cr, other => {
              if (other === e || other.dead || b.hitSet.has(other)) return;
              const dx = other.x - prevX, dz = other.z - prevZ, lim = cr + other.radius;
              if (dx * dx + dz * dz <= lim * lim) { nextTarget = other; return false; }
            });
            if (!nextTarget) break;
            b.hitSet.add(nextTarget);
            this.game.vfx.spawnLightning(prevX, 1.0, prevZ, nextTarget.x, 1.0, nextTarget.z, color, 0.16);
            this.game.builds.hit(nextTarget, b, 0.75, true);
            prevX = nextTarget.x;
            prevZ = nextTarget.z;
            jumps--;
          }
        }

        b.pierceLeft -= 1;
        if (b.pierceLeft <= 0) {
          consumed = true;
          break;
        }
      }
      if(consumed || b.life<=0) this.game.bullets.pool.releaseAt(i);
      else {b.x=endX;b.z=endZ;}
    }
    this.trace.clear();
  }

  damageEnemy(enemy, dmg, slowFactor = 1, slowDuration = 0,armorPierce=0,bullet=null) {
    if (enemy.dead) return;
    if(enemy.isBoss && dmg>0) this.game.bosses.engage(enemy);
    if (enemy.vulnerableTimer > 0) dmg *= 1.2;
    if (slowFactor <= 0.6 && slowDuration > 0) this.game.builds.markCold(enemy,slowDuration);
    const armor = enemy.armor,hp=enemy.hp;
    const killed = enemy.takeDamage(dmg, slowFactor, slowDuration,armorPierce);
    this.game.firepower.record(bullet?.source,hp-Math.max(0,enemy.hp)+armor-enemy.armor);
    if (armor > 0 && enemy.armor <= 0) this.game.hud.spawnFloater(enemy.x, enemy.spriteH + 0.6, enemy.z, '护甲击破!', '#6FADDF', 19, 0.9);
    if (!killed && enemy.typeId==='LittleEnemy' && dmg>0 && dmg<1) return;
    this.game.vfx.burst(enemy.x, 0.9, enemy.z, slowDuration > 0 ? '#6EE7FF' : '#8BFF6B', killed ? 12 : 3, 5.5, enemy.isBoss ? 1.2 : 0.75);
    if(bullet?.critical && dmg>=1) {
      this.game.hud.spawnFloater(enemy.x,2,enemy.z,'暴击 '+Math.ceil(dmg),'#ffe290',18,.55);
      Audio.playCritical();
    } else if (Math.random() < 0.32 || killed || enemy.isBoss) {
      this.game.hud.spawnFloater(
        enemy.x,
        enemy.isBoss ? 3.2 : 1.5,
        enemy.z,
        Math.ceil(dmg).toString(),
        slowDuration > 0 ? '#6EE7FF' : '#FFFFFF',
        enemy.isBoss ? 19 : 14,
        0.55
      );
    }

    if (killed) {
      enemy.combatDefeated=true;
      this.game.enemyAbilities.onDefeated(enemy);
      this.game.builds.onKill(enemy);
      this.game.kills += 1;
      const diff = this.game.activeDiff || this.game._getDiff();
      const magnetGoldMult = this.game.player && this.game.player.magnetTimer > 0 ? 2 : 1;
      this.game.runGold += Math.round(enemy.gold * (diff.goldMult || 1) * magnetGoldMult);
      this.game.performance.kill(enemy);
      this.game.firepower.kill(enemy);
      Audio.playEnemyDie();

      // Dense late patrols must not refill an orbital strike with its own kills.
      const skillGain = enemy.isMiniBoss ? 18 : enemy.typeId === 'PanHuEnemy' || enemy.isBomber ? 6 : enemy.skillGain ?? 4;
      if (this.game.skillEnergy < 100) {
        this.game.skillEnergy = Math.min(100, this.game.skillEnergy + skillGain*(this.game.challenge?.id==='daily'?2:1));
      }

      if (enemy.isBomber) {
        this.game.vfx.explode(enemy.x, 0.5, enemy.z, { type: 'fire', radius: 4.2, scale: 1.05 });
        Audio.playExplosion();
        this.game.world.shake(0.22, 0.24);
        const splashDmg = 95 * (this.game.currentChapter.hpScale || 1);
        for (const other of this.game.enemies) {
          if (other === enemy || other.dead || Math.abs(other.z - enemy.z) > 4.2 + other.radius) continue;
          const dx = other.x - enemy.x, dz = other.z - enemy.z, lim = 4.2 + other.radius;
          if (dx * dx + dz * dz <= lim * lim) this.damageEnemy(other, splashDmg);
        }
      }

      if (enemy.isBoss) {
        if(bullet && this.game.bossEngaged) this.game.firepower.finale=.42;
        this.game.vfx.explode(enemy.x, 1.2, enemy.z, { type: 'boss', radius: 7.0, scale: 1.65 });
        this.game.world.shake(0.45, 0.5);
      } else if (enemy.isMiniBoss) {
        const dropped=enemy.routeEnemy && this.game.expedition.route.dropEliteKit(enemy);
        if(!dropped) {
          this.game.player.addUnits(5);
          this.game.player.addShield(1);
        }
        this.game.vfx.explode(enemy.x, 0.9, enemy.z, { type: 'boss', radius: 5.0, scale: 1.2 });
        this.game.world.shake(0.32, 0.35);
        this.game.hud.spawnFloater(enemy.x, 2.3, enemy.z, dropped?'精英掉落医疗箱':'击败精英 +5人!', '#FFD23F', 22, 1.15);
      }
    } else {
      Audio.playEnemyHit();
    }
  }

  meteorImpact(x, z) {
    Audio.playExplosion();
    this.game.world.shake(0.28, 0.28);
    this.game.vfx.explode(x, 0.3, z, { type: 'fire', radius: 3.4, scale: 1.0 });
    if (this.game.player && this.game.player.y < 1.2 && Math.hypot(this.game.player.x - x, this.game.player.z - z) < 2.65) {
      this.game.interactions.damagePlayer(2, '陨石轰击');
    }
  }

  activateSkill() {
    if (this.game.fsm.currentStateId !== 'PLAYING' || !this.game.player || this.game.skillEnergy < 100) return;
    this.game.skillEnergy = 0;
    Audio.playSkill();
    this.game.world.shake(0.42, 0.45);
    this.game.ui.showToast('轨道打击', '全频高能齐射！', '清空前方尸潮并触发连锁电弧');

    const pz = this.game.player.z;
    const span = (this.game.currentChapter ? this.game.currentChapter.roadWidth : 9.6) * 0.34;
    for (let i = 0; i < 4; i++) {
      const sx = (i % 2 === 0 ? -0.55 : 0.55) * span;
      const sz = pz + 11 + i * 7;
      const delay = 0.16 + i * 0.14;
      this.game.pendingAirstrikes.push({ x: sx, z: sz, timer: delay });
      this.game.vfx.spawnAirstrikeTelegraph(sx, sz, delay);
    }

    let arcLeft = 8;
    for (const e of this.game.enemies) {
      if (arcLeft <= 0) break;
      if (e.dead || e.z < pz - 2 || e.z > pz + 42) continue;
      this.game.vfx.spawnLightning(this.game.player.x, 4.5, pz + 4, e.x, 1.2, e.z, '#0BF8FE', 0.24);
      this.damageEnemy(e, 240 * (this.game.player.damageMult || 1), 0.35, 2.5);
      arcLeft--;
    }
  }

  airstrikeDrop(x, z) {
    Audio.playExplosion();
    this.game.world.shake(0.32, 0.28);
    this.game.vfx.explode(x, 0.3, z, { type: 'airstrike', radius: 5.6, scale: 1.45 });
    const dmg = 260 * (this.game.player ? this.game.player.damageMult : 1);
    for (const e of this.game.enemies) {
      if (e.dead || Math.abs(e.z - z) > 5.5 + e.radius) continue;
      const dx = e.x - x, dz = e.z - z, lim = 5.5 + e.radius;
      if (dx * dx + dz * dz <= lim * lim) this.damageEnemy(e, dmg);
    }
  }

  queueAirstrike() {
    const pz = this.game.player ? this.game.player.z : 0;
    const roadW = this.game.currentChapter ? this.game.currentChapter.roadWidth : 9.6;
    const span = roadW * 0.35;
    for (let i = 0; i < 5; i++) {
      const sx = (Math.random() - 0.5) * span * 2;
      const sz = pz + 14 + i * 6;
      const delay = 0.32 + i * 0.22;
      this.game.pendingAirstrikes.push({ x: sx, z: sz, timer: delay });
      this.game.vfx.spawnAirstrikeTelegraph(sx, sz, delay);
    }
    Audio.playWeaponUp();
    this.game.ui.showToast('战术空袭', '呼唤覆盖轰炸！', '前方尸潮即将遭受连续打击');
  }
}

export { CombatSystem };
