import {THREE} from '../engine/three.js';

const GLACIER_SHOULDER_CHAPTER = 11;
const SHOULDER_EXPOSURE = 2.25;
const BROKEN_CHARGE_WIDTH = .62;
const SHOULDER_OFFSET = .95;
const HIT_HALF_WIDTH = .65;
const ICE_COLOR = '#B8F7FF';

class BossShoulder {
  constructor(game, boss, root) {
    this.game = game;
    this.boss = boss;
    this.maxIntegrity = Math.round(540 * Math.pow(game.activeDiff?.bossHpMult || 1, .35));
    this.integrity = this.maxIntegrity;
    this.remaining = 0;
    this.flashCooldown = 0;
    this.breakNotice = 0;

    // Light up the shoulder already present in the authored sprite.
    this.marker = game.skillFxArt.mesh(9, true);
    this.marker.name = '冰川首领肩甲弱点';
    this.marker.material.color.set(ICE_COLOR);
    this.marker.visible = false;
    root.add(this.marker);
  }

  get exposed() {return this.remaining > 0 && this.integrity > 0;}
  get exposure() {return this.remaining / SHOULDER_EXPOSURE;}
  get broken() {return this.integrity === 0;}
  get x() {return this.boss.x + SHOULDER_OFFSET;}

  expose() {
    if (this.broken) return;
    this.remaining = SHOULDER_EXPOSURE;
    this.update(0);
    this.boss.phaseLabel = '肩甲暴露 · 射击亮点';
  }

  update(dt) {
    this.remaining = Math.max(0, this.remaining - dt);
    this.flashCooldown = Math.max(0, this.flashCooldown - dt);
    this.breakNotice = Math.max(0, this.breakNotice - dt);
    this.marker.visible = this.exposed;
    if (!this.exposed) return;
    this.marker.position.set(this.x, this.boss.spriteH * .7, this.boss.z - .14);
    this.marker.quaternion.copy(this.game.camera.quaternion);
    const pulse = .5 + .5 * Math.sin(this.remaining * 9);
    this.marker.scale.setScalar(.7 + .16 * pulse);
    this.marker.material.opacity = .52 + .3 * pulse;
  }

  hit(bullet) {
    if (!this.exposed || bullet.isDroneBolt || bullet.isTankShell || bullet.dmg <= 0) return;
    if (Math.abs(bullet.x - this.x) > HIT_HALF_WIDTH) return;
    // Only direct shots through the normal projectile trace can damage this part.
    this.integrity = Math.max(0, this.integrity - bullet.dmg * (1 + (bullet.armorPierce || 0)));
    const p = this.marker.position;
    if (this.broken) {
      this.remaining = 0;
      this.breakNotice = 1;
      this.marker.visible = false;
      this.game.vfx.burst(p.x, p.y, p.z, ICE_COLOR, 18, 6, .7);
      this.game.world.shake(.18, .12);
      this.boss.phaseLabel = '肩甲已碎 · 冲锋范围缩小';
    } else if (this.flashCooldown === 0) {
      this.flashCooldown = .08;
      this.game.vfx.burst(p.x, p.y, p.z, ICE_COLOR, 3, 3, .28);
    }
  }

  narrowCharge(zone, targetX) {
    if (!this.broken) return zone;
    const width = zone.width * BROKEN_CHARGE_WIDTH;
    const travel = (zone.width - width) / 2;
    return {...zone, width, x:THREE.MathUtils.clamp(targetX, zone.x - travel, zone.x + travel)};
  }
}

export {BossShoulder, GLACIER_SHOULDER_CHAPTER, BROKEN_CHARGE_WIDTH};
