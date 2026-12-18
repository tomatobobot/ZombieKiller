import { ObjectPool } from '../core/runtime.js';
import { THREE } from '../engine/three.js';
import { getSharedGeos } from './entity-resources.js';
import * as Textures from './textures.js';
import { EffectBatches } from './effect-batches.js';

const BLAST_PALETTES = {
  emp: { innerEnd: '#4DE8FF', outerStart: '#B85CFF', outerEnd: '#0BF8FE', glow: '#B85CFF', ringA: '#FFFFFF', ringB: '#B85CFF', smoke: ['#FFAE2B', '#DF3B19', '#252932'] },
  cryo: { innerEnd: '#B8F7FF', outerStart: '#6EE7FF', outerEnd: '#1875AD', glow: '#9BF1FF', ringA: '#FFFFFF', ringB: '#0BF8FE', smoke: ['#E2FCFF', '#78E8FF', '#2B8BC9'] },
  boss: { innerEnd: '#FFE066', outerStart: '#FFAE2B', outerEnd: '#FF2E1A', glow: '#FFD23F', ringA: '#FFE066', ringB: '#FF5A1F', smoke: ['#FFE066', '#FF5E1A', '#282C36'] },
  fire: { innerEnd: '#FFE066', outerStart: '#FFAE2B', outerEnd: '#FF2E1A', glow: '#FFD23F', ringA: '#FFE066', ringB: '#FF5A1F', smoke: ['#FFAE2B', '#DF3B19', '#252932'] }
};

class VFXSystem {
  constructor(scene, effects) {
    this.scene = scene;
    this.effects = effects || new EffectBatches(scene);
    const geos = getSharedGeos();
    const glowTex = Textures.createGlowSpriteTexture();
    const scorchTex = Textures.createBlastDecalTexture('scorch');
    const frostTex = Textures.createBlastDecalTexture('frost');
    const reticleTex = Textures.createTargetReticleTexture();
    this._decalTextures = { scorch: scorchTex, frost: frostTex };
    this._pools = [];

    const addPool = (name, create, step, reset) => {
      const pool = new ObjectPool(create, reset || (item => { (item.mesh || item.sprite || item.line).visible = false; }));
      this[name] = pool;
      this._pools.push({ pool, step });
      return pool;
    };
    const mkMesh = (geo, matOpts, flat = false) => {
      const mat = new THREE.MeshBasicMaterial(matOpts);
      const mesh = new THREE.Mesh(geo, mat);
      if (flat) mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.effects.add(mesh);
      return { mesh, mat };
    };

    addPool('particles',
      () => ({ ...mkMesh(geos.particleSphere, { color: '#FFFFFF', transparent: true, opacity: 1 }), x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4, gravity: 16, scale: 1 }),
      (p, dt) => {
        p.vy -= p.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.08) { p.y = 0.08; p.vy *= -0.35; }
        const t = p.life / p.maxLife;
        p.mat.opacity = t; p.mesh.position.set(p.x, p.y, p.z); p.mesh.scale.setScalar(p.scale * t);
      }
    );

    addPool('glows',
      () => {
        const mat = new THREE.SpriteMaterial({ map: glowTex, color: '#FFFFFF', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
        const sprite = new THREE.Sprite(mat); sprite.visible = false; this.effects.add(sprite);
        return { sprite, mat, life: 0, maxLife: 0.28, startScale: 0.6, endScale: 2.8 };
      },
      (g) => {
        const p = 1 - g.life / g.maxLife;
        g.sprite.scale.setScalar(g.startScale + (g.endScale - g.startScale) * p);
        g.mat.opacity = (1 - p) * 0.85;
      }
    );

    addPool('rings',
      () => ({ ...mkMesh(geos.ringGeo, { color: '#FF8A2B', transparent: true, opacity: 0.9, side: THREE.DoubleSide, forceSinglePass: true }, true), life: 0, maxLife: 0.35, maxRadius: 4 }),
      (r) => {
        const p = 1 - r.life / r.maxLife;
        r.mesh.scale.setScalar(0.4 + p * r.maxRadius * 2);
        r.mat.opacity = (1 - p) * 0.9;
      }
    );

    this.orbs = new ObjectPool(
      () => ({ ...mkMesh(geos.orbSphere, { color: '#0BF8FE' }), sx: 0, sy: 0, sz: 0, t: 0, dur: 0.38, targetGetter: null, onArrive: null }),
      o => { o.mesh.visible = false; o.targetGetter = null; o.onArrive = null; }
    );

    addPool('blastDomes',
      () => ({
        ...mkMesh(geos.blastDomeGeo, { color: '#FF9E1B', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
        life: 0, maxLife: 0.4, startScale: 0.3, endScale: 3.5,
        cStart: new THREE.Color('#FFFFFF'), cEnd: new THREE.Color('#FF4E1B'), tmpColor: new THREE.Color()
      }),
      (d) => {
        const p = 1 - d.life / d.maxLife, ease = 1 - (1 - p) * (1 - p);
        d.mesh.scale.setScalar(d.startScale + (d.endScale - d.startScale) * ease);
        d.tmpColor.copy(d.cStart).lerp(d.cEnd, p); d.mat.color.copy(d.tmpColor);
        d.mat.opacity = (1 - p) * 0.85;
      }
    );

    addPool('smokePuffs',
      () => ({
        ...mkMesh(geos.smokePuffGeo, { color: '#2A2F3A', transparent: true, opacity: 0.78, depthWrite: false }),
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.75, startScale: 0.6, endScale: 2.2,
        cHot: new THREE.Color('#FF8A2B'), cMid: new THREE.Color('#D9381E'), cCool: new THREE.Color('#282C36'), tmpColor: new THREE.Color()
      }),
      (s, dt) => {
        const p = 1 - s.life / s.maxLife, drag = Math.max(0, 1 - dt * 2.2);
        s.vy -= 2.2 * dt; s.vx *= drag; s.vz *= drag;
        s.x += s.vx * dt; s.y = Math.max(0.25, s.y + s.vy * dt); s.z += s.vz * dt;
        s.mesh.position.set(s.x, s.y, s.z);
        s.mesh.scale.setScalar(s.startScale + (s.endScale - s.startScale) * Math.sqrt(p));
        if (p < 0.35) s.tmpColor.copy(s.cHot).lerp(s.cMid, p / 0.35);
        else s.tmpColor.copy(s.cMid).lerp(s.cCool, (p - 0.35) / 0.65);
        s.mat.color.copy(s.tmpColor);
        s.mat.opacity = Math.max(0, (1 - p * p) * 0.82);
      }
    );

    addPool('decals',
      () => ({ ...mkMesh(geos.decalCircleGeo, { map: scorchTex, transparent: true, opacity: 0.9, depthWrite: false }, true), life: 0, maxLife: 2.8, radius: 3.0 }),
      (dc) => { dc.mat.opacity = dc.life < 0.9 ? (dc.life / 0.9) * 0.88 : 0.88; }
    );

    addPool('reticles',
      () => ({ ...mkMesh(geos.decalCircleGeo, { map: reticleTex, transparent: true, opacity: 0.95, depthWrite: false }, true), life: 0, maxLife: 0.6, baseRadius: 3.8 }),
      (rt) => {
        const p = 1 - rt.life / rt.maxLife;
        if(rt.fixedRadius) {
          rt.mat.opacity = .8 + .18 * Math.sin(p * 24);
        } else {
          rt.mesh.scale.setScalar(rt.baseRadius * (1 - p * 0.25 + Math.sin(p * 18) * 0.08));
          rt.mat.opacity = 0.45 + 0.5 * (1 - p);
        }
      }
    );

    addPool('missiles',
      () => {
        const { mesh } = mkMesh(geos.missileGeo, { color: '#FF7B00' });
        const trail = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#FFD23F', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
        trail.scale.set(1.8, 2.2, 1); trail.position.y = 0.8; mesh.add(trail);
        return { mesh, x: 0, z: 0, startY: 26, life: 0, maxLife: 0.4 };
      },
      (ms, dt) => {
        const p = 1 - ms.life / ms.maxLife;
        ms.mesh.position.set(ms.x, ms.startY * (1 - p) + 0.25, ms.z);
        ms.mesh.rotation.y += dt * 10;
      }
    );

    addPool('lightningBolts',
      () => {
        const geo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 6 }, () => new THREE.Vector3()));
        const mat = new THREE.LineBasicMaterial({ color: '#4DE8FF', transparent: true, opacity: 0.95 });
        const line = new THREE.Line(geo, mat); line.visible = false; line.frustumCulled = false;
        this.scene.add(line);
        return { line, geo, mat, life: 0, maxLife: 0.16 };
      },
      (lt) => { lt.mat.opacity = (lt.life / lt.maxLife) * 0.96; }
    );
  }

  _spawnGlow(x, y, z, color, life, startScale, endScale, opacity) {
    const g = this.glows.acquire();
    g.maxLife = g.life = life; g.startScale = startScale; g.endScale = endScale;
    g.mat.color.set(color); g.mat.opacity = opacity;
    g.sprite.position.set(x, y, z); g.sprite.scale.setScalar(startScale); g.sprite.visible = true;
  }

  _spawnDome(x, y, z, life, startScale, endScale, cStart, cEnd, opacity) {
    const d = this.blastDomes.acquire();
    d.maxLife = d.life = life; d.startScale = startScale; d.endScale = endScale;
    d.cStart.set(cStart); d.cEnd.set(cEnd); d.mat.opacity = opacity;
    d.mesh.position.set(x, y, z); d.mesh.scale.setScalar(startScale); d.mesh.visible = true;
  }

  _spawnParticle(x, y, z, vx, vy, vz, life, gravity, scale, color, opacity = 1) {
    if (this.particles.active.length >= (this.quality?.particles || 260)) return false;
    const p = this.particles.acquire();
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.maxLife = p.life = life; p.gravity = gravity; p.scale = scale;
    p.mat.color.set(color); p.mat.opacity = opacity;
    p.mesh.position.set(x, y, z); p.mesh.scale.setScalar(scale); p.mesh.visible = true;
    return true;
  }

  spawnLightning(x1, y1, z1, x2, y2, z2, color = '#4DE8FF', life = 0.16) {
    const lt = this.lightningBolts.acquire();
    lt.maxLife = lt.life = life; lt.mat.color.set(color); lt.mat.opacity = 0.96;
    const pos = lt.geo.attributes.position;
    for (let i = 0; i < 6; i++) {
      const t = i / 5, j = i === 0 || i === 5 ? 0 : 0.38;
      pos.setXYZ(i, x1 + (x2 - x1) * t + (Math.random() - 0.5) * j, y1 + (y2 - y1) * t + (Math.random() - 0.5) * j * 0.6, z1 + (z2 - z1) * t + (Math.random() - 0.5) * j);
    }
    pos.needsUpdate = true; lt.line.visible = true;
  }

  spawnFlyingOrb(x, y, z, color, targetGetter, onArrive) {
    const o = this.orbs.acquire();
    o.sx = x; o.sy = y; o.sz = z; o.t = 0; o.dur = 0.38; o.targetGetter = targetGetter; o.onArrive = onArrive;
    o.mat.color.set(color || '#0BF8FE'); o.mesh.position.set(x, y, z); o.mesh.visible = true;
  }

  dustPuff(x, z, scale = 1) {
    const n = 3 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2, spd = (0.9 + Math.random() * 1.4) * scale;
      if (!this._spawnParticle(
        x + (Math.random() - 0.5) * 0.22 * scale, 0.08, z + (Math.random() - 0.5) * 0.22 * scale,
        Math.cos(ang) * spd, (1.0 + Math.random() * 1.2) * scale, Math.sin(ang) * spd - 0.6,
        0.25 + Math.random() * 0.17, 5.5, scale * (0.55 + Math.random() * 0.45), '#B8C7D9', 0.62
      )) break;
    }
  }

  burst(x, y, z, color, count = 10, speed = 7, scale = 1) {
    count = Math.ceil(count * (this.quality?.burstScale || 1));
    const col = color || '#FFFFFF';
    this._spawnGlow(x, y, z, col, 0.22, 0.7 * scale, 2.4 * scale, 0.85);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2, spd = speed * (0.4 + Math.random() * 0.8);
      if (!this._spawnParticle(x, y, z, Math.cos(ang) * spd, 2.5 + Math.random() * speed * 0.7, Math.sin(ang) * spd,
        0.28 + Math.random() * 0.26, 18, scale * (0.65 + Math.random() * 0.55), col)) break;
    }
  }

  shockwave(x, y, z, color = '#FF8A2B', maxRadius = 4.2, duration = 0.36) {
    const r = this.rings.acquire();
    r.maxLife = r.life = duration; r.maxRadius = maxRadius;
    r.mat.color.set(color); r.mat.opacity = 0.92;
    r.mesh.position.set(x, y + 0.08, z); r.mesh.scale.setScalar(0.3); r.mesh.visible = true;
  }

  spawnAirstrikeTelegraph(x, z, delay = 0.45, dangerRadius = 0) {
    const d = Math.max(0.18, delay);
    const rt = this.reticles.acquire();
    rt.maxLife = rt.life = d;
    rt.fixedRadius = dangerRadius > 0;
    rt.baseRadius = rt.fixedRadius ? dangerRadius / Textures.TARGET_RING_RATIO : 3.8;
    rt.mesh.position.set(x, 0.06, z); rt.mesh.scale.setScalar(rt.baseRadius); rt.mat.opacity = 0.92; rt.mesh.visible = true;
    const ms = this.missiles.acquire();
    ms.x = x; ms.z = z; ms.startY = 26; ms.maxLife = ms.life = d;
    ms.mesh.position.set(x, 26, z); ms.mesh.visible = true;
  }

  explode(x, y, z, opts = {}) {
    const type = opts.type || 'fire', scale = opts.scale || 1.0, radius = opts.radius || 4.8;
    const isCryo = type === 'cryo', pal = BLAST_PALETTES[type] || BLAST_PALETTES.fire;
    const domeY = Math.max(0.35, y);

    this._spawnDome(x, domeY, z, 0.16, 0.35 * scale, 2.0 * scale, '#FFFFFF', pal.innerEnd, 0.95);
    this._spawnDome(x, domeY, z, 0.42, 0.55 * scale, Math.max(2.6, radius * 0.58) * scale, pal.outerStart, pal.outerEnd, 0.82);
    this._spawnGlow(x, Math.max(0.6, y + 0.3), z, pal.glow, 0.28, 1.6 * scale, Math.max(4.8, radius * 1.15) * scale, 0.96);
    this.shockwave(x, 0.08, z, pal.ringA, radius * 0.72, 0.28);
    this.shockwave(x, 0.06, z, pal.ringB, radius * 1.15, 0.48);

    if (type !== 'rocket') {
      const dc = this.decals.acquire();
      dc.maxLife = dc.life = 2.8; dc.radius = Math.max(2.2, radius * 0.65);
      const tex = isCryo ? this._decalTextures.frost : this._decalTextures.scorch;
      if (dc.mat.map !== tex) { dc.mat.map = tex; dc.mat.needsUpdate = true; }
      dc.mat.opacity = 0.88; dc.mesh.position.set(x, 0.04, z);
      dc.mesh.rotation.z = Math.random() * Math.PI * 2; dc.mesh.scale.setScalar(dc.radius); dc.mesh.visible = true;
    }

    const puffCount = type === 'boss' ? 12 : type === 'rocket' ? 5 : 9;
    for (let i = 0; i < puffCount && this.smokePuffs.active.length <= 96; i++) {
      const sm = this.smokePuffs.acquire();
      const ang = (i / puffCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.5, dist = (0.35 + Math.random() * 1.1) * scale;
      sm.x = x + Math.cos(ang) * dist; sm.y = 0.35 + Math.random() * 0.45 * scale; sm.z = z + Math.sin(ang) * dist;
      sm.vx = Math.cos(ang) * (1.2 + Math.random() * 2.2) * scale;
      sm.vy = (isCryo ? 0.8 + Math.random() * 1.4 : 2.6 + Math.random() * 3.0) * scale;
      sm.vz = Math.sin(ang) * (1.2 + Math.random() * 2.2) * scale;
      sm.maxLife = sm.life = 0.58 + Math.random() * 0.32;
      sm.startScale = (0.75 + Math.random() * 0.4) * scale; sm.endScale = (2.1 + Math.random() * 0.9) * scale;
      sm.cHot.set(pal.smoke[0]); sm.cMid.set(pal.smoke[1]); sm.cCool.set(pal.smoke[2]);
      sm.mat.opacity = 0.85; sm.mesh.position.set(sm.x, sm.y, sm.z); sm.mesh.scale.setScalar(sm.startScale); sm.mesh.visible = true;
    }

    const sparkCount = type === 'boss' ? 28 : type === 'rocket' ? 14 : 22;
    for (let i = 0; i < sparkCount; i++) {
      const ang = Math.random() * Math.PI * 2, spd = (5.5 + Math.random() * 8.5) * scale;
      const col = isCryo ? (i % 3 === 0 ? '#FFFFFF' : '#6EE7FF') : (i % 4 === 0 ? '#323640' : i % 2 === 0 ? '#FFE066' : '#FF6B1A');
      if (!this._spawnParticle(x, Math.max(0.3, y), z, Math.cos(ang) * spd, (3.5 + Math.random() * 7.5) * scale, Math.sin(ang) * spd,
        0.32 + Math.random() * 0.28, 22, scale * (0.65 + Math.random() * 0.6), col)) break;
    }
  }

  update(dt) {
    for (const { pool, step } of this._pools) {
      const list = pool.active;
      for (let i = list.length - 1; i >= 0; i--) {
        const item = list[i];
        item.life -= dt;
        if (item.life <= 0) { pool.releaseAt(i); continue; }
        step(item, dt);
      }
    }
    const oList = this.orbs.active;
    for (let i = oList.length - 1; i >= 0; i--) {
      const o = oList[i];
      o.t += dt;
      const p = Math.min(1, o.t / o.dur);
      const target = o.targetGetter ? o.targetGetter() : { x: o.sx, y: o.sy, z: o.sz };
      o.mesh.position.set(o.sx + (target.x - o.sx) * p, o.sy + (target.y - o.sy) * p + Math.sin(p * Math.PI) * 2.1, o.sz + (target.z - o.sz) * p);
      o.mesh.scale.setScalar(1 - p * 0.35);
      if (p >= 1) { const cb = o.onArrive; this.orbs.releaseAt(i); if (cb) cb(); }
    }
  }

  clear() {
    for (const { pool } of this._pools) pool.clear();
    this.orbs.clear();
  }
}

export { VFXSystem };
