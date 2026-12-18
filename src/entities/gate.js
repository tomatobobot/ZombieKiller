import { CONFIG } from '../data/config.js';
import { THREE } from '../engine/three.js';
import { disposeBranch } from '../rendering/dispose.js';
import { gateFrame,gateScrew } from '../rendering/gate-frame.js';
import { PanelTexture } from '../rendering/panel-texture.js';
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
    this.hitsPerStep = Number.isFinite(cfg.hitsPerStep) && cfg.hitsPerStep > 0 ? cfg.hitsPerStep : 3;
    // A fired-up squad can otherwise turn a single screw into hundreds of recruits.
    this.maxBonus = cfg.maxBonus ?? (this.z < 60 ? 8 : 12);
    this.hitAccum = 0;
    this.consumed = false;
    this.passed = false;
    this.flashTimer = 0;

    this.panelImage=new PanelTexture(4);
    this.texture=this.panelImage.texture;
    this.visualDirty=true;

    this.group = new THREE.Group();
    this.group.position.set(this.x, this.y, this.z);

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

    this.group.add(...gateFrame(this.width,this.height),this.panel);

    if (this.hasScrew) {
      const {root,head}=gateScrew();
      this.screwRoot=root;
      this.screwHead=head;
      this.group.add(this.screwRoot);
    }

    this.scene.add(this.group);
  }

  consume() {
    this.consumed = true;
    this.group.visible = false;
    this.panelImage.release();
  }

  isPositive() {
    if (this.op === 'addUnit' || this.op === 'fireRate' || this.op === 'damage') return this.value >= 0;
    if (this.op === 'mulUnit' || this.op === 'weapon' || this.op === 'tank' || this.op === 'bulldozer' || this.op === 'shield' || this.op === 'drone') return true;
    return false;
  }

  get canHitScrew() {
    return this.hasScrew && !this.consumed && !this.passed && (this.op!=='addUnit' || this.value<this.maxBonus);
  }

  _describe() {
    const C = CONFIG.COLORS, v = this.value, s = this.canHitScrew;
    const map = {
      addUnit: v >= 0 ? { color: C.BLUE, badge: s ? '螺丝增益门' : '人数增援', label: `+${v}`, sub: '队员数量增加' }
        : { color: C.RED, badge: s ? '射击翻转!' : '人数削减', label: `${v}`, sub: s ? '打爆螺丝转正' : '小心避让' },
      subUnit: { color: C.RED, badge: s ? '射击翻转!' : '人数削减', label: `-${Math.abs(v)}`, sub: s ? '射击可变为+人数' : '小心避让' },
      mulUnit: { color: C.GREEN, badge: '倍增传送门', label: `×${v}`, sub: '小队人数翻倍' },
      divUnit: { color: C.RED, badge: '危险折半', label: `÷${v}`, sub: '小队人数减半' },
      weapon: { color: C.CYAN, badge: '武器切换', label: CONFIG.WEAPONS[this.weaponId]?.name || '新武器', sub: '全员换装强力武器' },
      fireRate: v >= 0 ? { color: C.BLUE, badge: s ? '射速螺丝门' : '射速强化', label: `+${v}%`, sub: '射击频率提升' }
        : { color: C.RED, badge: '射速衰减', label: `${v}%`, sub: s ? '射击翻转提升射速' : '注意避开' },
      damage: { color: C.GREEN, badge: '火力增幅', label: `+${v}%`, sub: '子弹伤害提升' },
      tank: { color: C.GREEN, badge: '重装支援', label: '装甲坦克', sub: '召唤主炮协同轰炸' },
      bulldozer: { color: C.GOLD, badge: '推进武装', label: '金块铲车', sub: '前方撞毁僵尸与障碍' },
      shield: { color: C.CYAN, badge: '护盾充能', label: `+${v}层`, sub: '抵挡致命伤害与撞击' },
      drone: { color: C.CYAN, badge: '空中支援', label: '战斗无人机', sub: '自动锁敌追踪射击' }
    };
    return map[this.op] || { color: C.BLUE, badge: '增益门', label: '+1', sub: '' };
  }

  refreshVisual() {
    const info = this._describe();
    const {canvas,ctx}=this.panelImage.prepare();
    const hasScrew=this.canHitScrew;
    if(this.screwRoot) this.screwRoot.visible=hasScrew;
    Textures.drawGateTexture(canvas,ctx,{
      ...info,
      negative: !this.isPositive(),
      hasScrew,
      screwRatio: hasScrew ? this.hitAccum / this.hitsPerStep : 0
    });
    this.texture.needsUpdate = true;
    this.visualDirty=false;
  }

  flushVisual() {
    if(!this.group.visible) {
      if(this.panelImage.release()) this.visualDirty=true;
      return;
    }
    if(this.visualDirty && !this.consumed) this.refreshVisual();
  }

  onBulletHit(dmg) {
    if (!this.canHitScrew) return { hit: false, flipped: false };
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
        this.value = Math.abs(this.value) - 1;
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
        this.value = Math.min(this.maxBonus,this.value+1);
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
    this.panelImage.release();
    disposeBranch(this.group);
  }
}

export { BuffGate };
