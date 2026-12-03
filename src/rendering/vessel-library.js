import { THREE } from '../engine/three.js';
import { Assets } from '../assets/asset-store.js';
import { VESSELS } from '../data/vessels.js';
import { VesselGeometry, buildHull } from './vessel-geometry.js';
import { DESIGNS, bollards } from './vessel-designs.js';

class VesselLibrary {
  constructor() {
    this.templates = new Map();
    this.materials = new Map();
    this.cancelLoads = [];
    this.disposed = false;
  }

  material(name, color, asset, options = {}) {
    if (this.materials.has(name)) return this.materials.get(name);
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.64, metalness: 0.16, envMapIntensity: 0.35, ...options });
    material.color.convertSRGBToLinear();
    material.name = name;
    material.userData.shared = true;
    material.userData.asset = asset;
    if (asset) this.cancelLoads.push(Assets.onTextureReady(asset, texture => {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = 8;
      texture.needsUpdate = true;
      material.map = texture;
      material.needsUpdate = true;
    }));
    this.materials.set(name, material);
    return material;
  }

  palette(type, spec) {
    const make = (name, color, asset = 'marine_painted_metal_v1', options) => this.material(name,color,asset,options);
    const wood = make('teak','#FFFFFF','marine_teak_deck_v1',{roughness:0.82,metalness:0});
    return {
      paint: make(`hull-${type}`,spec.paint), stripe: make(`stripe-${spec.stripe}`,spec.stripe),
      deck: ['tug','fishing','sail','yacht'].includes(type) ? wood : make('working-deck','#899A93'), wood,
      ivory: make('ivory','#E5E8DB'), rail: make('rail','#AABBB7',null,{roughness:0.3,metalness:0.72}),
      windows: make('windows','#FFFFFF','marine_cabin_windows_v1',{roughness:0.24,metalness:0.2}),
      rubber: make('rubber','#192024',null,{roughness:0.95,metalness:0}),
      rope: make('rope','#927E58',null,{roughness:0.96,metalness:0}),
      orange: make('orange','#DA883B'), blue: make('blue','#487C89'), sand: make('sand','#A69972'),
      trim: make('trim','#5F7374'), silver: make('silver','#B7C4BC',null,{roughness:0.4,metalness:0.5}),
      cloth: make('sail-cloth','#E5E0CD',null,{roughness:0.95,metalness:0,side:THREE.DoubleSide}),
      red: make('navigation-red','#B72B25',null,{emissive:'#B72B25',emissiveIntensity:0.7}),
      green: make('navigation-green','#3EA56C',null,{emissive:'#3EA56C',emissiveIntensity:0.7}),
      warm: make('navigation-warm','#E4C782',null,{emissive:'#E4C782',emissiveIntensity:0.6}),
      beacon: make('rescue-beacon','#438AE5',null,{emissive:'#438AE5',emissiveIntensity:0.8})
    };
  }

  create(type) {
    if (this.disposed) throw new Error('Cannot create a vessel from a disposed library');
    const spec = VESSELS[type];
    if (!spec) throw new Error(`Unknown vessel: ${type}`);
    if (!this.templates.has(type)) {
      const builder = new VesselGeometry(), materials = this.palette(type,spec);
      buildHull(builder,spec,materials);
      DESIGNS[type](builder,spec,materials);
      bollards(builder,materials,spec);
      const template = builder.finish();
      template.name = spec.name;
      template.userData.vesselType = type;
      this.templates.set(type,template);
    }
    const model = this.templates.get(type).clone(true);
    model.traverse(mesh => {
      if (!mesh.material) return;
      const source = mesh.material;
      mesh.material = source.clone();
      mesh.material.userData.shared = false;
      mesh.material.transparent = true;
      if (source.userData.asset) mesh.material.userData.cancelReady = Assets.onTextureReady(source.userData.asset, texture => {
        mesh.material.map = texture; mesh.material.needsUpdate = true;
      });
    });
    return model;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelLoads.forEach(cancel => cancel());
    this.cancelLoads.length = 0;
    const geometries = new Set();
    for (const template of this.templates.values()) template.traverse(mesh => { if (mesh.geometry) geometries.add(mesh.geometry); });
    geometries.forEach(geometry => geometry.dispose());
    this.materials.forEach(material => material.dispose());
    this.templates.clear(); this.materials.clear();
  }
}

export { VesselLibrary };
