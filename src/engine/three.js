import * as engine from 'three';

// Keep one mutable boundary so CPU-only tests can replace GPU/browser adapters.
const THREE = { ...engine };
if (THREE.REVISION !== '147') throw new Error('Expected Three.js r147 from npm');

export { THREE };
