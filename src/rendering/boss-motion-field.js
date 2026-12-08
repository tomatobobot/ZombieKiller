import {THREE} from '../engine/three.js';
import {BOSS_MOTION_FIELD} from '../data/boss-motion-field.js';

class BossMotionFields {
  constructor() {this.cache=new Map();}
  get(family) {
    if(!this.cache.has(family)) {
      const spec=BOSS_MOTION_FIELD[family],raw=atob(spec.data),bytes=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      const texture=new THREE.DataTexture(bytes,spec.grid,spec.height,THREE.RGFormat,THREE.UnsignedByteType);
      texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;texture.colorSpace=THREE.NoColorSpace;
      texture.needsUpdate=true;this.cache.set(family,{texture,spec});
    }
    return this.cache.get(family);
  }
  dispose() {for(const field of this.cache.values())field.texture.dispose();this.cache.clear();}
}
export {BossMotionFields};
