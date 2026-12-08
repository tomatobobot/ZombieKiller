import { THREE } from '../engine/three.js';
import { propTexture } from '../rendering/atlas.js';
import { createContainerStack } from './industrial-props.js';
import {frontierMap} from '../data/frontier-regions.js';
import {LandmarkDepth} from './landmark-depth.js';
import {SceneWeather} from './scene-weather.js';
import {WATERWAYS,LAVA_CHANNEL,shoreX} from '../data/waterways.js';
import {LAVA_BANK_SECTION} from '../data/bank-profiles.js';
import {bankHeight} from './shoreline.js';

class ScenerySystem {
  constructor(world, chapter,surfaces) {
    this.root = new THREE.Group();
    this.root.name = '沿途场景';
    world.add(this.root);
    this.items = [];
    const biome = chapter.biome;
    const frontier=frontierMap(biome);
    const channel=WATERWAYS[biome] || (biome==='lava_foundry'?LAVA_CHANNEL:null);
    const onBank=!!channel && !frontier;
    const section=biome==='lava_foundry'?LAVA_BANK_SECTION:undefined;
    this.poolSpan=frontier?360:0;
    const variants = {
      harbor: [2, 0, 1], sunset_canyon: [4, 1], arctic_glacier: [3, 1],
      desert_ruins: [4, 2], neon_cyber: [7, 2, 0], lava_foundry: [5, 2],
      toxic_swamp: [6, 0, 2], orbital_deck: [7, 2]
    }[biome] || [2, 1];
    const plateMat = frontier?null:surfaces?surfaces.structure(0,'#aab0a6'):new THREE.MeshStandardMaterial({color:'#59675e',roughness:.9});
    const plateDepth=onBank?1.2:.35;
    const plateGeo = frontier?null:new THREE.BoxGeometry(5.2,plateDepth,5.4);
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    const mats = new Map();
    const containers=!frontier && surfaces && variants.includes(2)?createContainerStack(surfaces):null;
    for (let i = 0, z = 10; z < (frontier?this.poolSpan:chapter.length - 18); i++, z += 30) {
      const index = variants[i % variants.length];
      if (!frontier && !(index===2 && containers) && !mats.has(index)) mats.set(index, new THREE.MeshBasicMaterial({
        map: propTexture(index), transparent: true, alphaTest: 0.16, side: THREE.DoubleSide,forceSinglePass:true
      }));
      const side = i % 2 ? -1 : 1;
      const height = frontier?(frontier.landmarkHeight ?? (biome==='storm_coast'?24:biome==='overgrown_city'?18:13)):(index === 1 ? 2.2 : index === 2 ? 6.1 : 4.5);
      const x = onBank?shoreX(side,z,channel)+side*7
        :side * (chapter.roadWidth * 0.5 + (frontier?(frontier.landmarkOffset ?? height*.5+5):3.3));
      // Level foundations embed in the sloped bank; decorations rest on their top.
      let foundationTop,foundationDepth=plateDepth;
      if(onBank) {
        foundationTop=-Infinity;let lowest=Infinity;
        for(const dx of [-2.6,0,2.6]) for(const dz of [-2.7,0,2.7]) {
          const offset=side*(x+dx-shoreX(side,z+dz,channel));
          const ground=bankHeight(offset,z+dz,side,channel,section);
          foundationTop=Math.max(foundationTop,ground+.08);lowest=Math.min(lowest,ground);
        }
        foundationDepth=Math.max(plateDepth,foundationTop-lowest+.4);
      }
      const baseY=onBank?foundationTop+.1:0;
      const volume=(surfaces || frontier?.landmarkHeight) && frontier;
      const plane = volume?new THREE.Object3D():frontier?new THREE.Mesh(planeGeo,new THREE.MeshBasicMaterial({map:surfaces?.tile('frontier_landmarks_v1',frontier.sceneryCell),color:'#E0E7D9',transparent:true,alphaTest:.08,side:THREE.DoubleSide,forceSinglePass:true}))
        :index===2 && containers?containers.clone():new THREE.Mesh(planeGeo, mats.get(index));
      // Atlas cells are 384 x 512. Preserve the generated object's proportions.
      if(!frontier && index===2 && containers) {plane.position.set(x,baseY-.08,z);plane.rotation.y=side*.12;}
      else {
        plane.scale.set(height * (frontier?1:.75), height, 1);
        plane.rotation.y = Math.PI;
        plane.position.set(x, baseY+height * 0.5 - (frontier?6.5:.1), z);
      }
      const plate = frontier?null:new THREE.Mesh(plateGeo, plateMat);
      if(plate) {
        plate.name=onBank?'落岸装饰基座':'装饰平台';plate.scale.y=foundationDepth/plateDepth;
        plate.position.set(x,onBank?foundationTop-foundationDepth/2:baseY-.22,z);this.root.add(plate);
      }
      this.root.add(plane);
      this.items.push({ plane, plate, z });
    }
    if(frontier && surfaces) this.depth=new LandmarkDepth(this.root,chapter,surfaces,this.items);
    if(frontier && surfaces) planeGeo.dispose();

    this.weather = biome;
    this.weatherSystem=new SceneWeather(biome);this.particles=this.weatherSystem.mesh;
    this.root.add(this.particles);
  }

  update(dt, time, playerZ) {
    this.weatherSystem.update(dt,playerZ);
    for (const item of this.items) {
      if(this.poolSpan && item.z<playerZ-35) {
        item.z+=Math.ceil((playerZ-35-item.z)/this.poolSpan)*this.poolSpan;
        item.plane.position.z=item.z;if(item.plate)item.plate.position.z=item.z+.2;
      }
      const visible = item.z > playerZ - 22 && item.z < playerZ + (this.drawDistance || 120);
      item.visible=visible;
      item.plane.visible = visible;
      if(item.plate)item.plate.visible = visible;
    }
    this.depth?.update(dt);
  }
}

export { ScenerySystem };
