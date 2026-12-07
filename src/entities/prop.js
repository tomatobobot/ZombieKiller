import { Assets } from '../assets/asset-store.js';
import { CONFIG } from '../data/config.js';
import { THREE } from '../engine/three.js';
import { disposeBranch } from '../rendering/dispose.js';
import { getSharedGeos, createContactShadow, getTransparentFallbackTex } from '../rendering/entity-resources.js';
import * as Textures from '../rendering/textures.js';
import { SUPPORT_ITEMS } from '../data/support-items.js';
import { buildSupportItem } from '../rendering/support-item-models.js';

class BreakableProp {
  constructor(scene, cfg) {
    this.scene = scene;
    this.kind = cfg.kind;
    this.x = cfg.x;
    this.baseX = cfg.x;
    this.y = cfg.y || 0;
    this.z = cfg.z;
    this.moveAmp = cfg.moveAmp || 0;
    this.moveSpeed = cfg.moveSpeed || 2.1;
    this.movePhase = cfg.movePhase !== undefined ? cfg.movePhase : Math.random() * Math.PI * 2;
    this.radius = cfg.radius || (cfg.kind === 'speedPad' ? 1.15 : cfg.kind === 'sawBlade' ? 0.92 : 0.78);
    this.hp = cfg.hp || 50;
    this.maxHp = this.hp;
    this.rewardType = cfg.rewardType || 'units';
    this.rewardValue = cfg.rewardValue !== undefined ? cfg.rewardValue : 3;
    this.weaponId = cfg.weaponId || 'NengLiangNanNengLiangQiang';
    this.dead = false;
    this.triggered = false;
    this.flashTimer = 0;
    this.phase = Math.random() * Math.PI * 2;

    this.group = new THREE.Group();
    this.group.position.set(this.x, this.y, this.z);
    const geos = getSharedGeos();

    this.supportSpec = SUPPORT_ITEMS[this.kind];
    if (this.supportSpec) {
      const model = buildSupportItem(this.group, this.supportSpec);
      this.mainMat = model.material;
      this.innerMesh = model.core;
      this.orbitMesh = model.halo;
    } else if (this.kind === 'oilBarrel') {
      const tex = Textures.createBarrelTexture();
      this.mainMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.35 });
      const body = new THREE.Mesh(geos.barrelBody, this.mainMat);
      body.position.y = 0.58;
      body.castShadow = true;
      const rimMat = new THREE.MeshStandardMaterial({ color: '#222A36', metalness: 0.65, roughness: 0.3 });
      const rimTop = new THREE.Mesh(geos.barrelRim, rimMat);
      rimTop.rotation.x = Math.PI / 2;
      rimTop.position.y = 1.15;
      const rimBot = rimTop.clone();
      rimBot.position.y = 0.08;
      this.group.add(createContactShadow(0.62), body, rimTop, rimBot);
    } else if (this.kind === 'iceWall') {
      const tex = Textures.createIceTexture();
      this.mainMat = new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        opacity: 0.88,
        roughness: 0.14,
        metalness: 0.1,
        emissive: '#1875AD',
        emissiveIntensity: 0.28
      });
      const crystal = new THREE.Mesh(geos.iceCrystalMain, this.mainMat);
      crystal.scale.set(1.15, 1.05, 0.55);
      crystal.position.y = 0.78;
      crystal.castShadow = true;
      const shardL = new THREE.Mesh(geos.iceCrystalShard, this.mainMat);
      shardL.position.set(-0.55, 0.55, 0);
      shardL.rotation.z = 0.32;
      const shardR = new THREE.Mesh(geos.iceCrystalShard, this.mainMat);
      shardR.position.set(0.55, 0.55, 0);
      shardR.rotation.z = -0.32;
      this.group.add(createContactShadow(0.95), crystal, shardL, shardR);
    } else if (this.kind === 'weaponCrate') {
      const wcfg = CONFIG.WEAPONS[this.weaponId];
      const accent = wcfg ? wcfg.color : '#0BF8FE';
      const label =
        this.rewardType === 'weapon' && wcfg
          ? wcfg.name
          : this.rewardType === 'tank'
            ? '装甲坦克'
            : this.rewardType === 'drone'
              ? '战斗无人机'
              : '+火力强化';
      const crateTex = Assets && Assets.textures.prop_crate ? Assets.textures.prop_crate : null;
      const aspect = (Assets && Assets.aspects.prop_crate) || 1.47;
      const crateH = 1.18;
      const crateW = crateH * aspect;

      this.mainMat = new THREE.MeshBasicMaterial({
        map: crateTex,
        color: '#FFFFFF',
        transparent: true,
        alphaTest: 0.12,
        side: THREE.DoubleSide,forceSinglePass:true
      });
      const cratePlane = new THREE.Mesh(new THREE.PlaneGeometry(crateW, crateH), this.mainMat);
      cratePlane.position.set(0, crateH / 2, 0);
      cratePlane.rotation.y = Math.PI;
      this.mainMat.map = crateTex || getTransparentFallbackTex();
      this.group.userData.dispose = Assets.onTextureReady('prop_crate', (texture) => {
        this.mainMat.map = texture;
        this.mainMat.needsUpdate = true;
      });

      const labelTex = Textures.createCrateLabelTexture(label, accent);
      const badge = new THREE.Mesh(
        new THREE.PlaneGeometry(1.42, 0.42),
        new THREE.MeshBasicMaterial({ map: labelTex, transparent: true })
      );
      badge.position.set(0, crateH + 0.28, -0.05);
      badge.rotation.y = Math.PI;

      this.group.add(createContactShadow(0.92), cratePlane, badge);
    } else if (this.kind === 'rewardBubble') {
      this.mainMat = new THREE.MeshStandardMaterial({
        color: '#0BF8FE',
        emissive: '#2D91FF',
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.65,
        roughness: 0.1
      });
      const orb = new THREE.Mesh(geos.bubbleSphere, this.mainMat);
      orb.position.y = 1.45;
      const orbit = new THREE.Mesh(geos.bubbleOrbit, new THREE.MeshBasicMaterial({ color: '#6CFD0F' }));
      orbit.position.y = 1.45;
      orbit.rotation.x = 0.85;
      const inner = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.28, 0),
        new THREE.MeshBasicMaterial({ color: '#FFD23F' })
      );
      inner.position.y = 1.45;
      this.innerMesh = inner;
      this.orbitMesh = orbit;
      this.group.add(createContactShadow(0.6), orb, orbit, inner);
    } else if (this.kind === 'spike') {
      this.mainMat = new THREE.MeshStandardMaterial({ color: '#B0BCCB', metalness: 0.78, roughness: 0.22 });
      const base = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.35, 4, 10), new THREE.MeshStandardMaterial({ color: '#2F3744' }));
      base.rotation.z = Math.PI / 2;
      base.scale.set(0.45, 1, 1.3);
      base.position.y = 0.08;
      this.group.add(createContactShadow(0.85), base);
      for (let sx = -0.54; sx <= 0.55; sx += 0.36) {
        const s = new THREE.Mesh(geos.spikeCone, this.mainMat);
        s.position.set(sx, 0.48, 0);
        s.castShadow = true;
        this.group.add(s);
      }
    } else if (this.kind === 'roadBullet') {
      this.mainMat = new THREE.MeshStandardMaterial({
        color: '#FFD23F',
        emissive: '#FF9E1B',
        emissiveIntensity: 0.55,
        roughness: 0.25
      });
      const pack = new THREE.Mesh(geos.ammoPack, this.mainMat);
      pack.rotation.x = Math.PI / 2;
      pack.position.y = 0.45;
      this.group.add(createContactShadow(0.42), pack);
    } else if (this.kind === 'jumpRamp') {
      this.mainMat = new THREE.MeshStandardMaterial({
        color: '#FF7B00',
        emissive: '#FF4E4E',
        emissiveIntensity: 0.45,
        roughness: 0.3
      });
      const ramp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.5, 10), this.mainMat);
      ramp.rotation.z = Math.PI / 2;
      ramp.scale.set(1, 1, 6.2);
      ramp.position.y = 0.28;
      ramp.rotation.x = -0.25;
      this.group.add(ramp);
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 12), new THREE.MeshBasicMaterial({ color: '#6CFD0F' }));
      arrow.rotation.x = Math.PI / 2;
      arrow.position.set(0, 0.72, 0.2);
      this.group.add(arrow);
    } else if (this.kind === 'cryoBarrel') {
      const tex = Textures.createCryoBarrelTexture();
      this.mainMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.28, metalness: 0.45 });
      const body = new THREE.Mesh(geos.barrelBody, this.mainMat);
      body.position.y = 0.58;
      body.castShadow = true;
      const rimMat = new THREE.MeshStandardMaterial({ color: '#0BF8FE', metalness: 0.7, roughness: 0.2 });
      const rimTop = new THREE.Mesh(geos.barrelRim, rimMat);
      rimTop.rotation.x = Math.PI / 2;
      rimTop.position.y = 1.15;
      const rimBot = rimTop.clone();
      rimBot.position.y = 0.08;
      this.group.add(createContactShadow(0.62), body, rimTop, rimBot);
    } else if (this.kind === 'shieldPickup') {
      this.mainMat = new THREE.MeshStandardMaterial({
        color: '#0BF8FE',
        emissive: '#2D91FF',
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.85,
        roughness: 0.15
      });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), this.mainMat);
      core.scale.set(1.0, 1.22, 0.45);
      core.position.y = 1.15;
      const halo = new THREE.Mesh(geos.bubbleOrbit, new THREE.MeshBasicMaterial({ color: '#6EE7FF' }));
      halo.position.y = 1.15;
      this.innerMesh = core;
      this.orbitMesh = halo;
      const labelTex = Textures.createCrateLabelTexture(`护盾 +${this.rewardValue || 3}`, '#0BF8FE');
      const badge = new THREE.Mesh(
        new THREE.PlaneGeometry(1.38, 0.4),
        new THREE.MeshBasicMaterial({ map: labelTex, transparent: true })
      );
      badge.position.set(0, 1.98, 0);
      badge.rotation.y = Math.PI;
      this.group.add(createContactShadow(0.65), core, halo, badge);
    } else if (this.kind === 'airstrikeBeacon') {
      this.mainMat = new THREE.MeshStandardMaterial({
        color: '#FF4E4E',
        emissive: '#FF7B00',
        emissiveIntensity: 0.75,
        roughness: 0.28,
        metalness: 0.5
      });
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 0.42, 12), new THREE.MeshStandardMaterial({ color: '#243044', metalness: 0.6, roughness: 0.35 }));
      ped.position.y = 0.21;
      const beacon = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.68, 8), this.mainMat);
      beacon.position.y = 0.76;
      const radarRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.045, 8, 24), new THREE.MeshBasicMaterial({ color: '#FFD23F' }));
      radarRing.rotation.x = Math.PI / 2;
      radarRing.position.y = 0.92;
      this.innerMesh = beacon;
      this.orbitMesh = radarRing;
      const labelTex = Textures.createCrateLabelTexture('空袭轰炸', '#FF7B00');
      const badge = new THREE.Mesh(
        new THREE.PlaneGeometry(1.38, 0.4),
        new THREE.MeshBasicMaterial({ map: labelTex, transparent: true })
      );
      badge.position.set(0, 1.65, 0);
      badge.rotation.y = Math.PI;
      this.group.add(createContactShadow(0.75), ped, beacon, radarRing, badge);
    } else if (this.kind === 'overdriveBox') {
      const crateTex = Assets && Assets.textures.prop_crate ? Assets.textures.prop_crate : null;
      const aspect = (Assets && Assets.aspects.prop_crate) || 1.47;
      const crateH = 1.15;
      const crateW = crateH * aspect;
      this.mainMat = new THREE.MeshBasicMaterial({
        map: crateTex,
        color: '#FFE066',
        transparent: true,
        alphaTest: 0.12,
        side: THREE.DoubleSide,forceSinglePass:true
      });
      const cratePlane = new THREE.Mesh(new THREE.PlaneGeometry(crateW, crateH), this.mainMat);
      cratePlane.position.set(0, crateH / 2, 0);
      cratePlane.rotation.y = Math.PI;
      this.mainMat.map = crateTex || getTransparentFallbackTex();
      this.group.userData.dispose = Assets.onTextureReady('prop_crate', (texture) => {
        this.mainMat.map = texture;
        this.mainMat.needsUpdate = true;
      });
      const labelTex = Textures.createCrateLabelTexture('狂暴空投', '#6CFD0F');
      const badge = new THREE.Mesh(
        new THREE.PlaneGeometry(1.42, 0.42),
        new THREE.MeshBasicMaterial({ map: labelTex, transparent: true })
      );
      badge.position.set(0, crateH + 0.28, -0.05);
      badge.rotation.y = Math.PI;
      this.group.add(createContactShadow(0.92), cratePlane, badge);
    } else if (this.kind === 'empBomb') {
      this.mainMat = new THREE.MeshStandardMaterial({
        color: '#B85CFF',
        emissive: '#0BF8FE',
        emissiveIntensity: 0.72,
        roughness: 0.18,
        metalness: 0.55
      });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 0.32, 12), new THREE.MeshStandardMaterial({ color: '#1F263B', metalness: 0.65, roughness: 0.3 }));
      base.position.y = 0.16;
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), this.mainMat);
      orb.position.y = 0.85;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.045, 8, 24), new THREE.MeshBasicMaterial({ color: '#0BF8FE' }));
      ring.position.y = 0.85;
      ring.rotation.x = 0.75;
      this.innerMesh = orb;
      this.orbitMesh = ring;
      const labelTex = Textures.createCrateLabelTexture('电磁震荡', '#B85CFF');
      const badge = new THREE.Mesh(
        new THREE.PlaneGeometry(1.38, 0.4),
        new THREE.MeshBasicMaterial({ map: labelTex, transparent: true })
      );
      badge.position.set(0, 1.65, 0);
      badge.rotation.y = Math.PI;
      this.group.add(createContactShadow(0.72), base, orb, ring, badge);
    } else if (this.kind === 'medKit') {
      this.mainMat = new THREE.MeshStandardMaterial({ color: '#F3F9FF', roughness: 0.25, metalness: 0.15 });
      const caseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.68, 0.48), this.mainMat);
      caseMesh.position.y = 0.72;
      const crossMat = new THREE.MeshBasicMaterial({ color: '#22FF88' });
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.52), crossMat);
      crossV.position.y = 0.72;
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.52), crossMat);
      crossH.position.y = 0.72;
      this.innerMesh = caseMesh;
      const labelTex = Textures.createCrateLabelTexture('医疗增援', '#22FF88');
      const badge = new THREE.Mesh(
        new THREE.PlaneGeometry(1.38, 0.4),
        new THREE.MeshBasicMaterial({ map: labelTex, transparent: true })
      );
      badge.position.set(0, 1.5, 0);
      badge.rotation.y = Math.PI;
      this.group.add(createContactShadow(0.68), caseMesh, crossV, crossH, badge);
    } else if (this.kind === 'magnetCore') {
      this.mainMat = new THREE.MeshStandardMaterial({
        color: '#E056FD',
        emissive: '#A52DFF',
        emissiveIntensity: 0.68,
        metalness: 0.45,
        roughness: 0.2
      });
      const torus = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.12, 10, 22, Math.PI * 1.35), this.mainMat);
      torus.position.y = 0.96;
      torus.rotation.z = -Math.PI * 0.18;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), new THREE.MeshBasicMaterial({ color: '#FFD23F' }));
      gem.position.y = 0.96;
      this.innerMesh = torus;
      this.orbitMesh = gem;
      const labelTex = Textures.createCrateLabelTexture('战地磁铁', '#E056FD');
      const badge = new THREE.Mesh(
        new THREE.PlaneGeometry(1.38, 0.4),
        new THREE.MeshBasicMaterial({ map: labelTex, transparent: true })
      );
      badge.position.set(0, 1.65, 0);
      badge.rotation.y = Math.PI;
      this.group.add(createContactShadow(0.66), torus, gem, badge);
    } else if (this.kind === 'goldChest') {
      this.mainMat = new THREE.MeshStandardMaterial({
        color: '#FFD23F',
        emissive: '#FF9E1B',
        emissiveIntensity: 0.35,
        metalness: 0.72,
        roughness: 0.22
      });
      const chest = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.82, 0.86), this.mainMat);
      chest.position.y = 0.46;
      chest.castShadow = true;
      const trimMat = new THREE.MeshStandardMaterial({ color: '#2B2216', metalness: 0.6, roughness: 0.35 });
      const bandL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, 0.92), trimMat);
      bandL.position.set(-0.36, 0.46, 0);
      const bandR = bandL.clone();
      bandR.position.x = 0.36;
      const labelTex = Textures.createCrateLabelTexture('黄金宝箱', '#FFD23F');
      const badge = new THREE.Mesh(
        new THREE.PlaneGeometry(1.42, 0.42),
        new THREE.MeshBasicMaterial({ map: labelTex, transparent: true })
      );
      badge.position.set(0, 1.28, -0.05);
      badge.rotation.y = Math.PI;
      this.group.add(createContactShadow(0.85), chest, bandL, bandR, badge);
    } else if (this.kind === 'sawBlade') {
      this.mainMat = new THREE.MeshStandardMaterial({
        color: '#DCE4F0',
        metalness: 0.85,
        roughness: 0.2
      });
      const railSpan = Math.max(2.6, (this.moveAmp || 2.2) * 2 + 1.0);
      this.railMesh = new THREE.Mesh(
        new THREE.BoxGeometry(railSpan, 0.08, 0.26),
        new THREE.MeshStandardMaterial({ color: '#273042', metalness: 0.6, roughness: 0.35 })
      );
      this.railMesh.position.set(0, 0.04, 0);
      this.group.add(this.railMesh);

      this.sawDisc = new THREE.Group();
      this.sawDisc.position.y = 0.62;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.1, 20), this.mainMat);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 12), new THREE.MeshBasicMaterial({ color: '#FF2A55' }));
      this.sawDisc.add(disc, hub);
      const toothMat = new THREE.MeshStandardMaterial({ color: '#FF4E4E', metalness: 0.7, roughness: 0.25 });
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 4), toothMat);
        tooth.position.set(Math.cos(ang) * 0.9, 0, Math.sin(ang) * 0.9);
        tooth.rotation.z = -Math.PI / 2;
        tooth.rotation.y = -ang;
        this.sawDisc.add(tooth);
      }
      this.group.add(createContactShadow(0.85), this.sawDisc);
    } else if (this.kind === 'speedPad') {
      this.mainMat = new THREE.MeshBasicMaterial({
        color: '#0BF8FE',
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,forceSinglePass:true
      });
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.5), new THREE.MeshBasicMaterial({ color: '#102440', transparent: true, opacity: 0.85, side: THREE.DoubleSide,forceSinglePass:true }));
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.03;
      this.group.add(pad);
      for (const oz of [-0.6, 0.15, 0.9]) {
        const chev = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.62, 3), this.mainMat);
        chev.rotation.x = Math.PI / 2;
        chev.scale.set(1.3, 1, 0.2);
        chev.position.set(0, 0.06, oz);
        this.group.add(chev);
      }
      this.orbitMesh = this.group;
    }

    if (this.hp > 0 && (this.kind === 'iceWall' || this.kind === 'weaponCrate' || this.kind === 'spike' || this.kind === 'overdriveBox' || this.kind === 'goldChest' || this.kind === 'sawBlade')) {
      const bg = new THREE.Mesh(
        new THREE.PlaneGeometry(1.1, 0.14),
        new THREE.MeshBasicMaterial({ color: '#111827', side: THREE.DoubleSide,forceSinglePass:true })
      );
      bg.position.set(0, 1.78, 0);
      bg.rotation.y = Math.PI;
      const fill = new THREE.Mesh(
        new THREE.PlaneGeometry(1.04, 0.09),
        new THREE.MeshBasicMaterial({ color: '#6CFD0F', side: THREE.DoubleSide,forceSinglePass:true })
      );
      fill.position.set(0, 1.78, -0.01);
      fill.rotation.y = Math.PI;
      this.hpFill = fill;
      this.group.add(bg, fill);
    }

    this.scene.add(this.group);
  }

  kill() {
    this.hp = 0;
    this.dead = true;
    this.group.visible = false;
  }

  isShootable() {
    return (
      this.kind === 'oilBarrel' ||
      this.kind === 'cryoBarrel' ||
      this.kind === 'iceWall' ||
      this.kind === 'weaponCrate' ||
      this.kind === 'overdriveBox' ||
      this.kind === 'airstrikeBeacon' ||
      this.kind === 'empBomb' ||
      this.kind === 'goldChest' ||
      this.kind === 'sawBlade' ||
      this.kind === 'rewardBubble' ||
      this.kind === 'spike'
    );
  }

  takeDamage(dmg) {
    if (this.dead || !this.isShootable()) return false;
    this.hp -= dmg;
    this.flashTimer = 0.07;
    if (this.hpFill) {
      const r = Math.max(0.01, this.hp / Math.max(1, this.maxHp));
      this.hpFill.scale.x = r;
      // rotation.y = Math.PI 时本地 +X 为屏幕左方
      this.hpFill.position.x = (1 - r) * 0.52;
    }
    if (this.hp <= 0) {
      this.kill();
      return true;
    }
    return false;
  }

  update(dt, time, halfWidth) {
    if (this.supportSpec || this.kind === 'rewardBubble' || this.kind === 'shieldPickup' || this.kind === 'empBomb' || this.kind === 'magnetCore') {
      this.group.position.y = this.y + Math.sin(time * 3.5 + this.phase) * 0.18;
      if (this.innerMesh) this.innerMesh.rotation.y += dt * 2.6;
      if (this.orbitMesh) this.orbitMesh.rotation.z += dt * 2.4;
    } else if (this.kind === 'medKit') {
      this.group.position.y = this.y + Math.sin(time * 3.2 + this.phase) * 0.14;
    } else if (this.kind === 'airstrikeBeacon') {
      if (this.innerMesh) this.innerMesh.rotation.y += dt * 3.2;
      if (this.orbitMesh) {
        const s = 1 + Math.sin(time * 6 + this.phase) * 0.16;
        this.orbitMesh.scale.setScalar(s);
      }
    } else if (this.kind === 'roadBullet') {
      this.group.rotation.y += dt * 2.8;
      this.group.position.y = this.y + Math.sin(time * 4 + this.phase) * 0.1;
    } else if (this.kind === 'sawBlade') {
      const hw = Math.max(2.0, (halfWidth || 4.8) - 0.85);
      const amp = this.moveAmp > 0 ? this.moveAmp : 2.2;
      this.x = THREE.MathUtils.clamp(this.baseX + Math.sin(time * this.moveSpeed + this.movePhase) * amp, -hw, hw);
      this.group.position.x = this.x;
      if (this.railMesh) this.railMesh.position.x = this.baseX - this.x;
      if (this.sawDisc) this.sawDisc.rotation.y += dt * 15;
    } else if (this.kind === 'speedPad') {
      this.mainMat.opacity = 0.55 + Math.sin(time * 8 + this.phase) * 0.35;
    }

    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      this.group.scale.setScalar(1.07);
    } else {
      this.group.scale.setScalar(1);
    }
  }

  dispose() {
    this.scene.remove(this.group);
    disposeBranch(this.group);
  }
}

export { BreakableProp };
