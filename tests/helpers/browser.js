import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { THREE } from '../../src/engine/three.js';

const root = new URL('../../', import.meta.url);
const gradient = { addColorStop() {} };
const context = new Proxy({}, {
  get: (_, key) => key === 'measureText' ? text => ({ width: text.length * 10 }) : String(key).startsWith('create') ? () => gradient : () => {}
});

class FakeTarget {
  constructor() {
    this.listeners = new Map();
    this.width = this.clientWidth = 800;
    this.height = this.clientHeight = 600;
    this.style = { setProperty() {} };
    this.dataset = {};
    this.classes = new Set();
    this.classList = {
      add: name => this.classes.add(name),
      remove: name => this.classes.delete(name),
      contains: name => this.classes.has(name),
      toggle: (name, force) => force ? this.classes.add(name) : this.classes.delete(name)
    };
  }
  addEventListener(event, listener) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(listener);
  }
  removeEventListener(event, listener) { this.listeners.get(event)?.delete(listener); }
  dispatch(event, payload) { for (const listener of this.listeners.get(event) || []) listener(payload); }
  click() {if(!this.disabled) this.dispatch('click',{stopPropagation(){},preventDefault(){}});}
  appendChild() {}
  querySelectorAll() { return []; }
  getContext() { return context; }
}

function installBrowser() {
  const nodes = new Map();
  const target = new FakeTarget();
  const storage = new Map();
  globalThis.document = {
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, new FakeTarget());
      return nodes.get(id);
    },
    createElement: () => new FakeTarget()
  };
  globalThis.innerWidth = 800;
  globalThis.innerHeight = 600;
  globalThis.devicePixelRatio = 1;
  globalThis.localStorage = {
    getItem: key => storage.get(key) || null,
    setItem: (key, value) => storage.set(key, value)
  };
  globalThis.addEventListener = target.addEventListener.bind(target);
  globalThis.removeEventListener = target.removeEventListener.bind(target);
  const frames = new Map();
  let frameId = 0;
  globalThis.requestAnimationFrame = callback => { frames.set(++frameId, callback); return frameId; };
  globalThis.cancelAnimationFrame = id => frames.delete(id);
  THREE.WebGLRenderer = class {
    constructor(options) { this.options=options;this.shadowMap = {}; this.disposed = false; }
    setPixelRatio() {} setSize() {}
    render(scene,camera) {scene.onBeforeRender(this,scene,camera,null);scene.onAfterRender(this,scene,camera);}
    dispose() { this.disposed = true; }
  };
  THREE.PMREMGenerator = null;
  THREE.TextureLoader = class {
    load(url, done, progress, fail) {
      try {
        const data = fs.readFileSync(fileURLToPath(new URL(url, root)));
        const texture = new THREE.Texture({ width: data.readUInt32BE(16), height: data.readUInt32BE(20) });
        if (done) done(texture);
        return texture;
      } catch (error) { if (fail) fail(error); else throw error; }
    }
  };
  return { nodes, target, storage, frames };
}

export { installBrowser, FakeTarget, THREE };
