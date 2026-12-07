import { CONFIG } from '../data/config.js';
import { THREE } from '../engine/three.js';
import { disposeBranch } from '../rendering/dispose.js';
import { getSharedGeos } from '../rendering/entity-resources.js';
import * as Textures from '../rendering/textures.js';

class BuffGate {
  constructor(scene, cfg) {
    this.scene = scene;
    this.id = cfg.id;
    this.x = cfg.x;
    this.baseX = cfg.x;
    this.y = cfg.y || 0;
    this.z = cfg.z;
    this.width = cfg.width || 2.6;
    this.height = cfg.height || 2.55;
    this.moveAmp = cfg.moveAmp || 0;
    this.moveSpeed = cfg.moveSpeed || 1.65;
    this.movePhase = cfg.movePhase !== undefined ? cfg.movePhase : Math.random() * Math.PI * 2;

    this.op = cfg.op || 'addUnit';
    this.value = cfg.value !== undefined ? cfg.value : 3;
    this.weaponId = cfg.weaponId || 'NengLiangNanNengLiangQiang';
    this.hasScrew = !!cfg.hasScrew;
    this.hitsPerStep = cfg.hitsPerStep || 3;
    this.hitAccum = 0;
    this.consumed = false;
    this.flashTimer = 0;

    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 512;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    if (THREE && THREE.SRGBColorSpace) this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    this.group = new THREE.Group();
    this.group.position.set(this.x, this.y, this.z);

    const geos = getSharedGeos();
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#DCE6F8', metalness: 0.65, roughness: 0.25 });
    const neonMat = new THREE.MeshBasicMaterial({ color: '#0BF8FE' });

    const pL = new THREE.Mesh(geos.pillarCyl, pillarMat);
    pL.position.set(-this.width / 2, this.height / 2, 0);
    pL.scale.y = this.height / 3.0;
    const pR = pL.clone();
    pR.position.x = this.width / 2;

    const capL = new THREE.Mesh(geos.pillarCap, neonMat);
    capL.position.set(-this.width / 2, this.height, 0);
    const capR = capL.clone();
    capR.position.x = this.width / 2;

    const topBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, Math.max(0.5, this.width - 0.1), 6, 12), pillarMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(0, this.height, 0);

    this.panelMat = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,forceSinglePass:true
    });
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(this.width - 0.16, this.height - 0.16), this.panelMat);
    this.panel.position.set(0, this.height / 2, 0);
    // 关键修复：面朝 -Z 相机，避免文字水平镜像！
    this.panel.rotation.y = Math.PI;

    this.group.add(pL, pR, capL, capR, topBar, this.panel);

    if (this.hasScrew) {
      this.screwRoot = new THREE.Group();
      this.screwRoot.position.set(0, 0.45, -0.35);
      const shaftMat = new THREE.MeshStandardMaterial({ color: '#C4D1E6', metalness: 0.78, roughness: 0.22 });
      this.screwShaft = new THREE.Mesh(geos.screwShaft, shaftMat);
      this.screwShaft.rotation.x = Math.PI / 2;
      this.screwRoot.add(this.screwShaft);

      for (let tz = -0.3; tz <= 0.3; tz += 0.15) {
        const thr = new THREE.Mesh(geos.screwThread, shaftMat);
        thr.position.z = tz;
        this.screwRoot.add(thr);
      }

      this.screwHead = new THREE.Mesh(
        geos.screwHead,
        new THREE.MeshStandardMaterial({ color: '#FFD23F', metalness: 0.58, roughness: 0.25 })
      );
      this.screwHead.rotation.x = Math.PI / 2;
      this.screwHead.position.z = -0.48;
      this.screwRoot.add(this.screwHead);
      this.group.add(this.screwRoot);
    }

    this.refreshVisual();
    this.scene.add(this.group);
  }

  consume() {
    this.consumed = true;
    this.group.visible = false;
  }

  isPositive() {
    if (this.op === 'addUnit' || this.op === 'fireRate' || this.op === 'damage') return this.value >= 0;
    if (this.op === 'mulUnit' || this.op === 'weapon' || this.op === 'tank' || this.op === 'bulldozer' || this.op === 'shield' || this.op === 'drone') return true;
    return false;
  }

  _describe() {
    const C = CONFIG.COLORS;
    switch (this.op) {
      case 'addUnit':
        return this.value >= 0
          ? { color: C.BLUE, badge: this.hasScrew ? '螺丝增益门' : '人数增援', label: `+${this.value}`, sub: '队员数量增加' }
          : { color: C.RED, badge: this.hasScrew ? '射击翻转!' : '人数削减', label: `${this.value}`, sub: this.hasScrew ? '打爆螺丝转正' : '小心避让' };
      case 'subUnit':
        return { color: C.RED, badge: this.hasScrew ? '射击翻转!' : '人数削减', label: `-${Math.abs(this.value)}`, sub: this.hasScrew ? '射击可变为+人数' : '小心避让' };
      case 'mulUnit':
        return { color: C.GREEN, badge: '倍增传送门', label: `×${this.value}`, sub: '小队人数翻倍' };
      case 'divUnit':
        return { color: C.RED, badge: '危险折半', label: `÷${this.value}`, sub: '小队人数减半' };
      case 'weapon': {
        const w = CONFIG.WEAPONS[this.weaponId];
        return { color: C.CYAN, badge: '武器切换', label: w ? w.name : '新武器', sub: '全员换装强力武器' };
      }
      case 'fireRate':
        return this.value >= 0
          ? { color: C.BLUE, badge: this.hasScrew ? '射速螺丝门' : '射速强化', label: `+${this.value}%`, sub: '射击频率提升' }
          : { color: C.RED, badge: '射速衰减', label: `${this.value}%`, sub: this.hasScrew ? '射击翻转提升射速' : '注意避开' };
      case 'damage':
        return { color: C.GREEN, badge: '火力增幅', label: `+${this.value}%`, sub: '子弹伤害提升' };
      case 'tank':
        return { color: C.GREEN, badge: '重装支援', label: '装甲坦克', sub: '召唤主炮协同轰炸' };
      case 'bulldozer':
        return { color: C.GOLD, badge: '推进武装', label: '金块铲车', sub: '前方撞毁僵尸与障碍' };
      case 'shield':
        return { color: C.CYAN, badge: '护盾充能', label: `+${this.value}层`, sub: '抵挡致命伤害与撞击' };
      case 'drone':
        return { color: C.CYAN, badge: '空中支援', label: '战斗无人机', sub: '自动锁敌追踪射击' };
      default:
        return { color: C.BLUE, badge: '增益门', label: '+1', sub: '' };
    }
  }

  refreshVisual() {
    const info = this._describe();
    Textures.drawGateTexture(this.canvas, this.ctx, {
      ...info,
      hasScrew: this.hasScrew,
      screwRatio: this.hasScrew ? this.hitAccum / this.hitsPerStep : 0
    });
    this.texture.needsUpdate = true;
    this.visualDirty=false;
  }

  flushVisual() {if(this.visualDirty && !this.consumed && this.group.visible) this.refreshVisual();}

  onBulletHit(dmg) {
    if (!this.hasScrew || this.consumed) return { hit: false, flipped: false };
    this.flashTimer = 0.08;
    const wasPositive = this.isPositive();
    this.hitAccum += Math.min(1.15, Math.max(0.42, dmg / 26));

    if (this.screwRoot) {
      this.screwHead.rotation.z += 0.9;
      this.screwRoot.position.z = -0.35 + Math.sin(this.hitAccum * 2) * 0.08;
    }

    let stepped = false;
    while (this.hitAccum >= this.hitsPerStep) {
      this.hitAccum -= this.hitsPerStep;
      stepped = true;
      if (this.op === 'subUnit') {
        this.value -= 1;
        if (this.value <= 0) {
          this.op = 'addUnit';
          this.value = 1;
        }
      } else if (this.op === 'divUnit') {
        this.op = 'addUnit';
        this.value = 2;
      } else if (this.op === 'fireRate') {
        this.value += 8;
      } else if (this.op === 'addUnit') {
        this.value += 1;
      }
    }

    const nowPositive = this.isPositive();
    const flipped = !wasPositive && nowPositive;
    if (stepped || this.hasScrew) {
      this.visualDirty=true;
    }
    return { hit: true, flipped, stepped };
  }

  update(dt, time, halfWidth) {
    if (this.moveAmp > 0 && !this.consumed) {
      const hw = Math.max(2.0, halfWidth || 4.8);
      const maxX = Math.max(0.4, hw - this.width * 0.5 - 0.15);
      this.x = THREE.MathUtils.clamp(this.baseX + Math.sin((time || 0) * this.moveSpeed + this.movePhase) * this.moveAmp, -maxX, maxX);
      this.group.position.x = this.x;
    }
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      const s = 1 + (this.flashTimer / 0.08) * 0.06;
      this.panel.scale.set(s, s, 1);
    } else {
      this.panel.scale.set(1, 1, 1);
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.texture.dispose();
    disposeBranch(this.group);
  }
}

export { BuffGate };
