(function (global) {
  'use strict';

  const DLY = (global.DLY = global.DLY || {});

  function getSharedGeos() {
    if (DLY._sharedGeos) return DLY._sharedGeos;

    const bulletCore = new THREE.CapsuleGeometry(0.042, 0.34, 4, 10);
    bulletCore.rotateX(Math.PI / 2);

    const bulletSheath = new THREE.CapsuleGeometry(0.082, 0.42, 4, 10);
    bulletSheath.rotateX(Math.PI / 2);

    const visorArc = new THREE.CylinderGeometry(0.185, 0.185, 0.085, 14, 1, false, -Math.PI * 0.38, Math.PI * 0.76);

    DLY._sharedGeos = {
      headSphere: new THREE.SphereGeometry(0.175, 16, 12),
      helmetDome: new THREE.SphereGeometry(0.205, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      visorArc,
      torsoCapsule: new THREE.CapsuleGeometry(0.168, 0.25, 6, 12),
      chestArmor: new THREE.CylinderGeometry(0.195, 0.165, 0.25, 12),
      backpack: new THREE.CapsuleGeometry(0.11, 0.16, 4, 10),
      shoulderPad: new THREE.SphereGeometry(0.1, 10, 8),
      limbCapsule: new THREE.CapsuleGeometry(0.06, 0.22, 4, 10),
      bootSphere: new THREE.SphereGeometry(0.075, 10, 8),

      gunReceiver: new THREE.CapsuleGeometry(0.056, 0.35, 4, 10),
      gunBarrel: new THREE.CylinderGeometry(0.028, 0.032, 0.33, 10),
      gunCoil: new THREE.TorusGeometry(0.054, 0.016, 8, 14),
      gatlinBarrel: new THREE.CylinderGeometry(0.019, 0.019, 0.44, 8),

      zombieJaw: new THREE.SphereGeometry(0.132, 12, 10),
      zombieEye: new THREE.SphereGeometry(0.042, 10, 8),
      bossHorn: new THREE.ConeGeometry(0.068, 0.25, 10),
      bossRing: new THREE.TorusGeometry(0.68, 0.038, 8, 32),

      bulletCore,
      bulletSheath,
      particleSphere: new THREE.IcosahedronGeometry(0.11, 1),
      orbSphere: new THREE.SphereGeometry(0.24, 12, 10),
      ringGeo: new THREE.RingGeometry(0.35, 0.58, 32),

      pillarCyl: new THREE.CylinderGeometry(0.13, 0.15, 3.0, 14),
      pillarCap: new THREE.SphereGeometry(0.17, 12, 10),
      screwShaft: new THREE.CylinderGeometry(0.13, 0.13, 0.88, 16),
      screwThread: new THREE.TorusGeometry(0.148, 0.024, 8, 18),
      screwHead: new THREE.CylinderGeometry(0.35, 0.29, 0.2, 6),

      barrelBody: new THREE.CylinderGeometry(0.45, 0.45, 1.15, 22),
      barrelRim: new THREE.TorusGeometry(0.455, 0.035, 10, 24),
      iceCrystalMain: new THREE.IcosahedronGeometry(0.76, 0),
      iceCrystalShard: new THREE.ConeGeometry(0.32, 1.05, 6),
      crateBody: new THREE.CylinderGeometry(0.58, 0.62, 0.96, 8),
      crateBand: new THREE.TorusGeometry(0.58, 0.05, 8, 16),
      bubbleSphere: new THREE.SphereGeometry(0.58, 22, 18),
      bubbleOrbit: new THREE.TorusGeometry(0.72, 0.025, 8, 28),
      spikeCone: new THREE.ConeGeometry(0.2, 0.84, 12),
      ammoPack: new THREE.CapsuleGeometry(0.18, 0.34, 6, 12),

      blastDomeGeo: new THREE.IcosahedronGeometry(1.0, 2),
      smokePuffGeo: new THREE.IcosahedronGeometry(0.38, 1),
      decalCircleGeo: new THREE.CircleGeometry(1.0, 24),
      missileGeo: (() => {
        const g = new THREE.ConeGeometry(0.24, 1.35, 10);
        g.rotateX(Math.PI);
        return g;
      })()
    };
    return DLY._sharedGeos;
  }

  function getTransparentFallbackTex() {
    if (DLY._transparentFallbackTex) return DLY._transparentFallbackTex;
    const data = new Uint8Array([0, 0, 0, 0]);
    const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
    DLY._transparentFallbackTex = tex;
    return tex;
  }

  function createSheetCloneTexture(sheetKey, frames) {
    const tex = new THREE.Texture();
    tex.image = getTransparentFallbackTex().image;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.repeat.set(1 / frames, 1);
    tex.offset.set(0, 0);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;

    if (DLY.Assets && DLY.Assets.onTextureReady) {
      tex.userData.cancelReady = DLY.Assets.onTextureReady(sheetKey, (baseTex) => {
        if (baseTex && baseTex.image) {
          tex.image = baseTex.image;
          tex.needsUpdate = true;
        }
      });
    } else if (global.THREE) {
      new THREE.TextureLoader().load(`./assets/${sheetKey}.png`, (baseTex) => {
        tex.image = baseTex.image;
        tex.needsUpdate = true;
      });
    }
    return tex;
  }

  function createContactShadow(radius) {
    const tex = DLY.Textures.createContactShadowTexture();
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(radius * 2.2, radius * 2.2),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.02;
    return mesh;
  }

  function createWeaponAssembly(weaponId, visorMat, gunMat, accentMat) {
    const geos = getSharedGeos();
    const gunGroup = new THREE.Group();

    if (weaponId === 'Gatlin') {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.22, 14), gunMat);
      drum.rotation.x = Math.PI / 2;
      gunGroup.add(drum);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const b = new THREE.Mesh(geos.gatlinBarrel, accentMat);
        b.rotation.x = Math.PI / 2;
        b.position.set(Math.cos(ang) * 0.048, Math.sin(ang) * 0.048, 0.27);
        gunGroup.add(b);
      }
      return gunGroup;
    }

    if (weaponId === 'RocketLauncher') {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.62, 14), gunMat);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(0, 0.04, 0.14);
      const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.2, 12), visorMat);
      warhead.rotation.x = Math.PI / 2;
      warhead.position.set(0, 0.04, 0.48);
      gunGroup.add(tube, warhead);
      return gunGroup;
    }

    if (weaponId === 'PlasmaRailgun') {
      const base = new THREE.Mesh(geos.gunReceiver, gunMat);
      base.rotation.x = Math.PI / 2;
      const railL = new THREE.Mesh(geos.gatlinBarrel, accentMat);
      railL.rotation.x = Math.PI / 2;
      railL.position.set(-0.042, 0.03, 0.28);
      const railR = railL.clone();
      railR.position.x = 0.042;
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.36), visorMat);
      core.position.set(0, 0.03, 0.26);
      gunGroup.add(base, railL, railR, core);
      return gunGroup;
    }

    const receiver = new THREE.Mesh(geos.gunReceiver, gunMat);
    receiver.rotation.x = Math.PI / 2;
    gunGroup.add(receiver);

    const barrel = new THREE.Mesh(geos.gunBarrel, gunMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, 0.25);
    gunGroup.add(barrel);

    if (weaponId === 'NengLiangNanNengLiangQiang' || weaponId === 'NengLiangNanZiQiang') {
      const coil1 = new THREE.Mesh(geos.gunCoil, visorMat);
      coil1.position.set(0, 0.02, 0.2);
      const coil2 = coil1.clone();
      coil2.position.z = 0.31;
      gunGroup.add(coil1, coil2);
    } else if (weaponId === 'BingNanBingQiang') {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.15, 4, 10), visorMat);
      tank.rotation.x = Math.PI / 2;
      tank.position.set(0, 0.085, 0.06);
      gunGroup.add(tank);
    } else if (weaponId === 'NengLiangNanHongQiang') {
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.046, 0.17, 12), visorMat);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(0, 0.02, 0.35);
      gunGroup.add(nozzle);
    }

    return gunGroup;
  }

  function createSoldierMesh(weaponId) {
    const geos = getSharedGeos();
    const cfg = DLY.CONFIG.WEAPONS[weaponId] || DLY.CONFIG.WEAPONS.PuTongiNanAK;
    const isEnergy = cfg.roleType === 'EnergyRole';
    const isIce = cfg.roleType === 'BingNan';

    const root = new THREE.Group();
    const bodyColor = isIce ? '#3AA5EB' : isEnergy ? '#2B5EC2' : '#3E8B84';
    const helmetColor = isIce ? '#BEEFFF' : isEnergy ? '#1C3570' : '#265363';
    const trimColor = isIce ? '#FFFFFF' : isEnergy ? '#0BF8FE' : '#FFD23F';

    const armorMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.35, metalness: 0.25 });
    const helmetMat = new THREE.MeshStandardMaterial({ color: helmetColor, roughness: 0.28, metalness: 0.38 });
    const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.32, metalness: 0.45 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1F293B', roughness: 0.55 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#F5CBA7', roughness: 0.52 });
    const visorMat = new THREE.MeshBasicMaterial({ color: cfg.color });
    const gunMat = new THREE.MeshStandardMaterial({
      color: '#253245',
      emissive: cfg.emissive,
      emissiveIntensity: 0.38,
      metalness: 0.68,
      roughness: 0.25
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#AABBD1',
      metalness: 0.78,
      roughness: 0.22
    });

    const shadow = createContactShadow(0.32);

    const bodyGroup = new THREE.Group();

    const legL = new THREE.Group();
    legL.position.set(-0.095, 0.36, 0);
    const thighL = new THREE.Mesh(geos.limbCapsule, darkMat);
    thighL.scale.set(0.95, 0.58, 0.95);
    thighL.position.y = -0.085;
    thighL.castShadow = true;

    const kneeL = new THREE.Group();
    kneeL.position.set(0, -0.17, 0);
    const shinL = new THREE.Mesh(geos.limbCapsule, darkMat);
    shinL.scale.set(0.86, 0.56, 0.86);
    shinL.position.y = -0.085;
    shinL.castShadow = true;
    const bootL = new THREE.Mesh(geos.bootSphere, helmetMat);
    bootL.scale.set(1, 0.72, 1.38);
    bootL.position.set(0, -0.17, 0.035);
    kneeL.add(shinL, bootL);
    legL.add(thighL, kneeL);

    const legR = new THREE.Group();
    legR.position.set(0.095, 0.36, 0);
    const thighR = thighL.clone();
    const kneeR = kneeL.clone();
    legR.add(thighR, kneeR);

    const upperBody = new THREE.Group();
    upperBody.position.set(0, 0.4, 0);

    const torso = new THREE.Mesh(geos.torsoCapsule, armorMat);
    torso.position.set(0, 0.18, 0);
    torso.castShadow = true;

    const chest = new THREE.Mesh(geos.chestArmor, helmetMat);
    chest.position.set(0, 0.22, 0.01);

    const pack = new THREE.Mesh(geos.backpack, darkMat);
    pack.position.set(0, 0.22, -0.17);
    const packStrip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.17, 8), visorMat);
    packStrip.position.set(0, 0.22, -0.275);

    const padL = new THREE.Mesh(geos.shoulderPad, trimMat);
    padL.position.set(-0.21, 0.32, 0);
    const padR = padL.clone();
    padR.position.x = 0.21;

    const head = new THREE.Mesh(geos.headSphere, skinMat);
    head.position.set(0, 0.56, 0);
    head.castShadow = true;

    const helmet = new THREE.Mesh(geos.helmetDome, helmetMat);
    helmet.position.set(0, 0.57, 0);

    const visor = new THREE.Mesh(geos.visorArc, visorMat);
    visor.position.set(0, 0.56, 0.01);

    const armL = new THREE.Mesh(geos.limbCapsule, armorMat);
    armL.position.set(-0.2, 0.16, 0.14);
    armL.rotation.set(-0.95, 0.25, 0.22);

    const armR = new THREE.Mesh(geos.limbCapsule, armorMat);
    armR.position.set(0.2, 0.18, 0.14);
    armR.rotation.set(-1.18, 0, -0.1);

    const weapon = createWeaponAssembly(weaponId, visorMat, gunMat, accentMat);
    weapon.position.set(0.18, 0.22, 0.29);

    upperBody.add(torso, chest, pack, packStrip, padL, padR, head, helmet, visor, armL, armR, weapon);
    bodyGroup.add(legL, legR, upperBody);
    root.add(shadow, bodyGroup);
    root.userData = {
      bodyGroup,
      upperBody,
      shadow,
      legL,
      kneeL,
      legR,
      kneeR,
      armL,
      armR,
      weapon,
      visorMat,
      gunMat,
      baseScale: 1.16,
      phase: Math.random() * Math.PI * 2
    };
    root.scale.setScalar(1.16);
    return root;
  }

  function createTankMesh() {
    const group = new THREE.Group();

    const shadow = createContactShadow(1.65);
    shadow.scale.set(1.05, 1.35, 1);
    shadow.position.y = 0.03;
    group.add(shadow);

    const bodyGroup = new THREE.Group();
    group.add(bodyGroup);

    const aspect = (DLY.Assets && DLY.Assets.aspects && DLY.Assets.aspects.tank_support) || (414 / 512);
    const tankH = 2.75;
    const tankW = tankH * aspect;
    const tiltX = -0.38;

    const mat = new THREE.MeshBasicMaterial({
      map: (DLY.Assets && DLY.Assets.textures && DLY.Assets.textures.tank_support) || null,
      transparent: true,
      alphaTest: 0.12,
      side: THREE.DoubleSide,
      depthWrite: true
    });

    const planeHolder = new THREE.Group();
    planeHolder.rotation.y = Math.PI;

    const tankPlane = new THREE.Mesh(new THREE.PlaneGeometry(tankW, tankH), mat);
    tankPlane.rotation.x = tiltX;
    const basePlaneY = tankH * 0.5 * Math.cos(Math.abs(tiltX)) + 0.03;
    tankPlane.position.set(0, basePlaneY, 0);
    planeHolder.add(tankPlane);
    bodyGroup.add(planeHolder);

    const glowTex = DLY.Textures.createGlowSpriteTexture();
    const muzzleSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: '#FFAE24',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    const muzzleDist = tankH * 0.44;
    const muzzleY = basePlaneY + muzzleDist * Math.cos(Math.abs(tiltX));
    const muzzleZ = muzzleDist * Math.sin(Math.abs(tiltX));
    muzzleSprite.position.set(0, muzzleY, muzzleZ);
    muzzleSprite.scale.set(2.0, 2.0, 1);
    bodyGroup.add(muzzleSprite);

    if (DLY.Assets && typeof DLY.Assets.onTextureReady === 'function') {
      DLY.Assets.onTextureReady('tank_support', (tex) => {
        mat.map = tex;
        mat.needsUpdate = true;
        if (tex.image && tex.image.width && tex.image.height) {
          const realAspect = tex.image.width / tex.image.height;
          const newW = tankH * realAspect;
          tankPlane.geometry.dispose();
          tankPlane.geometry = new THREE.PlaneGeometry(newW, tankH);
        }
      });
    }

    group.userData = {
      bodyGroup,
      muzzleSprite,
      basePlaneY
    };
    return group;
  }

  function createDroneMesh() {
    const group = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: '#1F2C44', metalness: 0.72, roughness: 0.25 });
    const wingMat = new THREE.MeshStandardMaterial({ color: '#4B6488', metalness: 0.65, roughness: 0.3 });
    const glowMat = new THREE.MeshBasicMaterial({ color: '#0BF8FE' });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.14, 12), hullMat);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), glowMat);
    core.position.set(0, 0.04, 0.16);
    group.add(body, core);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.08), wingMat);
        arm.position.set(sx * 0.28, 0.02, sz * 0.16);
        arm.rotation.y = sx * sz * 0.45;
        const rotor = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 6, 12), glowMat);
        rotor.rotation.x = Math.PI / 2;
        rotor.position.set(sx * 0.42, 0.04, sz * 0.26);
        group.add(arm, rotor);
      }
    }

    const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8), hullMat);
    barrelL.rotation.x = Math.PI / 2;
    barrelL.position.set(-0.12, -0.07, 0.22);
    const barrelR = barrelL.clone();
    barrelR.position.x = 0.12;
    group.add(barrelL, barrelR);

    const glowTex = DLY.Textures.createGlowSpriteTexture();
    const muzzleSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: '#0BF8FE',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    muzzleSprite.position.set(0, -0.05, 0.45);
    muzzleSprite.scale.set(0.75, 0.75, 1);
    group.add(muzzleSprite);

    group.userData = { muzzleSprite, muzzleTimer: 0 };
    return group;
  }

  function createBulldozerMesh() {
    const group = new THREE.Group();
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#F7B801', roughness: 0.32, metalness: 0.45 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#9EB1C7', roughness: 0.28, metalness: 0.72 });

    const blade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.62, 2.55, 14, 1, false, -Math.PI * 0.32, Math.PI * 0.64),
      yellowMat
    );
    blade.rotation.z = Math.PI / 2;
    blade.position.set(0, 0.45, -0.15);
    blade.castShadow = true;

    const edge = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 2.48, 4, 10), steelMat);
    edge.rotation.z = Math.PI / 2;
    edge.position.set(0, 0.1, 0.38);

    const armGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.72, 10);
    armGeo.rotateX(Math.PI / 2);
    const armL = new THREE.Mesh(armGeo, steelMat);
    armL.position.set(-0.85, 0.28, -0.25);
    const armR = armL.clone();
    armR.position.x = 0.85;

    group.add(blade, edge, armL, armR);
    return group;
  }

  function createSkateboardMesh() {
    const group = new THREE.Group();
    const deckMat = new THREE.MeshStandardMaterial({
      color: '#FF7B00',
      emissive: '#FF5500',
      emissiveIntensity: 0.38,
      roughness: 0.28
    });
    const neonMat = new THREE.MeshBasicMaterial({ color: '#0BF8FE' });
    const deck = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 1.35, 6, 14), deckMat);
    deck.rotation.x = Math.PI / 2;
    deck.scale.set(1.1, 1, 0.18);
    deck.position.y = 0.13;

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 8, 24), neonMat);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(0.75, 1.65, 1);
    ring.position.y = 0.12;
    group.add(deck, ring);
    return group;
  }

  class PlayerGroupController {
    constructor(scene, initialCount, onCountChanged) {
      this.scene = scene;
      this.group = new THREE.Group();
      this.unitsRoot = new THREE.Group();
      this.group.add(this.unitsRoot);
      this.scene.add(this.group);

      this.onCountChanged = onCountChanged;
      this.count = Math.max(1, initialCount || 2);
      this.maxReachedCount = this.count;
      this.weaponId = 'PuTongiNanAK';
      this.fireRateMult = 1.0;
      this.damageMult = 1.0;
      this.formationMode = 'circle';

      this.x = 0;
      this.y = 0;
      this.z = 0;
      this.targetX = 0;
      this.vx = 0;
      this.vy = 0;
      this.runDist = 0;
      this.runBlend = 0;

      this.fireTimer = 0;
      this.tankFireTimer = 0;
      this.tankRecoilTimer = 0;
      this.tankMuzzleTimer = 0;
      this.hurtFlashTimer = 0;
      this.heroUpPopTimer = 0;
      this.recoilTimer = 0;
      this.invulnTimer = 0;

      this.hasTank = false;
      this.tankMesh = null;
      this.hasBulldozer = false;
      this.bulldozerMesh = null;
      this.skateMesh = null;
      this.shield = 0;
      this.overdriveTimer = 0;
      this.droneCount = 0;
      this.drones = [];
      this.droneFireTimer = 0;
      this.droneDamageMult = 1.0;
      this.magnetTimer = 0;
      this.boostTimer = 0;

      // 磁铁能量环（拾取战地磁铁时激活）
      this.magnetRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.1, 0.045, 8, 28),
        new THREE.MeshBasicMaterial({ color: '#E056FD', transparent: true, opacity: 0.75 })
      );
      this.magnetRing.rotation.x = Math.PI / 2;
      this.magnetRing.position.y = 0.22;
      this.magnetRing.visible = false;
      this.group.add(this.magnetRing);

      // 护盾能量穹顶（拾取护盾时激活）
      this.shieldDome = new THREE.Mesh(
        new THREE.SphereGeometry(1.0, 20, 14),
        new THREE.MeshBasicMaterial({
          color: '#0BF8FE',
          transparent: true,
          opacity: 0.22,
          wireframe: true,
          depthWrite: false
        })
      );
      this.shieldDome.position.y = 0.65;
      this.shieldDome.visible = false;
      this.group.add(this.shieldDome);

      // 小队脚底光环 + 升级光环
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#2D91FF',
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide
      });
      this.auraRing = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.9, 32), ringMat);
      this.auraRing.rotation.x = -Math.PI / 2;
      this.auraRing.position.y = 0.04;
      this.group.add(this.auraRing);

      this.levelUpRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.15, 0.06, 8, 32),
        new THREE.MeshBasicMaterial({ color: '#6CFD0F', transparent: true, opacity: 0 })
      );
      this.levelUpRing.rotation.x = Math.PI / 2;
      this.levelUpRing.visible = false;
      this.group.add(this.levelUpRing);
      this.levelUpTimer = 0;

      const glowTex = DLY.Textures.createGlowSpriteTexture();
      this.muzzleSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: '#FFD23F',
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      this.muzzleSprite.scale.set(1.5, 1.5, 1);
      this.muzzleSprite.position.set(0, 0.78, 1.0);
      this.group.add(this.muzzleSprite);
      this.muzzleFlashTimer = 0;

      this.visualUnits = [];
      this._rebuildVisualUnits();
    }

    getRadius() {
      const vis = this.visualUnits.length;
      if (vis <= 1) return 0.55;
      return Math.min(2.45, 0.62 + Math.sqrt(vis) * 0.36);
    }

    getPowerScale() {
      const vis = Math.max(1, this.visualUnits.length);
      const eff = this.count <= 10 ? this.count : 10 + Math.pow(this.count - 10, 0.78);
      return (eff / vis) * this.damageMult;
    }

    triggerLevelUpRing(color) {
      this.levelUpTimer = 0.45;
      this.levelUpRing.material.color.set(color || '#6CFD0F');
      this.levelUpRing.material.opacity = 0.95;
      this.levelUpRing.position.y = 0.15;
      const r = Math.max(1.0, this.getRadius() * 0.85);
      this.levelUpRing.scale.setScalar(r);
      this.levelUpRing.visible = true;
    }

    setWeapon(weaponId) {
      if (!DLY.CONFIG.WEAPONS[weaponId]) return false;
      const changed = this.weaponId !== weaponId;
      this.weaponId = weaponId;
      this._rebuildVisualUnits(true);
      this.heroUpPopTimer = 0.35;
      this.triggerLevelUpRing(DLY.CONFIG.WEAPONS[weaponId].color);
      return changed;
    }

    toggleFormation() {
      this.formationMode = this.formationMode === 'circle' ? 'triangle' : 'circle';
      this._layoutUnits(true);
      return this.formationMode;
    }

    enableTank() {
      if (this.hasTank) {
        this.damageMult += 0.25;
        this.triggerLevelUpRing('#6CFD0F');
        return;
      }
      this.hasTank = true;
      this.tankMesh = createTankMesh();
      this.tankMesh.position.set(0, 0, -2.05);
      this.group.add(this.tankMesh);
      this.triggerLevelUpRing('#6CFD0F');
    }

    enableBulldozer() {
      if (this.hasBulldozer) {
        this.addUnits(3);
        return;
      }
      this.hasBulldozer = true;
      this.bulldozerMesh = createBulldozerMesh();
      this.bulldozerMesh.position.set(0, 0, 1.68);
      this.group.add(this.bulldozerMesh);
      this.triggerLevelUpRing('#FFD23F');
    }

    setSkateboardVisible(visible) {
      if (visible && !this.skateMesh) {
        this.skateMesh = createSkateboardMesh();
        this.group.add(this.skateMesh);
      }
      if (this.skateMesh) {
        this.skateMesh.visible = !!visible;
      }
      this.unitsRoot.position.y = visible ? 0.16 : 0;
    }

    triggerMuzzleFlash(color) {
      this.muzzleFlashTimer = 0.06;
      this.recoilTimer = 0.065;
      this.muzzleSprite.material.color.set(color || '#FFD23F');
      this.muzzleSprite.material.opacity = 0.9;
      const s = 1.3 + Math.min(1.5, this.visualUnits.length * 0.06);
      this.muzzleSprite.scale.set(s, s * 0.85, 1);
    }

    triggerTankRecoil() {
      this.tankRecoilTimer = 0.22;
      this.tankMuzzleTimer = 0.11;
      if (this.tankMesh && this.tankMesh.userData.muzzleSprite) {
        const ms = this.tankMesh.userData.muzzleSprite;
        ms.material.opacity = 0.98;
        ms.scale.set(2.35, 2.35, 1);
      }
    }

    addUnits(delta) {
      const prev = this.count;
      this.count = Math.min(DLY.CONFIG.MAX_LOGICAL_UNITS, Math.max(0, Math.round(this.count + delta)));
      if (this.count > this.maxReachedCount) this.maxReachedCount = this.count;
      if (this.count > prev) {
        this.heroUpPopTimer = 0.3;
        this.triggerLevelUpRing('#2D91FF');
      }
      if (this.count < prev) this.hurtFlashTimer = 0.25;
      this._rebuildVisualUnits();
      if (this.onCountChanged) this.onCountChanged(this.count, prev);
    }

    multiplyUnits(factor) {
      const target = Math.max(1, Math.round(this.count * factor));
      this.addUnits(target - this.count);
    }

    divideUnits(divisor) {
      const target = Math.max(0, Math.floor(this.count / Math.max(1, divisor)));
      this.addUnits(target - this.count);
    }

    takeDamage(amount) {
      if (this.invulnTimer > 0) return false;
      if (this.shield > 0) {
        this.shield -= 1;
        this.invulnTimer = 0.45;
        this.triggerLevelUpRing('#0BF8FE');
        return 'shield';
      }
      this.invulnTimer = 0.28;
      this.addUnits(-Math.max(1, Math.round(amount)));
      return true;
    }

    addShield(amount) {
      this.shield = Math.min(8, this.shield + Math.max(1, Math.round(amount || 1)));
      this.triggerLevelUpRing('#0BF8FE');
    }

    triggerOverdrive(sec) {
      this.overdriveTimer = Math.max(this.overdriveTimer, sec || 5.0);
      this.triggerLevelUpRing('#FFD23F');
    }

    enableDrone() {
      if (this.droneCount < 2) {
        const mesh = createDroneMesh();
        this.drones.push(mesh);
        this.droneCount = this.drones.length;
        this.group.add(mesh);
      } else {
        this.droneDamageMult += 0.35;
      }
      this.triggerLevelUpRing('#0BF8FE');
    }

    triggerMagnet(sec) {
      this.magnetTimer = Math.max(this.magnetTimer, sec || 10.0);
      this.triggerLevelUpRing('#E056FD');
    }

    triggerBoost(sec) {
      this.boostTimer = Math.max(this.boostTimer, sec || 2.2);
      this.triggerLevelUpRing('#0BF8FE');
    }

    getEffectiveFireRateMult() {
      return this.fireRateMult * (this.overdriveTimer > 0 ? 1.75 : 1.0) * (this.boostTimer > 0 ? 1.35 : 1.0);
    }

    _rebuildVisualUnits(force) {
      const targetVis = Math.min(DLY.CONFIG.MAX_VISUAL_UNITS, Math.max(0, this.count));
      if (force) {
        while (this.visualUnits.length > 0) {
          this.unitsRoot.remove(this.visualUnits.pop());
        }
      }
      while (this.visualUnits.length < targetVis) {
        const u = createSoldierMesh(this.weaponId);
        this.unitsRoot.add(u);
        this.visualUnits.push(u);
      }
      while (this.visualUnits.length > targetVis) {
        this.unitsRoot.remove(this.visualUnits.pop());
      }
      this._layoutUnits(true);
    }

    _layoutUnits(immediate) {
      const n = this.visualUnits.length;
      if (n === 0) return;

      for (let i = 0; i < n; i++) {
        let tx = 0;
        let tz = 0;

        if (this.formationMode === 'triangle') {
          if (i > 0) {
            let row = 1;
            let acc = 1;
            while (acc + (row + 1) <= i) {
              row++;
              acc += row;
            }
            const idxInRow = i - acc;
            const cols = row + 1;
            tx = (idxInRow - (cols - 1) / 2) * 0.68;
            tz = -row * 0.6 + 0.35;
          } else {
            tz = 0.35;
          }
        } else {
          if (i > 0) {
            let ring = 1;
            let capacity = 6;
            let startIdx = 1;
            while (i >= startIdx + capacity) {
              startIdx += capacity;
              ring++;
              capacity = Math.round(ring * 6);
            }
            const idxInRing = i - startIdx;
            const countInRing = Math.min(capacity, n - startIdx);
            const angle = (idxInRing / Math.max(1, countInRing)) * Math.PI * 2 + ring * 0.4;
            const r = ring * 0.58;
            tx = Math.cos(angle) * r;
            tz = Math.sin(angle) * r;
          }
        }

        const u = this.visualUnits[i];
        u.userData.targetX = tx;
        u.userData.targetZ = tz;
        if (immediate) {
          u.position.x = tx;
          u.position.z = tz;
        }
      }
    }

    update(dt, time, clampHalfWidth, forwardSpeed = 0, moveMode = 'GROUND') {
      if (this.invulnTimer > 0) this.invulnTimer -= dt;
      if (this.hurtFlashTimer > 0) this.hurtFlashTimer -= dt;
      if (this.heroUpPopTimer > 0) this.heroUpPopTimer -= dt;
      if (this.recoilTimer > 0) this.recoilTimer -= dt;
      if (this.muzzleFlashTimer > 0) {
        this.muzzleFlashTimer -= dt;
        this.muzzleSprite.material.opacity = Math.max(0, (this.muzzleFlashTimer / 0.06) * 0.9);
      }

      if (this.levelUpTimer > 0) {
        this.levelUpTimer -= dt;
        const p = 1 - this.levelUpTimer / 0.45;
        this.levelUpRing.position.y = 0.15 + p * 1.4;
        this.levelUpRing.material.opacity = Math.max(0, (1 - p) * 0.95);
        if (this.levelUpTimer <= 0) this.levelUpRing.visible = false;
      }

      const auraScale = Math.max(0.85, this.getRadius() * 1.05);
      this.auraRing.scale.setScalar(auraScale);
      if (this.overdriveTimer > 0) {
        this.overdriveTimer -= dt;
        this.auraRing.material.color.set('#FFD23F');
        this.auraRing.material.opacity = 0.65;
      } else {
        this.auraRing.material.color.set('#2D91FF');
        this.auraRing.material.opacity = 0.35;
      }
      if (this.shieldDome) {
        this.shieldDome.visible = this.shield > 0;
        if (this.shieldDome.visible) {
          const s = Math.max(1.05, this.getRadius() * 1.12);
          this.shieldDome.scale.set(s, s * 0.85, s);
          this.shieldDome.rotation.y += dt * 1.4;
        }
      }

      const limit = Math.max(1.2, clampHalfWidth - Math.min(1.6, this.getRadius() * 0.65));
      this.targetX = Math.max(-limit, Math.min(limit, this.targetX));

      const prevX = this.x;
      this.x += (this.targetX - this.x) * Math.min(1, dt * 16);
      this.vx = (this.x - prevX) / Math.max(0.001, dt);
      this.group.position.set(this.x, this.y, this.z);

      const isSurfing = moveMode === 'SLIDING' || moveMode === 'FLYING';
      const isRunning = !isSurfing && forwardSpeed > 0.35;
      this.runDist += Math.max(0, forwardSpeed) * dt;
      this.runBlend += ((isRunning ? 1 : 0) - this.runBlend) * Math.min(1, dt * 10);

      const popMult = this.heroUpPopTimer > 0 ? 1 + Math.sin((this.heroUpPopTimer / 0.35) * Math.PI) * 0.14 : 1;
      const recoilZ = this.recoilTimer > 0 ? -(this.recoilTimer / 0.065) * 0.06 : 0;
      const flashRed = this.hurtFlashTimer > 0;
      const bankZ = THREE.MathUtils.clamp(-this.vx * 0.015, -0.22, 0.22);
      const strafeYaw = THREE.MathUtils.clamp(this.vx * 0.025, -0.28, 0.28);

      for (let i = 0; i < this.visualUnits.length; i++) {
        const u = this.visualUnits[i];
        u.position.x += ((u.userData.targetX || 0) - u.position.x) * Math.min(1, dt * 12);
        u.position.z += ((u.userData.targetZ || 0) - u.position.z) * Math.min(1, dt * 12);
        u.scale.setScalar(u.userData.baseScale * popMult);

        const d = u.userData;
        const p = this.runDist * 2.25 + d.phase;
        const sL = Math.sin(p);
        const sR = Math.sin(p + Math.PI);

        if (isSurfing) {
          d.legL.rotation.x = -0.35;
          d.kneeL.rotation.x = 0.55;
          d.legR.rotation.x = 0.35;
          d.kneeR.rotation.x = 0.45;
          d.bodyGroup.position.y = -0.05;
          d.upperBody.position.y = 0.4;
          d.upperBody.rotation.set(0.22, 0, Math.sin(time * 5 + d.phase) * 0.04);
        } else {
          const rb = this.runBlend;
          d.legL.rotation.x = sL * 0.68 * rb;
          d.kneeL.rotation.x = Math.max(0, Math.sin(p - 0.45)) * 0.85 * rb;
          d.legR.rotation.x = sR * 0.68 * rb;
          d.kneeR.rotation.x = Math.max(0, Math.sin(p + Math.PI - 0.45)) * 0.85 * rb;

          d.bodyGroup.position.y = Math.abs(sL) * 0.055 * rb;
          d.upperBody.position.y = 0.4 + Math.sin(time * 2.8 + d.phase) * 0.012 * (1 - rb);
          d.upperBody.rotation.set(
            0.11 * rb,
            sL * 0.1 * rb,
            Math.cos(p) * 0.035 * rb
          );
        }

        d.bodyGroup.rotation.z = bankZ;
        d.bodyGroup.rotation.y = strafeYaw;

        if (d.shadow) {
          const sh = 1 - Math.abs(sL) * 0.12 * this.runBlend;
          d.shadow.scale.setScalar(sh);
        }
        if (d.weapon) {
          d.weapon.position.z = 0.29 + recoilZ;
        }

        if (flashRed) {
          d.gunMat.emissive.set('#FF2222');
        } else {
          const wcfg = DLY.CONFIG.WEAPONS[this.weaponId];
          d.gunMat.emissive.set(wcfg.emissive);
        }
      }

      if (this.bulldozerMesh) {
        this.bulldozerMesh.position.y = Math.sin(time * 18) * 0.015;
      }

      if (this.tankMesh && this.tankMesh.userData && this.tankMesh.userData.bodyGroup) {
        const { bodyGroup, muzzleSprite } = this.tankMesh.userData;
        const rumble = (isRunning ? 0.022 : 0.008) * Math.sin(time * 36);
        bodyGroup.position.y = Math.max(0, rumble);
        bodyGroup.rotation.z = THREE.MathUtils.clamp(-this.vx * 0.012, -0.14, 0.14);
        bodyGroup.rotation.y = THREE.MathUtils.clamp(this.vx * 0.016, -0.16, 0.16);

        if (this.tankRecoilTimer > 0) {
          this.tankRecoilTimer -= dt;
          const k = Math.max(0, Math.sin((Math.max(0, this.tankRecoilTimer) / 0.22) * Math.PI));
          bodyGroup.position.z = -k * 0.34;
          bodyGroup.scale.set(1 + k * 0.05, 1 - k * 0.06, 1);
        } else {
          bodyGroup.position.z = 0;
          bodyGroup.scale.set(1, 1, 1);
        }

        if (muzzleSprite) {
          if (this.tankMuzzleTimer > 0) {
            this.tankMuzzleTimer -= dt;
            const p = Math.max(0, this.tankMuzzleTimer / 0.11);
            muzzleSprite.material.opacity = p * 0.98;
            const ms = 1.6 + (1 - p) * 1.1;
            muzzleSprite.scale.set(ms, ms, 1);
          } else {
            muzzleSprite.material.opacity = 0;
          }
        }
      }

      if (this.magnetRing) {
        if (this.magnetTimer > 0) {
          this.magnetTimer -= dt;
          this.magnetRing.visible = true;
          const ms = Math.max(1.05, this.getRadius() * 1.18) * (1 + Math.sin(time * 8) * 0.06);
          this.magnetRing.scale.setScalar(ms);
          this.magnetRing.rotation.z += dt * 3.2;
        } else {
          this.magnetRing.visible = false;
        }
      }

      if (this.boostTimer > 0) {
        this.boostTimer -= dt;
      }

      if (this.drones.length > 0) {
        const wingSpan = Math.max(1.25, this.getRadius() + 0.85);
        for (let i = 0; i < this.drones.length; i++) {
          const d = this.drones[i];
          const side = i === 0 ? -1 : 1;
          d.position.set(side * wingSpan, 1.95 + Math.sin(time * 4.5 + i * Math.PI) * 0.18, 0.25);
          d.rotation.z = THREE.MathUtils.clamp(-this.vx * 0.02, -0.25, 0.25);
          if (d.userData.muzzleTimer > 0) {
            d.userData.muzzleTimer -= dt;
            d.userData.muzzleSprite.material.opacity = Math.max(0, (d.userData.muzzleTimer / 0.08) * 0.9);
          } else {
            d.userData.muzzleSprite.material.opacity = 0;
          }
        }
      }
    }

    getMuzzlePositions(outList) {
      outList.length = 0;
      const maxShooters = Math.min(this.visualUnits.length, 16);
      const step = this.visualUnits.length / Math.max(1, maxShooters);
      for (let k = 0; k < maxShooters; k++) {
        const u = this.visualUnits[Math.floor(k * step)];
        outList.push({
          x: this.x + u.position.x + 0.18,
          y: this.y + 0.74 + (this.skateMesh && this.skateMesh.visible ? 0.16 : 0),
          z: this.z + u.position.z + 0.78
        });
      }
    }

    dispose() {
      this.scene.remove(this.group);
    }
  }

  /**
   * 增益/削弱门 (rotation.y = Math.PI 确保文字朝向 -Z 相机正向显示不镜像)
   */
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
      if (global.THREE && THREE.sRGBEncoding) this.texture.encoding = THREE.sRGBEncoding;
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
        side: THREE.DoubleSide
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
      const C = DLY.CONFIG.COLORS;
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
          const w = DLY.CONFIG.WEAPONS[this.weaponId];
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
      DLY.Textures.drawGateTexture(this.canvas, this.ctx, {
        ...info,
        hasScrew: this.hasScrew,
        screwRatio: this.hasScrew ? this.hitAccum / this.hitsPerStep : 0
      });
      this.texture.needsUpdate = true;
    }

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
        this.refreshVisual();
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
    }
  }

  /**
   * 可破坏门：正面加装 rotation.y = Math.PI 面板确保数字绝不镜像
   */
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
      if (global.THREE && THREE.sRGBEncoding) this.texture.encoding = THREE.sRGBEncoding;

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
      DLY.Textures.createDoorTexture(this.canvas, this.ctx, this.kind, this.hp, this.maxHp);
      this.texture.needsUpdate = true;
    }

    takeDamage(dmg) {
      if (this.dead) return false;
      this.hp -= dmg;
      this.shakeTimer = 0.08;
      if (this.hp <= 0) {
        this.kill();
        return true;
      }
      this.refreshVisual();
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
    }
  }

  /**
   * 桥面可破坏/交互道具：统一 kill() 立即隐藏，weaponCrate 正面面板 rotation.y = Math.PI 绝不镜像
   */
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

      if (this.kind === 'oilBarrel') {
        const tex = DLY.Textures.createBarrelTexture();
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
        const tex = DLY.Textures.createIceTexture();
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
        const wcfg = DLY.CONFIG.WEAPONS[this.weaponId];
        const accent = wcfg ? wcfg.color : '#0BF8FE';
        const label =
          this.rewardType === 'weapon' && wcfg
            ? wcfg.name
            : this.rewardType === 'tank'
              ? '装甲坦克'
              : this.rewardType === 'drone'
                ? '战斗无人机'
                : '+火力强化';
        const crateTex = DLY.Assets && DLY.Assets.textures.prop_crate ? DLY.Assets.textures.prop_crate : null;
        const aspect = (DLY.Assets && DLY.Assets.aspects.prop_crate) || 1.47;
        const crateH = 1.18;
        const crateW = crateH * aspect;

        this.mainMat = new THREE.MeshBasicMaterial({
          map: crateTex,
          color: '#FFFFFF',
          transparent: true,
          alphaTest: 0.12,
          side: THREE.DoubleSide
        });
        const cratePlane = new THREE.Mesh(new THREE.PlaneGeometry(crateW, crateH), this.mainMat);
        cratePlane.position.set(0, crateH / 2, 0);
        cratePlane.rotation.y = Math.PI;
        if (!crateTex && global.THREE) {
          new THREE.TextureLoader().load('./assets/prop_crate.png', (t) => {
            if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
            this.mainMat.map = t;
            this.mainMat.needsUpdate = true;
          });
        }

        const labelTex = DLY.Textures.createCrateLabelTexture(label, accent);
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
        const tex = DLY.Textures.createCryoBarrelTexture();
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
        const labelTex = DLY.Textures.createCrateLabelTexture(`护盾 +${this.rewardValue || 3}`, '#0BF8FE');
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
        const labelTex = DLY.Textures.createCrateLabelTexture('空袭轰炸', '#FF7B00');
        const badge = new THREE.Mesh(
          new THREE.PlaneGeometry(1.38, 0.4),
          new THREE.MeshBasicMaterial({ map: labelTex, transparent: true })
        );
        badge.position.set(0, 1.65, 0);
        badge.rotation.y = Math.PI;
        this.group.add(createContactShadow(0.75), ped, beacon, radarRing, badge);
      } else if (this.kind === 'overdriveBox') {
        const crateTex = DLY.Assets && DLY.Assets.textures.prop_crate ? DLY.Assets.textures.prop_crate : null;
        const aspect = (DLY.Assets && DLY.Assets.aspects.prop_crate) || 1.47;
        const crateH = 1.15;
        const crateW = crateH * aspect;
        this.mainMat = new THREE.MeshBasicMaterial({
          map: crateTex,
          color: '#FFE066',
          transparent: true,
          alphaTest: 0.12,
          side: THREE.DoubleSide
        });
        const cratePlane = new THREE.Mesh(new THREE.PlaneGeometry(crateW, crateH), this.mainMat);
        cratePlane.position.set(0, crateH / 2, 0);
        cratePlane.rotation.y = Math.PI;
        if (!crateTex && global.THREE) {
          new THREE.TextureLoader().load('./assets/prop_crate.png', (t) => {
            if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
            this.mainMat.map = t;
            this.mainMat.needsUpdate = true;
          });
        }
        const labelTex = DLY.Textures.createCrateLabelTexture('狂暴空投', '#6CFD0F');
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
        const labelTex = DLY.Textures.createCrateLabelTexture('电磁震荡', '#B85CFF');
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
        const labelTex = DLY.Textures.createCrateLabelTexture('医疗增援', '#22FF88');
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
        const labelTex = DLY.Textures.createCrateLabelTexture('战地磁铁', '#E056FD');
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
        const labelTex = DLY.Textures.createCrateLabelTexture('黄金宝箱', '#FFD23F');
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
          side: THREE.DoubleSide
        });
        const pad = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.5), new THREE.MeshBasicMaterial({ color: '#102440', transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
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
          new THREE.MeshBasicMaterial({ color: '#111827', side: THREE.DoubleSide })
        );
        bg.position.set(0, 1.78, 0);
        bg.rotation.y = Math.PI;
        const fill = new THREE.Mesh(
          new THREE.PlaneGeometry(1.04, 0.09),
          new THREE.MeshBasicMaterial({ color: '#6CFD0F', side: THREE.DoubleSide })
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
      if (this.kind === 'rewardBubble' || this.kind === 'shieldPickup' || this.kind === 'empBomb' || this.kind === 'magnetCore') {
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
    }
  }

  /**
   * 僵尸与 BOSS：4 帧多姿势奔跑序列图动画 + 步距切帧 + 落脚扬尘 + 受击/冰冻反馈
   */
  class EnemyEntity {
    constructor(scene, typeId, x, z, hpScale = 1, customHp = null, isMiniBoss = false, speedScale = 1) {
      const spec = DLY.CONFIG.ENEMIES[typeId] || DLY.CONFIG.ENEMIES.LittleEnemy;
      this.scene = scene;
      this.typeId = typeId;
      this.isBoss = typeId === 'BOSSEnemy';
      this.isBomber = typeId === 'BomberEnemy';
      this.isMiniBoss = !!isMiniBoss;
      this.meteorCooldown = 5.2;
      this.x = x;
      this.y = 0;
      this.z = z;
      this.radius = this.isMiniBoss ? spec.radius * 1.45 : spec.radius;
      this.speed = spec.speed * (this.isMiniBoss ? 0.88 : 1.0) * (speedScale || 1);
      this.gold = this.isMiniBoss ? spec.gold * 4 : spec.gold;
      this.maxHp = customHp || Math.round(spec.hp * hpScale * (this.isMiniBoss ? 3.2 : 1));
      this.hp = this.maxHp;
      this.dead = false;

      this.baseScale = this.isMiniBoss ? 1.32 : 1.0;
      this.slowTimer = 0;
      this.slowFactor = 1;
      this.hurtFlashTimer = 0;
      this.stompCooldown = 2.6;
      this.summonCooldown = 4.5;
      this.summonWaveCount = 0;
      this.phase = Math.random() * Math.PI * 2;
      this.stridePhase = Math.floor(Math.random() * 4);
      this.lastFrameIdx = this.stridePhase % 4;
      this.yaw = 0;

      this.group = new THREE.Group();
      this.group.position.set(this.x, 0, this.z);
      this.group.scale.setScalar(this.baseScale);

      const geos = getSharedGeos();
      const sheetKey = this.isBoss ? 'zombie_boss_sheet' : this.isBomber ? 'zombie_bomber_sheet_v1' : typeId === 'PanHuEnemy' ? 'zombie_brute_sheet' : 'zombie_normal_sheet';
      const meta = (DLY.Assets && DLY.Assets.sheetMeta && DLY.Assets.sheetMeta[sheetKey]) || { frames: 4, aspect: 0.85 };
      this.frames = meta.frames || 4;
      this.spriteH = this.isBoss ? 4.45 : typeId === 'PanHuEnemy' ? 2.28 : this.isBomber ? 1.92 : 1.72;
      const spriteW = this.spriteH * meta.aspect;

      this.sheetTex = createSheetCloneTexture(sheetKey, this.frames);
      this.sheetTex.offset.x = (this.lastFrameIdx % this.frames) / this.frames;

      this.spriteMat = new THREE.MeshBasicMaterial({
        map: this.sheetTex,
        color: '#FFFFFF',
        transparent: true,
        alphaTest: 0.14,
        side: THREE.DoubleSide
      });

      this.spriteMesh = new THREE.Mesh(new THREE.PlaneGeometry(spriteW, this.spriteH), this.spriteMat);
      this.spriteMesh.position.set(0, this.spriteH / 2, 0);
      // 正面朝向 -Z 相机
      this.spriteMesh.rotation.y = Math.PI;

      this.shadow = createContactShadow(this.isBoss ? 1.85 : typeId === 'PanHuEnemy' ? 1.05 : 0.72);
      this.group.add(this.shadow, this.spriteMesh);

      if (this.isBomber) {
        this.volatileOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 10, 8),
          new THREE.MeshBasicMaterial({ color: '#A6FF00', transparent: true, opacity: 0.85 })
        );
        this.volatileOrb.position.set(0, this.spriteH + 0.15, 0);
        this.group.add(this.volatileOrb);
      }

      if (this.isBoss || this.isMiniBoss) {
        const ringMat = new THREE.MeshBasicMaterial({ color: this.isBoss ? '#FF2A55' : '#FF8A2B' });
        const dangerRing = new THREE.Mesh(geos.bossRing, ringMat);
        dangerRing.rotation.x = Math.PI / 2;
        dangerRing.position.y = 0.05;
        dangerRing.scale.setScalar(this.isBoss ? 2.5 : 1.55);
        this.dangerRing = dangerRing;
        this.dangerRingBase = this.isBoss ? 2.5 : 1.55;
        this.group.add(dangerRing);
      }

      if (!this.isBoss) {
        const barY = this.spriteH + 0.22;
        const barW = typeId === 'PanHuEnemy' ? 1.35 : 0.96;
        this.barHalfW = (barW - 0.06) / 2;
        this.hpBarBg = new THREE.Mesh(
          new THREE.PlaneGeometry(barW, 0.14),
          new THREE.MeshBasicMaterial({ color: '#111827', side: THREE.DoubleSide })
        );
        this.hpBarBg.position.set(0, barY, 0);
        this.hpBarBg.rotation.y = Math.PI;
        this.hpBarFill = new THREE.Mesh(
          new THREE.PlaneGeometry(barW - 0.06, 0.09),
          new THREE.MeshBasicMaterial({ color: this.isMiniBoss ? '#FF9E1B' : '#FF4E4E', side: THREE.DoubleSide })
        );
        this.hpBarFill.position.set(0, barY, -0.01);
        this.hpBarFill.rotation.y = Math.PI;
        this.hpBarBg.visible = this.isMiniBoss;
        this.hpBarFill.visible = this.isMiniBoss;
        this.group.add(this.hpBarBg, this.hpBarFill);
      }

      this.scene.add(this.group);
    }

    kill() {
      this.hp = 0;
      this.dead = true;
      this.group.visible = false;
    }

    takeDamage(dmg, slowFactor = 1, slowDuration = 0) {
      if (this.dead) return false;
      this.hp -= dmg;
      this.hurtFlashTimer = 0.09;
      if (slowDuration > 0 && slowFactor < 1) {
        this.slowFactor = Math.min(this.slowFactor, slowFactor);
        this.slowTimer = Math.max(this.slowTimer, slowDuration);
      }
      if (this.hpBarFill) {
        this.hpBarBg.visible = true;
        this.hpBarFill.visible = true;
        const r = Math.max(0.01, this.hp / Math.max(1, this.maxHp));
        this.hpBarFill.scale.x = r;
        this.hpBarFill.position.x = (1 - r) * (this.barHalfW || 0.45);
      }
      if (this.hp <= 0) {
        this.kill();
        return true;
      }
      return false;
    }

    update(dt, time, playerX, playerZ, halfWidth, vfx) {
      if (this.slowTimer > 0) {
        this.slowTimer -= dt;
        if (this.slowTimer <= 0) this.slowFactor = 1;
      }
      if (this.hurtFlashTimer > 0) {
        this.hurtFlashTimer -= dt;
        this.spriteMat.color.set('#FF9A9A');
        const sq = 1 + (this.hurtFlashTimer / 0.09) * 0.09;
        this.group.scale.set(this.baseScale * sq, this.baseScale * (2 - sq), this.baseScale * sq);
      } else if (this.slowTimer > 0) {
        this.spriteMat.color.set('#74D7FF');
        this.group.scale.setScalar(this.baseScale);
      } else {
        this.spriteMat.color.set('#FFFFFF');
        this.group.scale.setScalar(this.baseScale);
      }
      if (this.volatileOrb) {
        const vp = 0.88 + Math.sin(time * 12 + this.phase) * 0.22;
        this.volatileOrb.scale.setScalar(vp);
      }

      const distZ = this.z - playerZ;
      const activeMove = distZ < 52 && distZ > -4;

      if (activeMove) {
        const dz = playerZ - this.z;
        const dx = playerX - this.x;
        const len = Math.hypot(dx, dz) || 1;
        const stepDist = this.speed * this.slowFactor * dt;

        this.z += (dz / len) * stepDist;
        this.x += (dx / len) * stepDist * (this.isBoss ? 0.52 : 0.72);
        const lim = halfWidth - this.radius;
        this.x = Math.max(-lim, Math.min(lim, this.x));

        const framesPerMeter = this.isBoss ? 1.5 : this.typeId === 'PanHuEnemy' ? 1.75 : 2.3;
        this.stridePhase += stepDist * framesPerMeter;
        const frameIdx = Math.floor(this.stridePhase) % this.frames;
        if (frameIdx !== this.lastFrameIdx) {
          this.lastFrameIdx = frameIdx;
          this.sheetTex.offset.x = frameIdx / this.frames;
          if (vfx && (frameIdx === 0 || frameIdx === 2)) {
            const isHeavy = this.isBoss || this.isMiniBoss || this.typeId === 'PanHuEnemy';
            if (isHeavy || Math.random() < 0.45) {
              const footSide = frameIdx === 0 ? -0.22 : 0.22;
              vfx.dustPuff(this.x + footSide * this.baseScale, this.z, this.isBoss ? 1.7 : this.isMiniBoss ? 1.25 : 0.85);
            }
          }
        }

        const targetYaw = THREE.MathUtils.clamp(Math.atan2(-dx, -dz) * 0.45, -0.28, 0.28);
        this.yaw += (targetYaw - this.yaw) * Math.min(1, dt * 6);
        this.spriteMesh.scale.set(1, 1, 1);
        this.spriteMesh.position.y = this.spriteH / 2;
      } else {
        this.yaw += (0 - this.yaw) * Math.min(1, dt * 4);
        const breath = 1 + Math.sin(time * 2.6 + this.phase) * 0.015;
        this.spriteMesh.scale.set(1, breath, 1);
        this.spriteMesh.position.y = (this.spriteH * breath) / 2;
      }

      this.group.position.set(this.x, 0, this.z);
      this.group.rotation.y = this.yaw;

      if (this.dangerRing) {
        const pulse = (this.dangerRingBase || 2.2) * (1 + Math.sin(time * 5) * 0.08);
        this.dangerRing.scale.setScalar(pulse);
      }
    }

    dispose() {
      this.scene.remove(this.group);
      if (this.sheetTex) {
        if (this.sheetTex.userData.cancelReady) this.sheetTex.userData.cancelReady();
        this.sheetTex.dispose();
      }
    }
  }

  /**
   * 双层高亮流光子弹池
   */
  class BulletPool {
    constructor(scene) {
      this.scene = scene;
      const geos = getSharedGeos();
      const glowTex = DLY.Textures.createGlowSpriteTexture();

      this.pool = new DLY.ObjectPool(
        () => {
          const coreMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
          const sheathMat = new THREE.MeshBasicMaterial({ color: '#FFD23F', transparent: true, opacity: 0.65 });
          const mesh = new THREE.Mesh(geos.bulletCore, coreMat);
          const sheath = new THREE.Mesh(geos.bulletSheath, sheathMat);
          const halo = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: glowTex,
              color: '#FFD23F',
              transparent: true,
              opacity: 0.72,
              blending: THREE.AdditiveBlending,
              depthWrite: false
            })
          );
          halo.scale.set(0.65, 0.65, 1);
          mesh.add(sheath, halo);
          mesh.visible = false;
          this.scene.add(mesh);

          return {
            mesh,
            sheathMat,
            halo,
            x: 0,
            y: 0,
            z: 0,
            prevZ: 0,
            vx: 0,
            vz: 0,
            dmg: 10,
            life: 0,
            pierceLeft: 1,
            splashRadius: 0,
            slowFactor: 1,
            slowDuration: 0,
            chainCount: 0,
            chainRadius: 0,
            isTankShell: false,
            isDroneBolt: false,
            hitSet: new Set()
          };
        },
        (b) => {
          b.mesh.visible = false;
          b.hitSet.clear();
        }
      );
    }

    spawn(opts) {
      const b = this.pool.acquire();
      b.x = opts.x;
      b.y = opts.y;
      b.z = opts.z;
      b.prevZ = opts.z;
      b.vx = opts.vx || 0;
      b.vz = opts.vz || 44;
      b.dmg = opts.dmg || 10;
      b.life = opts.life || 1.25;
      b.pierceLeft = opts.pierce || 1;
      b.splashRadius = opts.splashRadius || 0;
      b.slowFactor = opts.slowFactor || 1;
      b.slowDuration = opts.slowDuration || 0;
      b.chainCount = opts.chainCount || 0;
      b.chainRadius = opts.chainRadius || 0;
      b.isTankShell = !!opts.isTankShell;
      b.isDroneBolt = !!opts.isDroneBolt;
      b.hitSet.clear();

      const col = opts.color || '#FFD23F';
      b.sheathMat.color.set(col);
      b.halo.material.color.set(col);
      const sc = b.isTankShell ? 2.2 : b.isDroneBolt ? 1.25 : 1.0;
      b.mesh.scale.set(sc, sc, b.isTankShell ? 1.6 : 1.0);
      b.mesh.position.set(b.x, b.y, b.z);
      b.mesh.visible = true;
      return b;
    }

    clear() {
      this.pool.clear();
    }
  }

  /**
   * 粒子、光晕冲击波与飞入小队的奖励能量球 (RewardBubbleFlyHigh)
   */
  class VFXSystem {
    constructor(scene) {
      this.scene = scene;
      const geos = getSharedGeos();
      const glowTex = DLY.Textures.createGlowSpriteTexture();

      this.particles = new DLY.ObjectPool(
        () => {
          const mat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 1 });
          const mesh = new THREE.Mesh(geos.particleSphere, mat);
          mesh.visible = false;
          this.scene.add(mesh);
          return { mesh, mat, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4, gravity: 16, scale: 1 };
        },
        (p) => {
          p.mesh.visible = false;
        }
      );

      this.glows = new DLY.ObjectPool(
        () => {
          const mat = new THREE.SpriteMaterial({
            map: glowTex,
            color: '#FFFFFF',
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          });
          const sprite = new THREE.Sprite(mat);
          sprite.visible = false;
          this.scene.add(sprite);
          return { sprite, mat, life: 0, maxLife: 0.28, startScale: 0.6, endScale: 2.8 };
        },
        (g) => {
          g.sprite.visible = false;
        }
      );

      this.rings = new DLY.ObjectPool(
        () => {
          const mat = new THREE.MeshBasicMaterial({ color: '#FF8A2B', transparent: true, opacity: 0.9, side: THREE.DoubleSide });
          const mesh = new THREE.Mesh(geos.ringGeo, mat);
          mesh.rotation.x = -Math.PI / 2;
          mesh.visible = false;
          this.scene.add(mesh);
          return { mesh, mat, life: 0, maxLife: 0.35, maxRadius: 4 };
        },
        (r) => {
          r.mesh.visible = false;
        }
      );

      this.orbs = new DLY.ObjectPool(
        () => {
          const mat = new THREE.MeshBasicMaterial({ color: '#0BF8FE' });
          const mesh = new THREE.Mesh(geos.orbSphere, mat);
          mesh.visible = false;
          this.scene.add(mesh);
          return {
            mesh,
            mat,
            sx: 0,
            sy: 0,
            sz: 0,
            t: 0,
            dur: 0.38,
            targetGetter: null,
            onArrive: null
          };
        },
        (o) => {
          o.mesh.visible = false;
          o.targetGetter = null;
          o.onArrive = null;
        }
      );

      this.blastDomes = new DLY.ObjectPool(
        () => {
          const mat = new THREE.MeshBasicMaterial({
            color: '#FF9E1B',
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          });
          const mesh = new THREE.Mesh(geos.blastDomeGeo, mat);
          mesh.visible = false;
          this.scene.add(mesh);
          return {
            mesh,
            mat,
            life: 0,
            maxLife: 0.4,
            startScale: 0.3,
            endScale: 3.5,
            cStart: new THREE.Color('#FFFFFF'),
            cEnd: new THREE.Color('#FF4E1B'),
            tmpColor: new THREE.Color()
          };
        },
        (d) => {
          d.mesh.visible = false;
        }
      );

      this.smokePuffs = new DLY.ObjectPool(
        () => {
          const mat = new THREE.MeshBasicMaterial({
            color: '#2A2F3A',
            transparent: true,
            opacity: 0.78,
            depthWrite: false
          });
          const mesh = new THREE.Mesh(geos.smokePuffGeo, mat);
          mesh.visible = false;
          this.scene.add(mesh);
          return {
            mesh,
            mat,
            x: 0,
            y: 0,
            z: 0,
            vx: 0,
            vy: 0,
            vz: 0,
            life: 0,
            maxLife: 0.75,
            startScale: 0.6,
            endScale: 2.2,
            cHot: new THREE.Color('#FF8A2B'),
            cMid: new THREE.Color('#D9381E'),
            cCool: new THREE.Color('#282C36'),
            tmpColor: new THREE.Color()
          };
        },
        (s) => {
          s.mesh.visible = false;
        }
      );

      const scorchTex = DLY.Textures.createBlastDecalTexture('scorch');
      const frostTex = DLY.Textures.createBlastDecalTexture('frost');
      this._decalTextures = { scorch: scorchTex, frost: frostTex };

      this.decals = new DLY.ObjectPool(
        () => {
          const mat = new THREE.MeshBasicMaterial({
            map: scorchTex,
            transparent: true,
            opacity: 0.9,
            depthWrite: false
          });
          const mesh = new THREE.Mesh(geos.decalCircleGeo, mat);
          mesh.rotation.x = -Math.PI / 2;
          mesh.visible = false;
          this.scene.add(mesh);
          return { mesh, mat, life: 0, maxLife: 2.8, radius: 3.0 };
        },
        (dc) => {
          dc.mesh.visible = false;
        }
      );

      const reticleTex = DLY.Textures.createTargetReticleTexture();
      this.reticles = new DLY.ObjectPool(
        () => {
          const mat = new THREE.MeshBasicMaterial({
            map: reticleTex,
            transparent: true,
            opacity: 0.95,
            depthWrite: false
          });
          const mesh = new THREE.Mesh(geos.decalCircleGeo, mat);
          mesh.rotation.x = -Math.PI / 2;
          mesh.visible = false;
          this.scene.add(mesh);
          return { mesh, mat, life: 0, maxLife: 0.6, baseRadius: 3.8 };
        },
        (rt) => {
          rt.mesh.visible = false;
        }
      );

      this.missiles = new DLY.ObjectPool(
        () => {
          const mat = new THREE.MeshBasicMaterial({ color: '#FF7B00' });
          const mesh = new THREE.Mesh(geos.missileGeo, mat);
          const trail = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: glowTex,
              color: '#FFD23F',
              transparent: true,
              opacity: 0.9,
              blending: THREE.AdditiveBlending,
              depthWrite: false
            })
          );
          trail.scale.set(1.8, 2.2, 1);
          trail.position.y = 0.8;
          mesh.add(trail);
          mesh.visible = false;
          this.scene.add(mesh);
          return { mesh, x: 0, z: 0, startY: 26, life: 0, maxLife: 0.4 };
        },
        (ms) => {
          ms.mesh.visible = false;
        }
      );

      this.lightningBolts = new DLY.ObjectPool(
        () => {
          const pts = [];
          for (let i = 0; i < 6; i++) pts.push(new THREE.Vector3());
          const geo = new THREE.BufferGeometry().setFromPoints(pts);
          const mat = new THREE.LineBasicMaterial({ color: '#4DE8FF', transparent: true, opacity: 0.95 });
          const line = new THREE.Line(geo, mat);
          line.visible = false;
          line.frustumCulled = false;
          this.scene.add(line);
          return { line, geo, mat, life: 0, maxLife: 0.16 };
        },
        (lt) => {
          lt.line.visible = false;
        }
      );
    }

    spawnLightning(x1, y1, z1, x2, y2, z2, color = '#4DE8FF', life = 0.16) {
      const lt = this.lightningBolts.acquire();
      lt.maxLife = life;
      lt.life = life;
      lt.mat.color.set(color);
      lt.mat.opacity = 0.96;
      const pos = lt.geo.attributes.position;
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        const jitter = i === 0 || i === 5 ? 0 : 0.38;
        pos.setXYZ(
          i,
          x1 + (x2 - x1) * t + (Math.random() - 0.5) * jitter,
          y1 + (y2 - y1) * t + (Math.random() - 0.5) * jitter * 0.6,
          z1 + (z2 - z1) * t + (Math.random() - 0.5) * jitter
        );
      }
      pos.needsUpdate = true;
      lt.line.visible = true;
    }

    spawnFlyingOrb(x, y, z, color, targetGetter, onArrive) {
      const o = this.orbs.acquire();
      o.sx = x;
      o.sy = y;
      o.sz = z;
      o.t = 0;
      o.dur = 0.38;
      o.targetGetter = targetGetter;
      o.onArrive = onArrive;
      o.mat.color.set(color || '#0BF8FE');
      o.mesh.position.set(x, y, z);
      o.mesh.visible = true;
    }

    dustPuff(x, z, scale = 1) {
      const n = 3 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++) {
        if (this.particles.active.length > 260) break;
        const p = this.particles.acquire();
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.9 + Math.random() * 1.4) * scale;
        p.x = x + (Math.random() - 0.5) * 0.22 * scale;
        p.y = 0.08;
        p.z = z + (Math.random() - 0.5) * 0.22 * scale;
        p.vx = Math.cos(ang) * spd;
        p.vy = (1.0 + Math.random() * 1.2) * scale;
        p.vz = Math.sin(ang) * spd - 0.6;
        p.maxLife = 0.25 + Math.random() * 0.17;
        p.life = p.maxLife;
        p.gravity = 5.5;
        p.scale = scale * (0.55 + Math.random() * 0.45);
        p.mat.color.set('#B8C7D9');
        p.mat.opacity = 0.62;
        p.mesh.position.set(p.x, p.y, p.z);
        p.mesh.scale.setScalar(p.scale);
        p.mesh.visible = true;
      }
    }

    burst(x, y, z, color, count = 10, speed = 7, scale = 1) {
      const g = this.glows.acquire();
      g.maxLife = 0.22;
      g.life = 0.22;
      g.startScale = 0.7 * scale;
      g.endScale = 2.4 * scale;
      g.mat.color.set(color || '#FFFFFF');
      g.mat.opacity = 0.85;
      g.sprite.position.set(x, y, z);
      g.sprite.scale.setScalar(g.startScale);
      g.sprite.visible = true;

      for (let i = 0; i < count; i++) {
        if (this.particles.active.length > 260) break;
        const p = this.particles.acquire();
        const angle = Math.random() * Math.PI * 2;
        const spd = speed * (0.4 + Math.random() * 0.8);
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = Math.cos(angle) * spd;
        p.vy = 2.5 + Math.random() * speed * 0.7;
        p.vz = Math.sin(angle) * spd;
        p.maxLife = 0.28 + Math.random() * 0.26;
        p.life = p.maxLife;
        p.gravity = 18;
        p.scale = scale * (0.65 + Math.random() * 0.55);
        p.mat.color.set(color || '#FFFFFF');
        p.mat.opacity = 1;
        p.mesh.position.set(x, y, z);
        p.mesh.scale.setScalar(p.scale);
        p.mesh.visible = true;
      }
    }

    shockwave(x, y, z, color = '#FF8A2B', maxRadius = 4.2, duration = 0.36) {
      const r = this.rings.acquire();
      r.maxLife = duration;
      r.life = duration;
      r.maxRadius = maxRadius;
      r.mat.color.set(color);
      r.mat.opacity = 0.92;
      r.mesh.position.set(x, y + 0.08, z);
      r.mesh.scale.setScalar(0.3);
      r.mesh.visible = true;
    }

    spawnAirstrikeTelegraph(x, z, delay = 0.45) {
      const d = Math.max(0.18, delay);
      const rt = this.reticles.acquire();
      rt.maxLife = d;
      rt.life = d;
      rt.baseRadius = 3.8;
      rt.mesh.position.set(x, 0.06, z);
      rt.mesh.scale.setScalar(rt.baseRadius);
      rt.mat.opacity = 0.92;
      rt.mesh.visible = true;

      const ms = this.missiles.acquire();
      ms.x = x;
      ms.z = z;
      ms.startY = 26;
      ms.maxLife = d;
      ms.life = d;
      ms.mesh.position.set(x, ms.startY, z);
      ms.mesh.visible = true;
    }

    explode(x, y, z, opts = {}) {
      const type = opts.type || 'fire';
      const scale = opts.scale || 1.0;
      const radius = opts.radius || 4.8;
      const isCryo = type === 'cryo';
      const isEmp = type === 'emp';

      // 1. 强闪白核 + 外层火球/冰穹/电磁膨胀壳
      const innerDome = this.blastDomes.acquire();
      innerDome.maxLife = 0.16;
      innerDome.life = 0.16;
      innerDome.startScale = 0.35 * scale;
      innerDome.endScale = 2.0 * scale;
      innerDome.cStart.set('#FFFFFF');
      innerDome.cEnd.set(isEmp ? '#4DE8FF' : isCryo ? '#B8F7FF' : '#FFE066');
      innerDome.mat.opacity = 0.95;
      innerDome.mesh.position.set(x, Math.max(0.35, y), z);
      innerDome.mesh.scale.setScalar(innerDome.startScale);
      innerDome.mesh.visible = true;

      const outerDome = this.blastDomes.acquire();
      outerDome.maxLife = 0.42;
      outerDome.life = 0.42;
      outerDome.startScale = 0.55 * scale;
      outerDome.endScale = Math.max(2.6, radius * 0.58) * scale;
      outerDome.cStart.set(isEmp ? '#B85CFF' : isCryo ? '#6EE7FF' : '#FFAE2B');
      outerDome.cEnd.set(isEmp ? '#0BF8FE' : isCryo ? '#1875AD' : '#FF2E1A');
      outerDome.mat.opacity = 0.82;
      outerDome.mesh.position.set(x, Math.max(0.35, y), z);
      outerDome.mesh.scale.setScalar(outerDome.startScale);
      outerDome.mesh.visible = true;

      // 2. 中心高能光晕闪光
      const g = this.glows.acquire();
      g.maxLife = 0.28;
      g.life = 0.28;
      g.startScale = 1.6 * scale;
      g.endScale = Math.max(4.8, radius * 1.15) * scale;
      g.mat.color.set(isEmp ? '#B85CFF' : isCryo ? '#9BF1FF' : '#FFD23F');
      g.mat.opacity = 0.96;
      g.sprite.position.set(x, Math.max(0.6, y + 0.3), z);
      g.sprite.scale.setScalar(g.startScale);
      g.sprite.visible = true;

      // 3. 双层贴地冲击波（快速亮环 + 外扩压力环）
      this.shockwave(x, 0.08, z, isEmp || isCryo ? '#FFFFFF' : '#FFE066', radius * 0.72, 0.28);
      this.shockwave(x, 0.06, z, isEmp ? '#B85CFF' : isCryo ? '#0BF8FE' : '#FF5A1F', radius * 1.15, 0.48);

      // 4. 地面残留焦痕 / 寒冰结晶贴花（rocket 小爆炸省略残留以保持桥面干净）
      if (type !== 'rocket') {
        const dc = this.decals.acquire();
        dc.maxLife = 2.8;
        dc.life = 2.8;
        dc.radius = Math.max(2.2, radius * 0.65);
        dc.mat.map = isCryo ? this._decalTextures.frost : this._decalTextures.scorch;
        dc.mat.needsUpdate = true;
        dc.mat.opacity = 0.88;
        dc.mesh.position.set(x, 0.04, z);
        dc.mesh.rotation.z = Math.random() * Math.PI * 2;
        dc.mesh.scale.setScalar(dc.radius);
        dc.mesh.visible = true;
      }

      // 5. 翻滚火烟云团 / 低温冰雾团
      const puffCount = type === 'boss' ? 12 : type === 'rocket' ? 5 : 9;
      for (let i = 0; i < puffCount; i++) {
        if (this.smokePuffs.active.length > 96) break;
        const sm = this.smokePuffs.acquire();
        const ang = (i / puffCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
        const dist = (0.35 + Math.random() * 1.1) * scale;
        sm.x = x + Math.cos(ang) * dist;
        sm.y = 0.35 + Math.random() * 0.45 * scale;
        sm.z = z + Math.sin(ang) * dist;
        sm.vx = Math.cos(ang) * (1.2 + Math.random() * 2.2) * scale;
        sm.vy = isCryo ? (0.8 + Math.random() * 1.4) * scale : (2.6 + Math.random() * 3.0) * scale;
        sm.vz = Math.sin(ang) * (1.2 + Math.random() * 2.2) * scale;
        sm.maxLife = 0.58 + Math.random() * 0.32;
        sm.life = sm.maxLife;
        sm.startScale = (0.75 + Math.random() * 0.4) * scale;
        sm.endScale = (2.1 + Math.random() * 0.9) * scale;
        if (isCryo) {
          sm.cHot.set('#E2FCFF');
          sm.cMid.set('#78E8FF');
          sm.cCool.set('#2B8BC9');
        } else if (type === 'boss') {
          sm.cHot.set('#FFE066');
          sm.cMid.set('#FF5E1A');
          sm.cCool.set('#282C36');
        } else {
          sm.cHot.set('#FFAE2B');
          sm.cMid.set('#DF3B19');
          sm.cCool.set('#252932');
        }
        sm.mat.opacity = 0.85;
        sm.mesh.position.set(sm.x, sm.y, sm.z);
        sm.mesh.scale.setScalar(sm.startScale);
        sm.mesh.visible = true;
      }

      // 6. 四散火花与碎片粒子
      const sparkCount = type === 'boss' ? 28 : type === 'rocket' ? 14 : 22;
      for (let i = 0; i < sparkCount; i++) {
        if (this.particles.active.length > 260) break;
        const p = this.particles.acquire();
        const ang = Math.random() * Math.PI * 2;
        const spd = (5.5 + Math.random() * 8.5) * scale;
        p.x = x;
        p.y = Math.max(0.3, y);
        p.z = z;
        p.vx = Math.cos(ang) * spd;
        p.vy = (3.5 + Math.random() * 7.5) * scale;
        p.vz = Math.sin(ang) * spd;
        p.maxLife = 0.32 + Math.random() * 0.28;
        p.life = p.maxLife;
        p.gravity = 22;
        p.scale = scale * (0.65 + Math.random() * 0.6);
        const col = isCryo
          ? i % 3 === 0 ? '#FFFFFF' : '#6EE7FF'
          : i % 4 === 0 ? '#323640' : i % 2 === 0 ? '#FFE066' : '#FF6B1A';
        p.mat.color.set(col);
        p.mat.opacity = 1;
        p.mesh.position.set(p.x, p.y, p.z);
        p.mesh.scale.setScalar(p.scale);
        p.mesh.visible = true;
      }
    }

    update(dt) {
      const pList = this.particles.active;
      for (let i = pList.length - 1; i >= 0; i--) {
        const p = pList[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.releaseAt(i);
          continue;
        }
        p.vy -= p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y < 0.08) {
          p.y = 0.08;
          p.vy *= -0.35;
        }
        const t = p.life / p.maxLife;
        p.mat.opacity = t;
        p.mesh.position.set(p.x, p.y, p.z);
        p.mesh.scale.setScalar(p.scale * t);
      }

      const gList = this.glows.active;
      for (let i = gList.length - 1; i >= 0; i--) {
        const g = gList[i];
        g.life -= dt;
        if (g.life <= 0) {
          this.glows.releaseAt(i);
          continue;
        }
        const p = 1 - g.life / g.maxLife;
        const sc = g.startScale + (g.endScale - g.startScale) * p;
        g.sprite.scale.setScalar(sc);
        g.mat.opacity = (1 - p) * 0.85;
      }

      const rList = this.rings.active;
      for (let i = rList.length - 1; i >= 0; i--) {
        const r = rList[i];
        r.life -= dt;
        if (r.life <= 0) {
          this.rings.releaseAt(i);
          continue;
        }
        const p = 1 - r.life / r.maxLife;
        const sc = 0.4 + p * r.maxRadius * 2;
        r.mesh.scale.setScalar(sc);
        r.mat.opacity = (1 - p) * 0.9;
      }

      const oList = this.orbs.active;
      for (let i = oList.length - 1; i >= 0; i--) {
        const o = oList[i];
        o.t += dt;
        const p = Math.min(1, o.t / o.dur);
        const target = o.targetGetter ? o.targetGetter() : { x: o.sx, y: o.sy, z: o.sz };
        const arcY = Math.sin(p * Math.PI) * 2.1;
        o.mesh.position.set(
          o.sx + (target.x - o.sx) * p,
          o.sy + (target.y - o.sy) * p + arcY,
          o.sz + (target.z - o.sz) * p
        );
        o.mesh.scale.setScalar(1 - p * 0.35);
        if (p >= 1) {
          const cb = o.onArrive;
          this.orbs.releaseAt(i);
          if (cb) cb();
        }
      }

      const dList = this.blastDomes.active;
      for (let i = dList.length - 1; i >= 0; i--) {
        const d = dList[i];
        d.life -= dt;
        if (d.life <= 0) {
          this.blastDomes.releaseAt(i);
          continue;
        }
        const p = 1 - d.life / d.maxLife;
        const ease = 1 - (1 - p) * (1 - p);
        const sc = d.startScale + (d.endScale - d.startScale) * ease;
        d.mesh.scale.setScalar(sc);
        d.tmpColor.copy(d.cStart).lerp(d.cEnd, p);
        d.mat.color.copy(d.tmpColor);
        d.mat.opacity = (1 - p) * 0.85;
      }

      const smList = this.smokePuffs.active;
      for (let i = smList.length - 1; i >= 0; i--) {
        const s = smList[i];
        s.life -= dt;
        if (s.life <= 0) {
          this.smokePuffs.releaseAt(i);
          continue;
        }
        const p = 1 - s.life / s.maxLife;
        s.vy -= 2.2 * dt;
        s.vx *= Math.max(0, 1 - dt * 2.2);
        s.vz *= Math.max(0, 1 - dt * 2.2);
        s.x += s.vx * dt;
        s.y = Math.max(0.25, s.y + s.vy * dt);
        s.z += s.vz * dt;
        s.mesh.position.set(s.x, s.y, s.z);
        const sc = s.startScale + (s.endScale - s.startScale) * Math.sqrt(p);
        s.mesh.scale.setScalar(sc);
        if (p < 0.35) {
          s.tmpColor.copy(s.cHot).lerp(s.cMid, p / 0.35);
        } else {
          s.tmpColor.copy(s.cMid).lerp(s.cCool, (p - 0.35) / 0.65);
        }
        s.mat.color.copy(s.tmpColor);
        s.mat.opacity = Math.max(0, (1 - p * p) * 0.82);
      }

      const dcList = this.decals.active;
      for (let i = dcList.length - 1; i >= 0; i--) {
        const dc = dcList[i];
        dc.life -= dt;
        if (dc.life <= 0) {
          this.decals.releaseAt(i);
          continue;
        }
        dc.mat.opacity = dc.life < 0.9 ? (dc.life / 0.9) * 0.88 : 0.88;
      }

      const rtList = this.reticles.active;
      for (let i = rtList.length - 1; i >= 0; i--) {
        const rt = rtList[i];
        rt.life -= dt;
        if (rt.life <= 0) {
          this.reticles.releaseAt(i);
          continue;
        }
        const p = 1 - rt.life / rt.maxLife;
        const pulse = 1 - p * 0.25 + Math.sin(p * 18) * 0.08;
        rt.mesh.scale.setScalar(rt.baseRadius * pulse);
        rt.mat.opacity = 0.45 + 0.5 * (1 - p);
      }

      const mList = this.missiles.active;
      for (let i = mList.length - 1; i >= 0; i--) {
        const ms = mList[i];
        ms.life -= dt;
        if (ms.life <= 0) {
          this.missiles.releaseAt(i);
          continue;
        }
        const p = 1 - ms.life / ms.maxLife;
        ms.mesh.position.set(ms.x, ms.startY * (1 - p) + 0.25, ms.z);
        ms.mesh.rotation.y += dt * 10;
      }

      const ltList = this.lightningBolts.active;
      for (let i = ltList.length - 1; i >= 0; i--) {
        const lt = ltList[i];
        lt.life -= dt;
        if (lt.life <= 0) {
          this.lightningBolts.releaseAt(i);
          continue;
        }
        lt.mat.opacity = (lt.life / lt.maxLife) * 0.96;
      }
    }

    clear() {
      this.particles.clear();
      this.glows.clear();
      this.rings.clear();
      this.orbs.clear();
      this.blastDomes.clear();
      this.smokePuffs.clear();
      this.decals.clear();
      this.reticles.clear();
      this.missiles.clear();
      this.lightningBolts.clear();
    }
  }

  DLY.PlayerGroupController = PlayerGroupController;
  DLY.BuffGate = BuffGate;
  DLY.DoorEntity = DoorEntity;
  DLY.BreakableProp = BreakableProp;
  DLY.EnemyEntity = EnemyEntity;
  DLY.BulletPool = BulletPool;
  DLY.VFXSystem = VFXSystem;
})(window);
