import { THREE } from '../engine/three.js';
import { disposeBranch } from '../rendering/dispose.js';
import * as Textures from '../rendering/textures.js';

class DoorEntity {
  constructor(scene, cfg) {
    this.scene = scene;
    this.kind = cfg.kind || 'WoodenDoor';
    this.x = cfg.x;
    this.y = cfg.y || 0;
    this.z = cfg.z;
    this.width = cfg.width || 2.55;
    this.height = cfg.height || 2.2;
    this.hp = cfg.hp || 80;
    this.maxHp = this.hp;
    this.rewardUnits = cfg.rewardUnits || 2;
    this.penaltyUnits = cfg.penaltyUnits || 3;
    this.dead = false;
    this.shakeTimer = 0;

    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 512;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    if (THREE && THREE.SRGBColorSpace) this.texture.colorSpace = THREE.SRGBColorSpace;

    this.group = new THREE.Group();
    this.group.position.set(this.x, this.y, this.z);

    this.mesh = new THREE.Mesh(
      new THREE.BoxGeometry(this.width, this.height, 0.26),
      new THREE.MeshStandardMaterial({
        color: this.kind === 'LaserDoor' ? '#8B1E3F' : '#6E4019',
        transparent: this.kind === 'LaserDoor',
        opacity: this.kind === 'LaserDoor' ? 0.52 : 1,
        roughness: this.kind === 'LaserDoor' ? 0.2 : 0.7
      })
    );
    this.mesh.position.y = this.height / 2;
    this.mesh.castShadow = true;

    this.frontPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(this.width - 0.08, this.height - 0.08),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true })
    );
    this.frontPanel.position.set(0, this.height / 2, -0.145);
    // 关键修复：面朝 -Z 相机！
    this.frontPanel.rotation.y = Math.PI;

    this.group.add(this.mesh, this.frontPanel);
    this.refreshVisual();
    this.scene.add(this.group);
  }

  kill() {
    this.hp = 0;
    this.dead = true;
    this.group.visible = false;
  }

  refreshVisual() {
    Textures.createDoorTexture(this.canvas, this.ctx, this.kind, this.hp, this.maxHp);
    this.texture.needsUpdate = true;
    this.visualDirty=false;
  }

  flushVisual() {if(this.visualDirty && !this.dead && this.group.visible) this.refreshVisual();}

  takeDamage(dmg) {
    if (this.dead) return false;
    this.hp -= dmg;
    this.shakeTimer = 0.08;
    if (this.hp <= 0) {
      this.kill();
      return true;
    }
    this.visualDirty=true;
    return false;
  }

  update(dt) {
    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      const ox = (Math.random() - 0.5) * 0.12;
      this.mesh.position.x = ox;
      this.frontPanel.position.x = ox;
    } else {
      this.mesh.position.x = 0;
      this.frontPanel.position.x = 0;
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.texture.dispose();
    disposeBranch(this.group);
  }
}

export { DoorEntity };
