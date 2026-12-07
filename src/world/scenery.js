import { THREE } from '../engine/three.js';
import { propTexture } from '../rendering/atlas.js';
import * as Textures from '../rendering/textures.js';
import { createContainerStack } from './industrial-props.js';
import {FRONTIER_REGIONS} from '../data/frontier-regions.js';

class ScenerySystem {
  constructor(world, chapter,surfaces) {
    this.root = new THREE.Group();
    this.root.name = '沿途场景';
    world.add(this.root);
    this.items = [];
    const biome = chapter.biome;
    const frontier=FRONTIER_REGIONS.find(r=>r.biome===biome);
    this.poolSpan=frontier?360:0;
    const variants = {
      harbor: [2, 0, 1], sunset_canyon: [4, 1], arctic_glacier: [3, 1],
      desert_ruins: [4, 2], neon_cyber: [7, 2, 0], lava_foundry: [5, 2],
      toxic_swamp: [6, 0, 2], orbital_deck: [7, 2]
    }[biome] || [2, 1];
    const plateMat = frontier?null:surfaces?surfaces.structure(0,'#aab0a6'):new THREE.MeshStandardMaterial({color:'#59675e',roughness:.9});
    const plateGeo = frontier?null:new THREE.BoxGeometry(5.2, 0.35, 5.4);
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    const mats = new Map();
    const containers=!frontier && surfaces && variants.includes(2)?createContainerStack(surfaces):null;
    for (let i = 0, z = 10; z < (frontier?this.poolSpan:chapter.length - 18); i++, z += 30) {
      const index = variants[i % variants.length];
      if (!frontier && !(index===2 && containers) && !mats.has(index)) mats.set(index, new THREE.MeshBasicMaterial({
        map: propTexture(index), transparent: true, alphaTest: 0.16, side: THREE.DoubleSide
      }));
      const side = i % 2 ? -1 : 1;
      const height = frontier?(biome==='storm_coast'?24:biome==='overgrown_city'?18:13):(index === 1 ? 2.2 : index === 2 ? 6.1 : 4.5);
      const x = side * (chapter.roadWidth * 0.5 + (frontier?height*.5+5:3.3));
      const plane = frontier?new THREE.Mesh(planeGeo,new THREE.MeshBasicMaterial({map:surfaces?.tile('frontier_landmarks_v1',frontier.sceneryCell),transparent:true,alphaTest:.08,side:THREE.DoubleSide}))
        :index===2 && containers?containers.clone():new THREE.Mesh(planeGeo, mats.get(index));
      // Atlas cells are 384 x 512. Preserve the generated object's proportions.
      if(!frontier && index===2 && containers) {plane.position.set(x,-.08,z);plane.rotation.y=side*.12;}
      else {
        plane.scale.set(height * (frontier?1:.75), height, 1);
        plane.rotation.y = Math.PI;
        plane.position.set(x, height * 0.5 - (frontier?6.5:.1), z);
      }
      const plate = frontier?null:new THREE.Mesh(plateGeo, plateMat);
      if(plate) {plate.position.set(x, -0.22, z + 0.2);this.root.add(plate);}
      this.root.add(plane);
      this.items.push({ plane, plate, z });
    }

    const colors = { sunset_canyon: '#FFD1A1', arctic_glacier: '#D5F8FF', desert_ruins: '#E7BD78', neon_cyber: '#93BBFF', lava_foundry: '#FF993D', toxic_swamp: '#ACFF70', orbital_deck: '#9ACFFF', harbor: '#B9E8F1' };
    this.weather = biome;
    const count = biome === 'arctic_glacier' ? 100 : 56;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = Math.sin(i * 12.9898) * 24;
      positions[i * 3 + 1] = (i * 1.73) % 17;
      positions[i * 3 + 2] = (i * 7.31) % 78 - 12;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.particles = new THREE.Points(geometry, new THREE.PointsMaterial({
      color: colors[biome] || (biome==='overgrown_city'?'#C4DBA3':biome==='crystal_cavern'?'#A8DAE3':colors.harbor), size: biome === 'arctic_glacier' ? 0.15 : 0.1,
      map: Textures.createGlowSpriteTexture(), transparent: true, opacity: 0.55,
      depthWrite: false, sizeAttenuation: true
    }));
    this.root.add(this.particles);
  }

  update(dt, time, playerZ) {
    // Bounded particles follow the camera; there is no trail of allocated weather objects.
    this.particles.position.z = playerZ;
    const position = this.particles.geometry.attributes.position;
    const rising = this.weather === 'lava_foundry' || this.weather === 'toxic_swamp';
    for (let i = 0; i < position.count; i++) {
      let y = position.getY(i) + dt * (rising ? 1.1 : this.weather==='storm_coast'?-8:this.weather === 'arctic_glacier' ? -1.5 : -0.25);
      if (y > 17) y = 0;
      if (y < 0) y = 17;
      position.setY(i, y);
    }
    position.needsUpdate = true;
    for (const item of this.items) {
      if(this.poolSpan && item.z<playerZ-35) {
        item.z+=Math.ceil((playerZ-35-item.z)/this.poolSpan)*this.poolSpan;
        item.plane.position.z=item.z;if(item.plate)item.plate.position.z=item.z+.2;
      }
      const visible = item.z > playerZ - 22 && item.z < playerZ + (this.drawDistance || 120);
      item.plane.visible = visible;
      if(item.plate)item.plate.visible = visible;
    }
  }
}

export { ScenerySystem };
