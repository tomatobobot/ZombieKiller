import { CONFIG } from '../data/config.js';
import { THREE } from '../engine/three.js';
import { Audio } from '../platform/audio.js';
import { SUPPORT_ITEMS } from '../data/support-items.js';
import { grantSupport } from './support-rewards.js';
import {ENEMY_ENGAGEMENT} from '../data/enemy-tactics.js';

// Closest approach in relative player/enemy motion, without temporary vectors.
function contactDistanceSquared(ax,az,bx,bz) {
  const dx=bx-ax,dz=bz-az,length=dx*dx+dz*dz;
  const t=length?Math.max(0,Math.min(1,-(ax*dx+az*dz)/length)):0;
  const x=ax+dx*t,z=az+dz*t;
  return x*x+z*z;
}

class InteractionSystem {
  constructor(game) {
    this.game = game;
  }

  collectSupportItem(prop) {
    const spec = SUPPORT_ITEMS[prop.kind];
    if (!spec || prop.dead || !this.game.player || this.game.player.count <= 0) return false;
    prop.kill();
    grantSupport(this.game, spec.effects);
    Audio.playGatePositive();
    this.game.vfx.burst(prop.x, prop.y + 0.9, prop.z, spec.color, 16, 7, 1);
    this.game.hud.spawnFloater(prop.x, 2.2, prop.z, spec.reward, spec.color, 20, 1.1);
    this.game.ui.showToast('战术补给', spec.name, spec.reward);
    this.game.ui.syncTopHud();
    return true;
  }

  damagePlayer(amount, labelPrefix) {
    if (!this.game.player || this.game.player.count<=0) return false;
    if(this.game.dodge.avoidsDamage() && this.game.player.invulnTimer<=0) {
      this.game.dodge.evade();return 'dodge';
    }
    const before=this.game.player.count,res = this.game.player.takeDamage(amount);
    if (res === 'shield') {
      this.game.performance.blocks++;
      Audio.playGatePositive();
      this.game.vfx.shockwave(this.game.player.x, this.game.player.y + 0.3, this.game.player.z, '#0BF8FE', 2.8, 0.35);
      this.game.hud.spawnFloater(this.game.player.x, this.game.player.y + 2.4, this.game.player.z, '护盾格挡!', '#0BF8FE', 20, 0.85);
      this.game.ui.syncTopHud();
      return 'shield';
    }
    if (res) {
      this.game.performance.hurt(before-this.game.player.count);
      this.game.world.shake(0.24, 0.24);
      Audio.playGateNegative();
      const text = labelPrefix ? `${labelPrefix} -${amount}人` : `-${amount} 队员`;
      this.game.hud.spawnFloater(this.game.player.x, this.game.player.y + 2.3, this.game.player.z, text, '#FF4E4E', 21, 0.9);
      this.game.ui.syncTopHud();
    }
    return res;
  }

  breakProp(prop, { ignited = false } = {}) {
    if (prop.kind === 'oilBarrel') {
      const catalyzed = ignited && this.game.builds.has('fuelCatalyst');
      const radius = catalyzed ? 6.8 : 5.2;
      Audio.playExplosion();
      this.game.world.shake(0.34, 0.34);
      this.game.vfx.explode(prop.x, 0.5, prop.z, { type: 'fire', radius, scale: 1.25 });

      // 范围伤害 + 连环引爆邻近油桶
      for (const e of this.game.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - prop.x, e.z - prop.z) <= radius + e.radius) {
          this.game.combat.damageEnemy(e, catalyzed ? 195 : 145);
        }
      }
      for (const other of this.game.props) {
        if (other !== prop && !other.dead && other.kind === 'oilBarrel') {
          if (Math.hypot(other.x - prop.x, other.z - prop.z) <= 5.0) {
            other.kill();
            this.breakProp(other, { ignited });
          }
        }
      }
    } else if (prop.kind === 'cryoBarrel') {
      Audio.playExplosion();
      this.game.world.shake(0.26, 0.28);
      this.game.vfx.explode(prop.x, 0.5, prop.z, { type: 'cryo', radius: 6.5, scale: 1.3 });
      for (const e of this.game.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - prop.x, e.z - prop.z) <= 6.5 + e.radius) {
          this.game.combat.damageEnemy(e, 85, 0.3, 4.5);
        }
      }
      for (const other of this.game.props) {
        if (other !== prop && !other.dead && other.kind === 'cryoBarrel') {
          if (Math.hypot(other.x - prop.x, other.z - prop.z) <= 5.0) {
            other.kill();
            this.breakProp(other);
          }
        }
      }
    } else if (prop.kind === 'airstrikeBeacon') {
      this.game.vfx.burst(prop.x, 1.0, prop.z, '#FF7B00', 16, 8, 1.0);
      this.game.combat.queueAirstrike();
    } else if (prop.kind === 'overdriveBox') {
      this.game.vfx.burst(prop.x, 1.2, prop.z, '#FFD23F', 20, 9, 1.1);
      this.game.player.addUnits(5);
      this.game.player.triggerOverdrive(5.5);
      Audio.playWeaponUp();
      this.game.ui.showToast('火力超载', '全员射速暴涨 +75%！', '额外增援 +5 名队员');
      this.game.hud.spawnFloater(prop.x, 2.2, prop.z, '狂暴空投 +5人!', '#FFD23F', 22, 1.1);
      this.game.ui.syncTopHud();
    } else if (prop.kind === 'empBomb') {
      Audio.playEmp();
      this.game.world.shake(0.36, 0.35);
      this.game.vfx.explode(prop.x, 0.6, prop.z, { type: 'emp', radius: 13.5, scale: 1.45 });
      const empDmg = 180 * (this.game.player ? this.game.player.damageMult : 1);
      for (const e of this.game.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - prop.x, e.z - prop.z) <= 14 + e.radius) {
          this.game.vfx.spawnLightning(prop.x, 1.0, prop.z, e.x, 1.1, e.z, '#B85CFF', 0.22);
          this.game.combat.damageEnemy(e, empDmg, 0.18, 4.0);
        }
      }
      for (const other of this.game.props) {
        if (!other.dead && other.kind === 'sawBlade' && Math.hypot(other.x - prop.x, other.z - prop.z) <= 16) {
          other.kill();
          this.game.vfx.burst(other.x, 0.8, other.z, '#0BF8FE', 14, 7, 0.9);
        }
      }
    } else if (prop.kind === 'goldChest') {
      const diff = this.game.activeDiff || this.game._getDiff();
      const goldGain = Math.round((150 + (this.game.currentChapter.id || 1) * 5) * (diff.goldMult || 1));
      this.game.runGold += goldGain;
      this.game.player.addUnits(3);
      this.game.player.damageMult += 0.15;
      Audio.playWeaponUp();
      this.game.vfx.burst(prop.x, 1.0, prop.z, '#FFD23F', 22, 9, 1.15);
      this.game.ui.showToast('黄金宝箱', `+${goldGain} 金币 / +3 队员`, '全员武器伤害永久 +15%');
      this.game.hud.spawnFloater(prop.x, 2.2, prop.z, `宝箱 +${goldGain}🪙!`, '#FFD23F', 22, 1.15);
      this.game.ui.syncTopHud();
    } else if (prop.kind === 'sawBlade') {
      Audio.playExplosion();
      this.game.runGold += 25;
      this.game.ui.dom.goldCount.textContent = this.game.runGold.toString();
      this.game.vfx.burst(prop.x, 0.8, prop.z, '#FF9E1B', 16, 7, 0.95);
      this.game.hud.spawnFloater(prop.x, 1.6, prop.z, '摧毁锯齿 +25🪙', '#FFD23F', 17, 0.85);
    } else if (prop.kind === 'iceWall') {
      Audio.playExplosion();
      this.game.vfx.burst(prop.x, 1.0, prop.z, '#9BF1FF', 18, 8, 1.0);
      this.game.vfx.spawnFlyingOrb(prop.x, prop.y + 0.9, prop.z, '#6EE7FF', () => this.game.player ? { x: this.game.player.x, y: this.game.player.y + 0.9, z: this.game.player.z } : null);
      this.grantReward(prop);
    } else if (prop.kind === 'weaponCrate' || prop.kind === 'rewardBubble') {
      this.game.vfx.burst(prop.x, 1.2, prop.z, '#0BF8FE', 14, 7, 0.9);
      this.game.vfx.spawnFlyingOrb(prop.x, prop.y + 1.0, prop.z, '#0BF8FE', () => this.game.player ? { x: this.game.player.x, y: this.game.player.y + 0.9, z: this.game.player.z } : null);
      this.grantReward(prop);
    } else if (prop.kind === 'spike') {
      Audio.playEnemyDie();
      this.game.runGold += 10;
      this.game.ui.dom.goldCount.textContent = this.game.runGold.toString();
      this.game.hud.spawnFloater(prop.x, 1.4, prop.z, '清除路障 +10🪙', '#FFD23F', 15, 0.8);
    }
  }

  grantReward(prop) {
    if (prop.rewardType === 'weapon') {
      const wcfg = CONFIG.WEAPONS[prop.weaponId];
      this.game.player.setWeapon(prop.weaponId);
      Audio.playWeaponUp();
      this.game.ui.syncTopHud();
      this.game.ui.showToast('武器解锁', `获得 ${wcfg.name}`, wcfg.desc);
      this.game.hud.spawnFloater(prop.x, 2.2, prop.z, `获得 ${wcfg.name}!`, '#0BF8FE', 21, 1.1);
    } else if (prop.rewardType === 'tank') {
      this.game.player.enableTank();
      Audio.playTankSpawn();
      this.game.ui.showToast('重装支援', '装甲坦克出击！', '主炮自动轰炸大范围尸潮');
      this.game.hud.spawnFloater(prop.x, 2.3, prop.z, '装甲坦克出击!', '#6CFD0F', 22, 1.2);
    } else if (prop.rewardType === 'drone') {
      this.game.player.enableDrone();
      Audio.playWeaponUp();
      this.game.ui.syncTopHud();
      this.game.ui.showToast('空中支援', '战斗无人机部署！', '自动追踪锁定前方丧尸射击');
      this.game.hud.spawnFloater(prop.x, 2.3, prop.z, '无人机升空!', '#0BF8FE', 22, 1.15);
    } else if (prop.rewardType === 'fireRate') {
      this.game.player.fireRateMult = Math.min(2.6, this.game.player.fireRateMult + prop.rewardValue / 100);
      Audio.playGatePositive();
      this.game.hud.spawnFloater(prop.x, 2.1, prop.z, `射速 +${prop.rewardValue}%`, '#2D91FF', 19, 1.0);
    } else {
      this.game.player.addUnits(prop.rewardValue);
      Audio.playGatePositive();
      this.game.hud.spawnFloater(prop.x, 2.1, prop.z, `+${prop.rewardValue} 队员`, '#6CFD0F', 20, 1.0);
    }
  }

  applyGate(g) {
    if(g.consumed || !this.game.player || this.game.player.count<=0) return;
    g.consume();

    if (g.op === 'addUnit') {
      if (g.value >= 0) {
        this.game.player.addUnits(g.value);
        Audio.playGatePositive();
        this.game.vfx.burst(g.x, g.y + 1.2, g.z, '#2D91FF', 16, 7, 1.0);
        this.game.hud.spawnFloater(this.game.player.x, this.game.player.y + 2.4, this.game.player.z, `+${g.value} 队员`, '#2D91FF', 22, 1.0);
      } else {
        this.game.player.addUnits(g.value);
        Audio.playGateNegative();
        this.game.vfx.burst(g.x, g.y + 1.2, g.z, '#FF4E4E', 14, 7, 1.0);
        this.game.hud.spawnFloater(this.game.player.x, this.game.player.y + 2.4, this.game.player.z, `${g.value} 队员`, '#FF4E4E', 22, 1.0);
      }
    } else if (g.op === 'subUnit') {
      const loss = Math.abs(g.value);
      this.game.player.addUnits(-loss);
      Audio.playGateNegative();
      this.game.vfx.burst(g.x, g.y + 1.2, g.z, '#FF4E4E', 14, 7, 1.0);
      this.game.hud.spawnFloater(this.game.player.x, this.game.player.y + 2.4, this.game.player.z, `-${loss} 队员`, '#FF4E4E', 22, 1.0);
    } else if (g.op === 'mulUnit') {
      this.game.player.multiplyUnits(g.value);
      Audio.playGatePositive();
      this.game.vfx.burst(g.x, g.y + 1.2, g.z, '#6CFD0F', 20, 8, 1.1);
      this.game.hud.spawnFloater(this.game.player.x, this.game.player.y + 2.5, this.game.player.z, `×${g.value} 人数翻倍!`, '#6CFD0F', 24, 1.15);
    } else if (g.op === 'divUnit') {
      this.game.player.divideUnits(g.value);
      Audio.playGateNegative();
      this.game.vfx.burst(g.x, g.y + 1.2, g.z, '#FF4E4E', 16, 7, 1.0);
      this.game.hud.spawnFloater(this.game.player.x, this.game.player.y + 2.5, this.game.player.z, `÷${g.value} 人数折半!`, '#FF4E4E', 23, 1.1);
    } else if (g.op === 'weapon') {
      const wcfg = CONFIG.WEAPONS[g.weaponId];
      this.game.player.setWeapon(g.weaponId);
      Audio.playWeaponUp();
      this.game.vfx.burst(g.x, g.y + 1.2, g.z, wcfg.color, 18, 8, 1.0);
      this.game.ui.showToast('武器升级', `换装 ${wcfg.name}`, wcfg.desc);
      this.game.hud.spawnFloater(this.game.player.x, this.game.player.y + 2.5, this.game.player.z, `换装 ${wcfg.name}`, wcfg.color, 22, 1.1);
    } else if (g.op === 'fireRate') {
      this.game.player.fireRateMult = Math.max(0.5, Math.min(2.6, this.game.player.fireRateMult + g.value / 100));
      if (g.value >= 0) {
        Audio.playGatePositive();
        this.game.player.triggerLevelUpRing('#2D91FF');
      } else {
        Audio.playGateNegative();
      }
      this.game.hud.spawnFloater(this.game.player.x, this.game.player.y + 2.4, this.game.player.z, `射速 ${g.value >= 0 ? '+' : ''}${g.value}%`, g.value >= 0 ? '#2D91FF' : '#FF4E4E', 21, 1.0);
    } else if (g.op === 'damage') {
      this.game.player.damageMult += g.value / 100;
      Audio.playGatePositive();
      this.game.player.triggerLevelUpRing('#6CFD0F');
      this.game.hud.spawnFloater(this.game.player.x, this.game.player.y + 2.4, this.game.player.z, `伤害 +${g.value}%`, '#6CFD0F', 22, 1.0);
    } else if (g.op === 'tank') {
      this.game.player.enableTank();
      Audio.playTankSpawn();
      this.game.ui.showToast('重装支援', '装甲坦克出击！', '主炮自动发射高爆炮弹');
      this.game.hud.spawnFloater(this.game.player.x, this.game.player.y + 2.5, this.game.player.z, '装甲坦克出击!', '#6CFD0F', 23, 1.15);
    } else if (g.op === 'drone') {
      this.game.player.enableDrone();
      Audio.playWeaponUp();
      this.game.ui.showToast('空中支援', '战斗无人机部署！', '自动锁定目标高射速支援');
      this.game.hud.spawnFloater(this.game.player.x, this.game.player.y + 2.5, this.game.player.z, '无人机升空!', '#0BF8FE', 23, 1.15);
    } else if (g.op === 'bulldozer') {
      this.game.player.enableBulldozer();
      Audio.playTankSpawn();
      this.game.ui.showToast('推进武装', '金块铲车装备！', '前方冲撞直接碾碎僵尸与木门');
      this.game.hud.spawnFloater(this.game.player.x, this.game.player.y + 2.5, this.game.player.z, '金块铲车出击!', '#FFD23F', 23, 1.15);
    } else if (g.op === 'shield') {
      this.game.player.addShield(g.value || 3);
      Audio.playGatePositive();
      this.game.vfx.burst(g.x, g.y + 1.2, g.z, '#0BF8FE', 18, 8, 1.0);
      this.game.ui.showToast('能量护盾', `获得 ${g.value || 3} 层护盾`, '可自动抵挡致命伤害与撞击');
      this.game.hud.spawnFloater(this.game.player.x, this.game.player.y + 2.5, this.game.player.z, `护盾 +${g.value || 3}层!`, '#0BF8FE', 22, 1.1);
    }
    this.game.ui.syncTopHud();
  }

  update(dt, halfW, previousX=this.game.player?.x, previousZ=this.game.player?.z) {
    if(this.game.fsm.currentStateId!=='PLAYING' || !this.game.player || this.game.player.count<=0) return;
    const px = this.game.player.x;
    const py = this.game.player.y;
    const pz = this.game.player.z;
    const pRadius = this.game.player.getRadius();

    // 1. Buff 门触发
    for (const g of this.game.gates) {
      if (g.consumed) continue;
      g.group.visible=Math.abs(g.z-pz)<90;
      if(!g.group.visible) continue;
      g.update(dt, this.game.runTime, halfW);
      if (Math.abs(py - g.y) <= 1.8 && Math.abs(pz - g.z) <= 0.75 && Math.abs(px - g.x) <= g.width * 0.5 + pRadius * 0.4) {
        this.applyGate(g);
        if(this.game.player.count<=0) return;
      }
    }

    // 2. 破坏门碰撞
    for (const d of this.game.doors) {
      if (d.dead) continue;
      d.group.visible=Math.abs(d.z-pz)<90;
      if(!d.group.visible) continue;
      d.update(dt);
      if (py < 1.8 && Math.abs(pz - d.z) <= 0.65 && Math.abs(px - d.x) <= d.width * 0.5 + pRadius * 0.45) {
        if (this.game.player.hasBulldozer) {
          d.kill();
          this.game.runGold += 30;
          this.game.vfx.burst(d.x, 1.0, d.z, '#FFD23F', 18, 8, 1.0);
          this.game.hud.spawnFloater(d.x, 2.0, d.z, '铲车撞碎 +30🪙', '#FFD23F', 20, 1.0);
          Audio.playExplosion();
        } else {
          d.kill();
          this.damagePlayer(d.penaltyUnits, '撞门');
        }
        this.game.ui.syncTopHud();
        if(this.game.player.count<=0) return;
      }
    }

    // 3. 道具更新与全类型拾取/碰撞/磁铁吸附处理
    const magnetActive = this.game.player.magnetTimer > 0;
    for (const p of this.game.props) {
      if(this.game.player.count<=0) return;
      if (p.dead) {
        p.group.visible = false;
        continue;
      }
      p.group.visible=Math.abs(p.z-pz)<90;
      if(!p.group.visible) continue;
      p.update(dt, this.game.runTime, halfW);
      if (Math.abs(py - p.y) > 1.8) continue;

      if (magnetActive && (p.supportSpec || p.kind === 'roadBullet' || p.kind === 'shieldPickup' || p.kind === 'medKit' || p.kind === 'magnetCore' || p.kind === 'rewardBubble')) {
        const distMag = Math.hypot(px - p.x, pz - p.z);
        if (distMag < 14 && distMag > 0.1) {
          p.x += ((px - p.x) / distMag) * 18 * dt;
          p.z += ((pz - p.z) / distMag) * 18 * dt;
          p.group.position.x = p.x;
          p.group.position.z = p.z;
        }
      }

      if (Math.hypot(px - p.x, pz - p.z) <= p.radius + pRadius * 0.72) {
        if (p.supportSpec) {
          this.collectSupportItem(p);
        } else if (p.kind === 'jumpRamp') {
          if (!p.triggered) {
            p.triggered = true;
            if (this.game.subFsm.currentStateId !== 'FLYING') {
              this.game.subFsm.changeState('FLYING');
            }
          }
        } else if (p.kind === 'speedPad') {
          if (!p.triggered) {
            p.triggered = true;
            this.game.player.triggerBoost(2.2);
            Audio.playBoost();
            this.game.vfx.shockwave(px, 0.1, pz, '#0BF8FE', 3.4, 0.35);
            this.game.hud.spawnFloater(px, py + 2.1, pz, '氮气加速 +35%射速!', '#0BF8FE', 20, 0.95);
          }
        } else if (p.kind === 'roadBullet') {
          p.kill();
          this.game.vfx.burst(p.x, p.y + 0.5, p.z, '#FFD23F', 12, 6, 0.8);
          this.game.player.fireRateMult = Math.min(2.6, this.game.player.fireRateMult + p.rewardValue / 100);
          this.game.runGold += 15;
          Audio.playGatePositive();
          this.game.hud.spawnFloater(px, py + 2.0, pz, `弹药补给 射速+${p.rewardValue}%`, '#FFD23F', 18, 0.9);
          this.game.ui.syncTopHud();
        } else if (p.kind === 'shieldPickup') {
          p.kill();
          const val = p.rewardValue || 3;
          this.game.player.addShield(val);
          this.game.vfx.burst(p.x, p.y + 0.9, p.z, '#0BF8FE', 16, 7, 1.0);
          Audio.playGatePositive();
          this.game.hud.spawnFloater(px, py + 2.2, pz, `护盾 +${val}层!`, '#0BF8FE', 21, 1.0);
          this.game.ui.syncTopHud();
        } else if (p.kind === 'medKit') {
          p.kill();
          this.game.player.addUnits(5);
          this.game.player.addShield(1);
          this.game.vfx.burst(p.x, p.y + 0.9, p.z, '#22FF88', 18, 7.5, 1.0);
          Audio.playGatePositive();
          this.game.hud.spawnFloater(px, py + 2.2, pz, '医疗箱 +5人 +1盾!', '#22FF88', 21, 1.05);
          this.game.ui.syncTopHud();
        } else if (p.kind === 'magnetCore') {
          p.kill();
          this.game.player.triggerMagnet(10.0);
          this.game.vfx.burst(p.x, p.y + 0.9, p.z, '#E056FD', 18, 7.5, 1.0);
          Audio.playWeaponUp();
          this.game.ui.showToast('战地磁铁', '吸附开启 (10秒)', '自动吸附周围补给且击杀金币翻倍');
          this.game.hud.spawnFloater(px, py + 2.2, pz, '磁铁吸附+双倍金币!', '#E056FD', 21, 1.05);
          this.game.ui.syncTopHud();
        } else if (p.kind === 'airstrikeBeacon' || p.kind === 'empBomb') {
          p.kill();
          this.breakProp(p);
        } else if (p.kind === 'weaponCrate' || p.kind === 'overdriveBox' || p.kind === 'goldChest') {
          // 武器箱/狂暴空投/宝箱必须靠射击打爆解锁，直接撞击只会损毁并扣员！
          p.kill();
          this.game.vfx.burst(p.x, p.y + 0.8, p.z, '#FF4E4E', 14, 7, 0.9);
          if (this.game.player.hasBulldozer) {
            this.game.runGold += 10;
          } else {
            this.damagePlayer(1, '撞毁补给');
          }
          this.game.ui.syncTopHud();
        } else if (p.kind === 'rewardBubble') {
          p.kill();
          this.game.vfx.burst(p.x, p.y + 1.0, p.z, '#0BF8FE', 14, 7, 0.9);
          this.grantReward(p);
          this.game.ui.syncTopHud();
        } else if (p.kind === 'oilBarrel' || p.kind === 'cryoBarrel') {
          p.kill();
          this.breakProp(p);
          if (!this.game.player.hasBulldozer) {
            this.damagePlayer(2);
          }
          this.game.ui.syncTopHud();
        } else if (p.kind === 'sawBlade') {
          p.kill();
          if (this.game.player.hasBulldozer) {
            this.game.runGold += 25;
            this.game.vfx.burst(p.x, 0.8, p.z, '#FFD23F', 16, 7, 1.0);
            Audio.playExplosion();
          } else {
            this.damagePlayer(3, '锯齿切割');
          }
          this.game.ui.syncTopHud();
        } else if (p.kind === 'iceWall' || p.kind === 'spike') {
          p.kill();
          if (this.game.player.hasBulldozer) {
            this.game.runGold += 15;
            this.game.vfx.burst(p.x, 0.8, p.z, '#FFD23F', 12, 6, 0.9);
          } else {
            const dmg = p.kind === 'spike' ? 3 : 2;
            this.damagePlayer(dmg, '受阻');
          }
          this.game.ui.syncTopHud();
        }
      }
    }

    // 4. 僵尸推进与近战碰撞
    for (const e of this.game.enemies) {
      this.game.performance.observe(e);
      if (e.dead) {
        e.group.visible = false;
        continue;
      }
      e.group.visible=e.z>=pz-12 && e.z<=pz+ENEMY_ENGAGEMENT.visibleAhead;
      if(!e.group.visible) continue;
      e.contactCooldown=Math.max(0,e.contactCooldown-dt);
      const oldX=e.x,oldZ=e.z;
      e.update(dt, this.game.runTime, px, pz, halfW, this.game.vfx,this.game.player.forwardSpeed);
      const radius=e.radius+pRadius*.78;
      if(py>=1.5 || contactDistanceSquared(previousX-oldX,previousZ-oldZ,px-e.x,pz-e.z)>radius*radius) continue;
      if(!e.isBoss && this.game.player.hasBulldozer) {
        this.game.combat.damageEnemy(e,e.hp+e.armor+10);continue;
      }
      // Entry grace and committed dashes retain their own attack rules. A
      // stationary/winding-up ordinary monster still has a damaging body.
      if(e.entryTimer>0 || e.casting && e.attackState==='dash' || e.isBoss && e.movementLocked || e.contactCooldown>0) continue;
      const damage=e.isMiniBoss?Math.max(4,e.spec.contactDamage || 1):e.spec.contactDamage || 1;
      const result=this.damagePlayer(damage,'撞击');
      if(!result) continue;
      e.contactCooldown=.9;
      if(result!=='dodge' && !e.movementLocked) {
        const dx=e.x-px,dz=e.z-pz,distance=Math.hypot(dx,dz);
        const push=Math.max(.6,radius-distance+.2);
        if(distance>.001) {e.x+=dx/distance*push;e.z+=dz/distance*push;}
        else e.z=pz+radius+.2;
        e.x=THREE.MathUtils.clamp(e.x,-halfW+e.radius,halfW-e.radius);
        e.group.position.set(e.x,0,e.z);
      }
      if(this.game.player.count<=0) break;
    }
  }
}

export { InteractionSystem };
