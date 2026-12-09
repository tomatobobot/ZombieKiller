import { roles, survivorArt } from '../data/survivors.js';
import { THREE } from '../engine/three.js';
import { disposeBranch } from '../rendering/dispose.js';
import { createCharacterSheetTexture,createContactShadow } from '../rendering/entity-resources.js';
import * as Textures from '../rendering/textures.js';

const _escapeTarget = new THREE.Vector3();

class SurvivorEntity {
  constructor(scene, role, x, z) {
    this.scene = scene;
    this.role = role;
    this.spec = roles[role];
    if (!this.spec) throw new Error(`Unknown survivor role: ${role}`);
    this.art = survivorArt(role);
    this.x = x; this.z = z;
    this.rescued = false; this.missed = false; this.notified = false;
    this.escapeTime = 0; this.disposed = false;
    this.group = new THREE.Group();
    this.group.name = this.spec.name;
    this.group.position.set(x, 0, z);
    this.texture = createCharacterSheetTexture(this.art.asset, this.art.frames, this.art);
    this.cancelReady = this.texture.userData.cancelReady;
    this.figure = new THREE.Mesh(new THREE.PlaneGeometry(1.95 * (this.art.aspect || 1), 1.95), new THREE.MeshBasicMaterial({
      map: this.texture, transparent: true, alphaTest: 0.15, side: THREE.DoubleSide, forceSinglePass: true
    }));
    this.figure.rotation.y = Math.PI;
    this.standingCenter=1.95*(.5-this.art.groundMargin)+.01;
    this.figure.position.y = this.standingCenter;
    this.shadow=createContactShadow(.6,false);
    this.shadow.material.opacity=.57;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.67, 0.77, 32), new THREE.MeshBasicMaterial({
      color: this.spec.color, transparent: true, opacity: 0.75, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false
    }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.04;
    const label = Textures.createCrateLabelTexture(this.spec.name, this.spec.color);
    this.badge = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 0.48), new THREE.MeshBasicMaterial({ map: label, transparent: true }));
    this.badge.rotation.y = Math.PI;
    this.badge.position.set(0, 2.3, -0.05);
    this.group.add(this.shadow,this.ring,this.figure,this.badge);
    scene.add(this.group);
  }

  rescue() {
    if (this.rescued || this.missed || this.disposed) return false;
    this.rescued = true; this.ring.visible = false; this.badge.visible = false;
    return true;
  }

  update(dt, time, player) {
    if (this.disposed) return;
    if (this.rescued) {
      this.escapeTime += dt;
      _escapeTarget.set(player.x, player.y, player.z - 0.8);
      this.group.position.lerp(_escapeTarget, Math.min(1, dt * 8));
      this.figure.material.opacity = Math.max(0, 1 - this.escapeTime / 0.7);
      this.shadow.material.opacity=this.figure.material.opacity*.57;
      if (this.escapeTime >= 0.7) this.dispose();
      return;
    }
    if (this.z < player.z - 6) { this.missed = true; this.dispose(); return; }
    const nearby = this.z - player.z < 64;
    this.group.visible = nearby;
    if (!nearby) return;
    if (this.art.frames > 1) this.texture.offset.x = Math.floor(time * 4 + this.art.row) % this.art.frames / this.art.columns;
    const breath = 1 + Math.sin(time * 2.6) * 0.012;
    this.figure.scale.y = breath;
    this.figure.position.y = this.standingCenter * breath;
    this.ring.scale.setScalar(1 + Math.sin(time * 3) * 0.08);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.remove(this.group);
    disposeBranch(this.group);
  }
}

export { SurvivorEntity };
