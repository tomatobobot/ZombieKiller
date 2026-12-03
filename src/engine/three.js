import * as vendor from '../../assets/three.min.js';

// Browser UMD installs THREE globally; Node exposes the same vendored build as CJS.
// All game modules import this boundary instead of reading a global engine.
const THREE = { ...(globalThis.THREE || vendor.default) };
if (THREE.REVISION !== '147') throw new Error('Expected the bundled Three.js r147');

export { THREE };
