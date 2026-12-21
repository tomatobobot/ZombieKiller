import { ObjectPool } from '../core/runtime.js';
import { THREE } from '../engine/three.js';
import { getSharedGeos } from '../rendering/entity-resources.js';
import * as Textures from '../rendering/textures.js';
import { SHOT_STYLES } from '../data/skill-effects.js';
import { EffectBatches } from '../rendering/effect-batches.js';

class BulletPool {
  constructor(scene,skillArt,effects) {
    this.scene = scene;
    this.skillArt=skillArt;
    this.effects=effects || new EffectBatches(scene);
    const geos = getSharedGeos();
    const glowTex = Textures.createGlowSpriteTexture();

    this.pool = new ObjectPool(
      () => {
        const coreMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
        const sheathMat = new THREE.MeshBasicMaterial({ color: '#FFD23F', transparent: true, opacity: 0.65 });
        const mesh = new THREE.Group();
        const core = new THREE.Mesh(geos.bulletCore, coreMat);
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
        const element=skillArt.mesh();element.visible=false;
        mesh.add(core,sheath,halo,element);
        mesh.visible = false;
        this.effects.add(mesh);

        return {
          mesh,
          core,
          sheath,
          element,
          sheathMat,
          halo,
          x: 0,
          y: 0,
          z: 0,
          prevZ: 0,prevX:0,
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
    b.originZ = b.z = opts.z;
    b.prevZ = opts.z;
    b.prevX = opts.x;
    b.vx = opts.vx ?? 0;
    b.vz = opts.vz ?? 44;
    b.dmg = opts.dmg ?? 10;
    b.source=opts.source || null;b.critical=!!opts.critical;
    b.life = opts.life ?? 1.25;
    b.pierceLeft = opts.pierce ?? 1;
    b.splashRadius = opts.splashRadius ?? 0;
    b.slowFactor = opts.slowFactor ?? 1;
    b.slowDuration = opts.slowDuration ?? 0;
    b.chainCount = opts.chainCount ?? 0;
    b.chainRadius = opts.chainRadius ?? 0;
    b.isTankShell = !!opts.isTankShell;
    b.isDroneBolt = !!opts.isDroneBolt;
    b.counter=!!opts.counter;b.knockback=opts.knockback || 0;b.armorPierce=opts.armorPierce || 0;
    b.cold = !!opts.cold;
    b.fire = !!opts.fire;
    b.electric = !!opts.electric;
    b.shotStyle=Object.hasOwn(SHOT_STYLES,opts.shotStyle)?opts.shotStyle:null;
    b.hitSet.clear();

    const style=SHOT_STYLES[b.shotStyle];
    const col = style?.color || opts.color || '#FFD23F';
    b.sheathMat.color.set(col);
    b.halo.material.color.set(col);
    const sc = (b.isTankShell ? 2.2 : b.isDroneBolt ? 1.25 : 1.0)*(b.counter?1.16:1);
    // Dense fans need discrete points of light, especially with a tall atlas
    // sprite facing the camera. Reset every scale when recycling a bullet.
    const compact=!!opts.compact;
    b.mesh.scale.set(sc, sc, b.isTankShell ? 1.6 : compact?.62:1);
    b.halo.scale.setScalar(compact?.28:.65);
    b.halo.material.opacity=compact?.35:.72;
    b.mesh.position.set(b.x, b.y, b.z);
    b.mesh.visible = true;
    b.element.visible=!!style && this.skillArt.ready;
    b.core.visible=b.sheath.visible=b.halo.visible=!b.element.visible;
    b.core.material.color.set(style?col:'#FFFFFF');
    b.element.rotation.set(0,0,0);
    if(style) {
      b.element.geometry=this.skillArt.geometries[style.cell];
      const scale=(b.counter?1.16:1)/sc;
      b.element.scale.set(style.width*scale*(compact?.6:1),
        (compact?Math.min(.52,style.height*.5):style.height)*scale,1);
    }
    return b;
  }

  updateVisual(b,camera) {
    b.mesh.position.set(b.x,b.y,b.z);
    const style=SHOT_STYLES[b.shotStyle];
    b.element.visible=!!style && this.skillArt.ready;
    b.core.visible=b.sheath.visible=b.halo.visible=!b.element.visible;
    if(style && camera) {
      b.element.quaternion.copy(camera.quaternion);
      b.element.rotateZ(Math.atan2(b.vx,b.vz));
    }
  }
  syncVisual(camera) {for(const bullet of this.pool.active) this.updateVisual(bullet,camera);}

  clear() {
    this.pool.clear();
  }
}

export { BulletPool };
