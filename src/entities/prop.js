import { CONFIG } from '../data/config.js';
import { THREE } from '../engine/three.js';
import { disposeBranch } from '../rendering/dispose.js';
import { createContactShadow } from '../rendering/entity-resources.js';
import * as Textures from '../rendering/textures.js';
import { SUPPORT_ITEMS } from '../data/support-items.js';
import { createPropArt } from '../rendering/prop-art.js';

const SHOOTABLE = new Set(['oilBarrel','cryoBarrel','iceWall','weaponCrate','overdriveBox','airstrikeBeacon','empBomb','goldChest','sawBlade','rewardBubble','spike']);
const HP_BAR_KINDS = new Set(['iceWall','weaponCrate','spike','overdriveBox','goldChest','sawBlade']);
const FLOAT_KINDS = new Set(['rewardBubble','shieldPickup','empBomb','magnetCore']);

const BADGES = {
  overdriveBox: ['狂暴空投', '#6CFD0F', 1.36],
  airstrikeBeacon: ['空袭轰炸', '#FF7B00', 1.65],
  empBomb: ['电磁震荡', '#B85CFF', 1.65],
  medKit: ['医疗增援', '#22FF88', 1.5],
  magnetCore: ['战地磁铁', '#E056FD', 1.65],
  goldChest: ['黄金宝箱', '#FFD23F', 1.28]
};

function makeBadge(label, accent, w, h, y, z = 0) {
  const badge = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: Textures.createCrateLabelTexture(label, accent), transparent: true })
  );
  badge.position.set(0, y, z);
  badge.rotation.y = Math.PI;
  return badge;
}

class BreakableProp {
  constructor(scene, cfg, surfaces) {
    this.scene = scene;
    this.kind = cfg.kind;
    this.x = this.baseX = cfg.x;
    this.y = cfg.y || 0;
    this.z = cfg.z;
    this.moveAmp = cfg.moveAmp || 0;
    this.moveSpeed = cfg.moveSpeed || 2.1;
    this.movePhase = cfg.movePhase !== undefined ? cfg.movePhase : Math.random() * Math.PI * 2;
    this.radius = cfg.radius || (cfg.kind === 'speedPad' ? 1.15 : cfg.kind === 'sawBlade' ? 0.92 : 0.78);
    this.hp = this.maxHp = cfg.hp || 50;
    this.rewardType = cfg.rewardType || 'units';
    this.rewardValue = cfg.rewardValue !== undefined ? cfg.rewardValue : 3;
    this.weaponId = cfg.weaponId || 'NengLiangNanNengLiangQiang';
    this.dead = false;
    this.triggered = false;
    this.flashTimer = 0;
    this.phase = Math.random() * Math.PI * 2;

    this.group = new THREE.Group();
    this.group.position.set(this.x, this.y, this.z);
    this.supportSpec = SUPPORT_ITEMS[this.kind];
    this.art = createPropArt(surfaces, this.kind);
    this.halfWidth = this.art.geometry.parameters.width / 2;
    this.mainMat = this.art.material;
    this.group.add(this.art);
    if (this.kind !== 'speedPad') {
      this.shadow = createContactShadow(Math.max(.44, this.halfWidth * 1.08));
      this.group.add(this.shadow);
    }

    if (this.kind === 'sawBlade') {
      this.railMesh = createPropArt(surfaces, 'sawRail');
      this.railMesh.scale.x = Math.max(2.6, (this.moveAmp || 2.2) * 2 + 1);
      this.group.add(this.railMesh);
    } else if (this.supportSpec) {
      this.group.add(makeBadge(this.supportSpec.name, this.supportSpec.color, 2.3, .44, 1.85));
    } else if (this.kind === 'weaponCrate') {
      const wcfg = CONFIG.WEAPONS[this.weaponId];
      const label = this.rewardType === 'weapon' && wcfg ? wcfg.name : this.rewardType === 'tank' ? '装甲坦克' : this.rewardType === 'drone' ? '战斗无人机' : '+火力强化';
      this.group.add(makeBadge(label, wcfg?.color || '#0BF8FE', 1.42, .42, 1.36, -.05));
    } else if (this.kind === 'shieldPickup') {
      this.group.add(makeBadge(`护盾 +${this.rewardValue || 3}`, '#0BF8FE', 1.38, .4, 1.98));
    } else if (BADGES[this.kind]) {
      const [text, color, height] = BADGES[this.kind];
      this.group.add(makeBadge(text, color, 1.42, .42, height, -.05));
    }

    if (this.hp > 0 && HP_BAR_KINDS.has(this.kind)) {
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.14), new THREE.MeshBasicMaterial({ color: '#111827', side: THREE.DoubleSide, forceSinglePass: true }));
      bg.position.set(0, 1.78, 0); bg.rotation.y = Math.PI;
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.09), new THREE.MeshBasicMaterial({ color: '#6CFD0F', side: THREE.DoubleSide, forceSinglePass: true }));
      fill.position.set(0, 1.78, -0.01); fill.rotation.y = Math.PI;
      this.hpFill = fill; this.group.add(bg, fill);
    }
    this.scene.add(this.group);
  }

  kill() { this.hp = 0; this.dead = true; this.group.visible = false; }
  isShootable() { return SHOOTABLE.has(this.kind); }

  takeDamage(dmg) {
    if (this.dead || !this.isShootable()) return false;
    this.hp -= dmg; this.flashTimer = 0.07;
    if (this.hpFill) {
      const r = Math.max(0.01, this.hp / Math.max(1, this.maxHp));
      this.hpFill.scale.x = r; this.hpFill.position.x = (1 - r) * 0.52;
    }
    if (this.hp <= 0) { this.kill(); return true; }
    return false;
  }

  update(dt, time, halfWidth) {
    if (this.supportSpec || FLOAT_KINDS.has(this.kind)) {
      this.group.position.y = this.y + Math.sin(time * 3.5 + this.phase) * 0.18;
    } else if (this.kind === 'medKit') {
      this.group.position.y = this.y + Math.sin(time * 3.2 + this.phase) * 0.14;
    } else if (this.kind === 'airstrikeBeacon') {
      this.mainMat.opacity = .9 + Math.sin(time * 6 + this.phase) * .1;
    } else if (this.kind === 'roadBullet') {
      this.group.position.y = this.y + Math.sin(time * 4 + this.phase) * 0.1;
    } else if (this.kind === 'sawBlade') {
      const hw = Math.max(2.0, (halfWidth || 4.8) - 0.85), amp = this.moveAmp > 0 ? this.moveAmp : 2.2;
      this.x = THREE.MathUtils.clamp(this.baseX + Math.sin(time * this.moveSpeed + this.movePhase) * amp, -hw, hw);
      this.group.position.x = this.x;
      if (this.railMesh) this.railMesh.position.x = this.baseX - this.x;
      this.art.rotation.y += dt * 15;
    } else if (this.kind === 'speedPad') {
      this.mainMat.opacity = 0.88 + Math.sin(time * 8 + this.phase) * 0.12;
    }
    // Keep the contact patch on the deck while the pickup bobs above it.
    if (this.shadow) this.shadow.position.y = .02 - this.group.position.y;
    if (this.flashTimer > 0) { this.flashTimer -= dt; this.group.scale.setScalar(1.07); }
    else this.group.scale.setScalar(1);
  }

  dispose() { this.scene.remove(this.group); disposeBranch(this.group); }
}

export { BreakableProp };
