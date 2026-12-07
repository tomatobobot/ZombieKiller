import { ObjectPool } from '../core/runtime.js';
import { THREE } from '../engine/three.js';
import { getSharedGeos } from './entity-resources.js';
import * as Textures from './textures.js';
import { EffectBatches } from './effect-batches.js';

class VFXSystem {
  constructor(scene,effects) {
    this.scene = scene;
    this.effects=effects || new EffectBatches(scene);
    const geos = getSharedGeos();
    const glowTex = Textures.createGlowSpriteTexture();

    this.particles = new ObjectPool(
      () => {
        const mat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 1 });
        const mesh = new THREE.Mesh(geos.particleSphere, mat);
        mesh.visible = false;
        this.effects.add(mesh);
        return { mesh, mat, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4, gravity: 16, scale: 1 };
      },
      (p) => {
        p.mesh.visible = false;
      }
    );

    this.glows = new ObjectPool(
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
        this.effects.add(sprite);
        return { sprite, mat, life: 0, maxLife: 0.28, startScale: 0.6, endScale: 2.8 };
      },
      (g) => {
        g.sprite.visible = false;
      }
    );

    this.rings = new ObjectPool(
      () => {
        const mat = new THREE.MeshBasicMaterial({ color: '#FF8A2B', transparent: true, opacity: 0.9, side: THREE.DoubleSide,forceSinglePass:true });
        const mesh = new THREE.Mesh(geos.ringGeo, mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.visible = false;
        this.effects.add(mesh);
        return { mesh, mat, life: 0, maxLife: 0.35, maxRadius: 4 };
      },
      (r) => {
        r.mesh.visible = false;
      }
    );

    this.orbs = new ObjectPool(
      () => {
        const mat = new THREE.MeshBasicMaterial({ color: '#0BF8FE' });
        const mesh = new THREE.Mesh(geos.orbSphere, mat);
        mesh.visible = false;
        this.effects.add(mesh);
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

    this.blastDomes = new ObjectPool(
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
        this.effects.add(mesh);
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

    this.smokePuffs = new ObjectPool(
      () => {
        const mat = new THREE.MeshBasicMaterial({
          color: '#2A2F3A',
          transparent: true,
          opacity: 0.78,
          depthWrite: false
        });
        const mesh = new THREE.Mesh(geos.smokePuffGeo, mat);
        mesh.visible = false;
        this.effects.add(mesh);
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

    const scorchTex = Textures.createBlastDecalTexture('scorch');
    const frostTex = Textures.createBlastDecalTexture('frost');
    this._decalTextures = { scorch: scorchTex, frost: frostTex };

    this.decals = new ObjectPool(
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
        this.effects.add(mesh);
        return { mesh, mat, life: 0, maxLife: 2.8, radius: 3.0 };
      },
      (dc) => {
        dc.mesh.visible = false;
      }
    );

    const reticleTex = Textures.createTargetReticleTexture();
    this.reticles = new ObjectPool(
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
        this.effects.add(mesh);
        return { mesh, mat, life: 0, maxLife: 0.6, baseRadius: 3.8 };
      },
      (rt) => {
        rt.mesh.visible = false;
      }
    );

    this.missiles = new ObjectPool(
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
        this.effects.add(mesh);
        return { mesh, x: 0, z: 0, startY: 26, life: 0, maxLife: 0.4 };
      },
      (ms) => {
        ms.mesh.visible = false;
      }
    );

    this.lightningBolts = new ObjectPool(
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
      if (this.particles.active.length >= (this.quality?.particles || 260)) break;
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
    count = Math.ceil(count * (this.quality?.burstScale || 1));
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
      if (this.particles.active.length >= (this.quality?.particles || 260)) break;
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
      if (this.particles.active.length >= (this.quality?.particles || 260)) break;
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

export { VFXSystem };
