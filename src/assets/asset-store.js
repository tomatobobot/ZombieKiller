import { THREE } from '../engine/three.js';
import { ASSET_MANIFEST,ASSET_CIPHER_KEY } from './manifest.js';
import { ProtectedTextureLoader } from './protected-texture-loader.js';
/** Shared source textures. Level-owned clones must unsubscribe before disposal. */
class AssetStore {
  constructor({ manifest = ASSET_MANIFEST, loader } = {}) {
    this.manifest = manifest;
    this.loader = loader;
    this.textures = {};
    this.aspects = {};
    this.sheetMeta = {};
    this.loadedKeys = {};
    this.errors = {};
    this.status = 'idle';
    this.revision=0;
    this.ready = false;
    this.bossImg = null;
    this.listeners = new Map();
    this.preloadPromise = null;
    for (const [key, spec] of Object.entries(manifest)) {
      if (spec.aspect) this.aspects[key] = spec.aspect;
      if (spec.sheet) this.sheetMeta[key] = { ...spec.sheet };
    }
  }
  onTextureReady(key, callback) {
    if (!Object.hasOwn(this.manifest, key)) throw new Error(`Unknown asset: ${key}`);
    if (this.loadedKeys[key]) {
      callback(this.textures[key]);
      return () => {};
    }
    if (this.errors[key]) return () => {};
    if (!this.listeners.has(key)) this.listeners.set(key, new Set());
    const callbacks = this.listeners.get(key);
    callbacks.add(callback);
    return () => {
      callbacks.delete(callback);
      if (callbacks.size === 0) this.listeners.delete(key);
    };
  }
  preload() {
    if (this.preloadPromise) return this.preloadPromise;
    this.status = 'loading';
    const loader = this.loader || new THREE.TextureLoader();
    const protectedLoader=new ProtectedTextureLoader({key:ASSET_CIPHER_KEY});
    const tasks = Object.entries(this.manifest).map(([key, spec]) => new Promise((resolve) => {
      const fail = (error) => {
        this.revision++;
        this.errors[key] = error || new Error(`Could not load ${key}`);
        this.listeners.delete(key);
        resolve({ key, status: 'rejected', reason: this.errors[key] });
      };
      try {
        const source=spec.sealed?protectedLoader:loader;
        source.load(spec.sealed?spec:spec.url, (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = 8;
          texture.needsUpdate = true;
          this.textures[key] = texture;
          this.loadedKeys[key] = true;
          this.revision++;
          const image = texture.image;
          if (image?.width && image?.height) {
            this.aspects[key] = image.width / image.height;
            if (this.sheetMeta[key]) this.sheetMeta[key].aspect = image.width / this.sheetMeta[key].frames / image.height;
          }
          if (key === 'zombie_boss') this.bossImg = image;
          const callbacks = this.listeners.get(key);
          this.listeners.delete(key);
          // One subscriber cannot prevent other objects or preload from completing.
          for (const callback of callbacks || []) {
            try { callback(texture); } catch (error) { console.error(`Asset subscriber failed: ${key}`, error); }
          }
          resolve({ key, status: 'fulfilled' });
        }, undefined, fail);
      } catch (error) { fail(error); }
    }));
    this.preloadPromise = Promise.all(tasks).then((results) => {
      this.ready = Object.keys(this.errors).length === 0;
      this.status = this.ready ? 'ready' : 'error';
      return results;
    });
    return this.preloadPromise;
  }
}

const Assets = new AssetStore();
const preloadGameAssets = () => Assets.preload();

export { AssetStore, Assets, preloadGameAssets };
