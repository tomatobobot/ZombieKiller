import { THREE } from '../engine/three.js';
import { VESSELS } from '../data/vessels.js';
import { Assets } from '../assets/asset-store.js';
import { createContactShadow, getTransparentFallbackTex } from './entity-resources.js';

function createWakeTexture() {
  const texture = new THREE.CanvasTexture(getTransparentFallbackTex().image);
  texture.userData.levelOwned = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  texture.userData.cancelReady = Assets.onTextureReady('vessel_wake_v1', source => {
    texture.dispose(); texture.source = source.source; texture.needsUpdate = true;
  });
  return texture;
}

function createBoat(type, wakeTexture, library) {
  const spec = VESSELS[type];
  if (!spec) throw new Error(`Unknown vessel: ${type}`);
  const group = library.create(type);
  group.rotation.order = 'YXZ';
  const bow = new THREE.Object3D();
  bow.name = '船首方向';
  bow.position.z = spec.length / 2;
  group.add(bow);

  const contact = createContactShadow(1);
  contact.name = '船体水线接触阴影';
  contact.scale.set(spec.beam * 0.5,spec.length * 0.4,1);
  contact.position.y = 0.015;
  contact.material.opacity = 0.16;
  group.add(contact);
  const materials = [];
  group.traverse(mesh => { if (mesh.material && mesh !== contact) materials.push(mesh.material); });
  const wakeLength = spec.length * 1.65;
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(spec.beam * 2.8,wakeLength), new THREE.MeshBasicMaterial({
    map:wakeTexture,transparent:true,opacity:0.35,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false
  }));
  wake.name = '真实泡沫尾流';
  wake.rotation.x = Math.PI / 2;
  wake.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\n diffuseColor.a *= smoothstep(0.0, 0.4, vMapUv.y) * (1.0 - smoothstep(0.94, 1.0, vMapUv.y));');
  };
  wake.material.customProgramCacheKey = () => 'vessel-wake-fade-v1';
  return { group,bow,contact,wake,materials,length:spec.length,beam:spec.beam,spec,type };
}

export { createBoat, createWakeTexture };
