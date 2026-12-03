import * as engine from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeBufferGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Keep one mutable boundary so CPU-only tests can replace GPU/browser adapters.
const THREE = { ...engine, Reflector, mergeBufferGeometries };
if (THREE.REVISION !== '147') throw new Error('Expected Three.js r147 from npm');

export { THREE };
