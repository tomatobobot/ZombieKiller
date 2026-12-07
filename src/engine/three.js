import * as engine from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Keep one mutable boundary so CPU-only tests can replace GPU/browser adapters.
const THREE = { ...engine, Reflector, mergeGeometries };
if (THREE.REVISION !== '187') throw new Error('Expected Three.js r187 from npm');

export { THREE };
