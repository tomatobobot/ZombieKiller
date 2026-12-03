import { Assets } from '../assets/asset-store.js';
import { CONFIG } from '../data/config.js';

import { THREE } from '../engine/three.js';

import { getSharedGeos, createContactShadow } from './entity-resources.js';
import * as Textures from './textures.js';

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
  const cfg = CONFIG.WEAPONS[weaponId] || CONFIG.WEAPONS.PuTongiNanAK;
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

  const aspect = (Assets && Assets.aspects && Assets.aspects.tank_support) || (414 / 512);
  const tankH = 2.75;
  const tankW = tankH * aspect;
  const tiltX = -0.38;

  const mat = new THREE.MeshBasicMaterial({
    map: (Assets && Assets.textures && Assets.textures.tank_support) || null,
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

  const glowTex = Textures.createGlowSpriteTexture();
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

  const cancelReady = Assets.onTextureReady('tank_support', (tex) => {
      mat.map = tex;
      mat.needsUpdate = true;
      if (tex.image && tex.image.width && tex.image.height) {
        const realAspect = tex.image.width / tex.image.height;
        const newW = tankH * realAspect;
        tankPlane.geometry.dispose();
        tankPlane.geometry = new THREE.PlaneGeometry(newW, tankH);
      }
  });

  group.userData = {
    dispose: cancelReady,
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

  const glowTex = Textures.createGlowSpriteTexture();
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

export { createWeaponAssembly, createSoldierMesh, createTankMesh, createDroneMesh, createBulldozerMesh, createSkateboardMesh };
