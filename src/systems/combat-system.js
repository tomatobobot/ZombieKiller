import { CONFIG } from '../data/config.js';
import { DoorEntity } from '../entities/door.js';
import { Audio } from '../platform/audio.js';
import {FORMATIONS,COUNTER} from '../data/formations.js';
import {ZTargetIndex} from '../core/z-target-index.js';
import {sweptHit} from '../core/swept-hit.js';

class CombatSystem {
  constructor(game) {
    this.game = game;
    this.targets={gates:[],doors:[],props:[],enemies:[]};
    this.index={gates:new ZTargetIndex(),doors:new ZTargetIndex(),props:new ZTargetIndex(),enemies:new ZTargetIndex()};
  }
  clear() {for(const key of ['gates','doors','props','enemies']) {this.index[key].clear();this.targets[key].length=0;}}

  updateShooting(dt) {
    const wcfg = CONFIG.WEAPONS[this.game.player.weaponId] || CONFIG.WEAPONS.PuTongiNanAK;
    const rateMult = this.game.player.getEffectiveFireRateMult ? this.game.player.getEffectiveFireRateMult() : this.game.player.fireRateMult;
    const interval = wcfg.fireInterval / Math.max(0.4, rateMult);
    this.game.player.fireTimer -= dt;

    if (this.game.player.fireTimer <= 0) {
      const elements = this.game.builds.projectile(wcfg);
      this.game.player.fireTimer += interval;
      this.game.player.getMuzzlePositions(this.game.muzzleScratch);
      const counter=this.game.muzzleScratch.length>0 && this.game.dodge.consumeCounter();
      const formation=FORMATIONS[this.game.player.formationMode];
      this.game.player.triggerMuzzleFlash(counter?'#FFE29B':elements.color,this.game.muzzleScratch);
      const dmgPerBullet = wcfg.dmg * this.game.player.getPowerScale()*(counter?COUNTER.damage:1);

      for (const m of this.game.muzzleScratch) {
        for (let p = 0; p < wcfg.pellets; p++) {
          const fan=Math.max(-1,Math.min(1,(m.x-this.game.player.x)/Math.max(.5,this.game.player.getRadius())))*formation.fan;
          const spreadAngle = fan+(wcfg.unlock && wcfg.pellets>1
            ? (p/(wcfg.pellets-1)-.5)*wcfg.spread*2.2
            : (Math.random() - 0.5) * wcfg.spread * (wcfg.pellets > 1 ? 2.2 : 1))*formation.spread;
          this.game.bullets.spawn({
            ...elements,
            x: m.x,
            y: m.y,
            z: m.z,
            vx: Math.sin(spreadAngle) * wcfg.bulletSpeed,
            vz: Math.cos(spreadAngle) * wcfg.bulletSpeed,
            dmg: dmgPerBullet / wcfg.pellets,
            pierce: wcfg.pierce+(counter?COUNTER.pierce:0),
            armorPierce:Math.min(.7,formation.armorPierce+(wcfg.armorPierce || 0)),counter,
            knockback:counter?COUNTER.knockback:wcfg.knockback || 0,
            splashRadius: wcfg.splashRadius,
            life: wcfg.life || 1.25,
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
        let bestDist = 36;
        for (const e of this.game.enemies) {
          if (e.dead || e.z < this.game.player.z - 2) continue;
          const dist = Math.hypot(e.x - this.game.player.x, e.z - this.game.player.z);
          if (dist < bestDist) {
            bestDist = dist;
            targetEnemy = e;
          }
        }
        const spd = 56;
        for (const drone of this.game.player.drones) {
          const sx = this.game.player.x + drone.position.x;
          const sy = this.game.player.y + drone.position.y;
          const sz = this.game.player.z + drone.position.z + 0.35;
          let vx = 0;
          let vz = spd;
          if (targetEnemy) {
            const dx = targetEnemy.x - sx;
            const dz = targetEnemy.z - sz;
            const len = Math.hypot(dx, dz) || 1;
            vx = (dx / len) * spd;
            vz = (dz / len) * spd;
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
            life: 0.9,
            isDroneBolt: true,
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
        this.game.player.tankFireTimer = 0.85;
        this.game.player.triggerTankRecoil();
        this.game.vfx.burst(this.game.player.x, this.game.player.y + 1.85, this.game.player.z - 1.45, '#FFAE24', 10, 6.5, 0.85);
        this.game.vfx.burst(this.game.player.x, this.game.player.y + 1.75, this.game.player.z - 1.55, '#B8C4D4', 5, 3.2, 0.7);
        this.game.bullets.spawn({
          x: this.game.player.x,
          y: this.game.player.y + 1.65,
          z: this.game.player.z - 1.25,
          vx: 0,
          vz: 40,
          dmg: 68 * this.game.player.damageMult,
          color: '#FF9E1B',
          pierce: 1,
          splashRadius: 2.3,
          isTankShell: true
        });
        Audio.playExplosion();
      }
    }
  }

  updateBullets(dt) {
    const active = this.game.bullets.pool.active;
    if(!active.length) return;
    let minZ=Infinity,maxZ=-Infinity;
    for(const bullet of active) {minZ=Math.min(minZ,bullet.z,bullet.z+bullet.vz*dt);maxZ=Math.max(maxZ,bullet.z,bullet.z+bullet.vz*dt);}
    // Build once per step, then query each projectile's short swept interval.
    for(const key of ['gates','doors','props','enemies']) {
      this.index[key].rebuild(this.game[key],minZ,maxZ);
      this.targets[key]=this.index[key].all;
    }
    for (let i = active.length - 1; i >= 0; i--) {
      const b = active[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.game.bullets.pool.releaseAt(i);
        continue;
      }
      const previousX=b.prevX=b.x;
      b.prevZ = b.z;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      const straight=b.vx===0,fromZ=Math.min(b.prevZ,b.z),toZ=Math.max(b.prevZ,b.z);

      let consumed = false;

      // Moving supply objectives use the same swept collision as normal shots.
      if(this.game.expedition.events.hitBullet(b)) {
        this.game.bullets.pool.releaseAt(i);
        continue;
      }

      // A. 检测螺丝门 (LuosiDrillController)
      for (const g of (this.index.gates.linear?this.targets.gates:(this.targets.gates=this.index.gates.query(fromZ,toZ)))) {
        if (g.consumed || !g.hasScrew) continue;
        if (Math.abs(b.y - (g.y + 1.1)) > 1.8) continue;
        if (straight?Math.abs(b.x-g.x)<=g.width*.5 && toZ>=g.z-.6 && fromZ<=g.z+.6:sweptHit(previousX,b.prevZ,b.x,b.z,g.x,g.z,g.width*.5,.6)) {
          const res = g.onBulletHit(b.dmg);
          if (res.hit) {
            this.game.vfx.burst(b.x, b.y, g.z - 0.3, res.flipped ? '#6CFD0F' : '#FFD23F', res.flipped ? 14 : 4, 5, 0.7);
            if (res.flipped) {
              Audio.playGateFlip();
              this.game.hud.spawnFloater(g.x, g.y + 2.7, g.z, '门已翻转!', '#6CFD0F', 20, 1.0);
            } else {
              Audio.playScrewHit();
            }
            consumed = true;
            break;
          }
        }
      }
      if (consumed) {
        this.game.bullets.pool.releaseAt(i);
        continue;
      }

      // B. 检测门 (DoorEntity)
      for (const d of (this.index.doors.linear?this.targets.doors:(this.targets.doors=this.index.doors.query(fromZ,toZ)))) {
        if (d.dead) continue;
        if (Math.abs(b.y - (d.y + 1.1)) > 1.6) continue;
        if (straight?Math.abs(b.x-d.x)<=d.width*.52 && toZ>=d.z-.45 && fromZ<=d.z+.45:sweptHit(previousX,b.prevZ,b.x,b.z,d.x,d.z,d.width*.52,.45)) {
          const killed = d.takeDamage(b.dmg);
          this.game.vfx.burst(b.x, b.y, d.z, d.kind === 'LaserDoor' ? '#FF4E4E' : '#C88D4B', killed ? 16 : 4, 6, 0.75);
          if (killed) {
            this.game.runGold += 25;
            this.game.player.addUnits(d.rewardUnits);
            this.game.hud.spawnFloater(d.x, d.y + 2.2, d.z, `破门 +${d.rewardUnits}人`, '#6CFD0F', 19, 1.0);
            Audio.playEnemyDie();
          }
          consumed = true;
          break;
        }
      }
      if (consumed) {
        this.game.bullets.pool.releaseAt(i);
        continue;
      }

      // C. 检测可射击道具 (油桶 / 冰墙 / 武器箱 / 悬浮球 / 地刺)
      for (const p of (this.index.props.linear?this.targets.props:(this.targets.props=this.index.props.query(fromZ,toZ)))) {
        if (p.dead || !p.isShootable()) continue;
        if (Math.abs(b.y - (p.y + 0.8)) > 1.7) continue;
        if (straight?Math.abs(b.x-p.x)<=p.radius+.25 && toZ>=p.z-p.radius-.3 && fromZ<=p.z+p.radius+.3:sweptHit(previousX,b.prevZ,b.x,b.z,p.x,p.z,p.radius+.25,p.radius+.3)) {
          const killed = p.takeDamage(b.dmg);
          this.game.vfx.burst(b.x, b.y, p.z, p.kind === 'iceWall' ? '#6EE7FF' : '#FFD23F', killed ? 14 : 3, 6, 0.7);
          if (killed) {
            this.game.interactions.breakProp(p, { ignited:b.fire });
          }
          consumed = true;
          break;
        }
      }
      if (consumed) {
        this.game.bullets.pool.releaseAt(i);
        continue;
      }

      // D. 检测僵尸敌人
      for (const e of (this.index.enemies.linear?this.targets.enemies:(this.targets.enemies=this.index.enemies.query(fromZ,toZ)))) {
        if (e.dead || b.hitSet.has(e)) continue;
        if (straight?Math.abs(b.x-e.x)<=e.radius+.22 && toZ>=e.z-e.radius-.35 && fromZ<=e.z+e.radius+.35:sweptHit(previousX,b.prevZ,b.x,b.z,e.x,e.z,e.radius+.22,e.radius+.35)) {
          b.hitSet.add(e);
          this.game.builds.hit(e,b);

          if (b.splashRadius > 0) {
            this.game.vfx.explode(b.x, 0.5, b.z, {
              type: 'rocket',
              radius: b.splashRadius,
              scale: b.isTankShell ? 0.95 : 0.72
            });
            for (const other of this.game.enemies) {
              if (other === e || other.dead) continue;
              if (Math.hypot(other.x - b.x, other.z - b.z) <= b.splashRadius + other.radius) {
                this.game.builds.hit(other,b,0.65,true);
              }
            }
          }

          if (b.chainCount > 0) {
            let jumps = b.chainCount;
            let prevX = e.x;
            let prevZ = e.z;
            for (const other of this.game.enemies) {
              if (jumps <= 0) break;
              if (other === e || other.dead || b.hitSet.has(other)) continue;
              if (Math.hypot(other.x - prevX, other.z - prevZ) <= b.chainRadius + other.radius) {
                b.hitSet.add(other);
                this.game.vfx.spawnLightning(prevX, 1.0, prevZ, other.x, 1.0, other.z, b.shotStyle==='storm'?'#C6A1FF':b.isDroneBolt?b.sheathMat.color:'#4DE8FF', 0.16);
                this.game.builds.hit(other,b,0.75,true);
                prevX = other.x;
                prevZ = other.z;
                jumps--;
              }
            }
          }

          b.pierceLeft -= 1;
          if (b.pierceLeft <= 0) {
            consumed = true;
            break;
          }
        }
      }

      if (consumed) {
        this.game.bullets.pool.releaseAt(i);
      }
    }
  }

  damageEnemy(enemy, dmg, slowFactor = 1, slowDuration = 0,armorPierce=0) {
    if (enemy.dead) return;
    if(enemy.isBoss && dmg>0) this.game.bosses.engage(enemy);
    if (enemy.vulnerableTimer > 0) dmg *= 1.2;
    if (slowFactor <= 0.6 && slowDuration > 0) this.game.builds.markCold(enemy,slowDuration);
    const armor = enemy.armor;
    const killed = enemy.takeDamage(dmg, slowFactor, slowDuration,armorPierce);
    if (armor > 0 && enemy.armor <= 0) this.game.hud.spawnFloater(enemy.x, enemy.spriteH + 0.6, enemy.z, '护甲击破!', '#6FADDF', 19, 0.9);
    this.game.vfx.burst(enemy.x, 0.9, enemy.z, slowDuration > 0 ? '#6EE7FF' : '#8BFF6B', killed ? 12 : 3, 5.5, enemy.isBoss ? 1.2 : 0.75);
    if (Math.random() < 0.32 || killed || enemy.isBoss) {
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
      this.game.ui.dom.goldCount.textContent = this.game.runGold.toString();
      this.game.hud.addCombo();
      Audio.playEnemyDie();

      const skillGain = enemy.isMiniBoss ? 18 : enemy.typeId === 'PanHuEnemy' || enemy.isBomber ? 6 : 4;
      if (this.game.skillEnergy < 100) {
        this.game.skillEnergy = Math.min(100, this.game.skillEnergy + skillGain);
        this.game.ui.syncSkillUi();
      }

      if (enemy.isBomber) {
        this.game.vfx.explode(enemy.x, 0.5, enemy.z, { type: 'fire', radius: 4.2, scale: 1.05 });
        Audio.playExplosion();
        this.game.world.shake(0.22, 0.24);
        const splashDmg = 95 * (this.game.currentChapter.hpScale || 1);
        for (const other of this.game.enemies) {
          if (other === enemy || other.dead) continue;
          if (Math.hypot(other.x - enemy.x, other.z - enemy.z) <= 4.2 + other.radius) {
            this.damageEnemy(other, splashDmg);
          }
        }
      }

      if (enemy.isBoss) {
        this.game.vfx.explode(enemy.x, 1.2, enemy.z, { type: 'boss', radius: 7.0, scale: 1.65 });
        this.game.world.shake(0.45, 0.5);
      } else if (enemy.isMiniBoss) {
        this.game.player.addUnits(5);
        this.game.ui.syncTopHud();
        this.game.vfx.explode(enemy.x, 0.9, enemy.z, { type: 'boss', radius: 5.0, scale: 1.2 });
        this.game.world.shake(0.32, 0.35);
        this.game.hud.spawnFloater(enemy.x, 2.3, enemy.z, '击败精英 +5人!', '#FFD23F', 22, 1.15);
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
    this.game.ui.syncSkillUi();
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
      if (e.dead) continue;
      if (Math.hypot(e.x - x, e.z - z) <= 5.5 + e.radius) {
        this.damageEnemy(e, dmg);
      }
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
