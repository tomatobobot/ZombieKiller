import {THREE} from '../engine/three.js';
import {WorldSurfaceLibrary} from '../rendering/world-surface-library.js';
import {createBankProp} from './bank-props.js';
import {frontierMap} from '../data/frontier-regions.js';
import {LandmarkDepth} from './landmark-depth.js';
import {SceneWeather} from './scene-weather.js';
import {WATERWAYS,LAVA_CHANNEL,WATER_LEVEL,shoreX} from '../data/waterways.js';
import {LAVA_BANK_SECTION} from '../data/bank-profiles.js';
import {bankHeight} from './shoreline.js';

const BANK_VARIANTS={
  harbor:[2,0,1],sunset_canyon:[4,1],arctic_glacier:[3,1],
  desert_ruins:[4,2],neon_cyber:[7,2,0],lava_foundry:[5,2],
  toxic_swamp:[6,0,2],orbital_deck:[7,2]
};
const ROCK_FOOTINGS=new Set(['sunset_canyon','arctic_glacier','desert_ruins']);

class ScenerySystem {
  constructor(world,chapter,surfaces,weather) {
    this.root=new THREE.Group();
    this.root.name='沿途场景';
    world.add(this.root);
    this.items=[];
    const library=surfaces || new WorldSurfaceLibrary();
    if(!surfaces) this.root.userData.dispose=()=>library.dispose();
    const biome=chapter.biome,frontier=frontierMap(biome);
    this.poolSpan=frontier?360:0;
    if(frontier) this.buildLandmarks(chapter,frontier,library);
    else this.buildBankProps(chapter,library);

    this.weather=biome;
    this.weatherSystem=new SceneWeather(biome,weather);
    this.particles=this.weatherSystem.mesh;
    this.root.add(this.particles);
  }

  buildLandmarks(chapter,frontier,surfaces) {
    const height=frontier.landmarkHeight ?? (chapter.biome==='storm_coast'?24:chapter.biome==='overgrown_city'?18:13);
    const offset=frontier.landmarkOffset ?? height*.5+5;
    for(let i=0,z=10;z<this.poolSpan;i++,z+=30) {
      const side=i%2?-1:1,anchor=new THREE.Object3D();
      anchor.scale.set(height,height,1);
      anchor.position.set(side*(chapter.roadWidth*.5+offset),height*.5-6.5,z);
      this.root.add(anchor);
      this.items.push({plane:anchor,plate:null,z});
    }
    this.depth=new LandmarkDepth(this.root,chapter,surfaces,this.items);
  }

  buildBankProps(chapter,surfaces) {
    const biome=chapter.biome,channel=WATERWAYS[biome] || (biome==='lava_foundry'?LAVA_CHANNEL:null);
    const section=biome==='lava_foundry'?LAVA_BANK_SECTION:undefined;
    const variants=BANK_VARIANTS[biome] || [2,1];
    const material=ROCK_FOOTINGS.has(biome)
      ?new THREE.MeshStandardMaterial({map:surfaces.tile('riverbank_gravel_v1'),color:channel.bank,roughness:.93})
      :surfaces.structure(0,'#AAB0A6');
    const plateDepth=channel?1.2:.35,plateGeo=new THREE.BoxGeometry(5.2,plateDepth,5.4);
    const mountGeo=biome==='orbital_deck'?new THREE.BoxGeometry(4.1,.48,2.6):null;
    const mountMat=mountGeo?surfaces.structure(1,'#7C92A0'):null;
    const models=new Map();
    for(let i=0,z=10;z<chapter.length-18;i++,z+=30) {
      const side=i%2?-1:1,index=variants[i%variants.length];
      const x=channel?shoreX(side,z,channel)+side*7:side*(chapter.roadWidth*.5+3.3);
      let top=biome==='neon_cyber'?WATER_LEVEL+plateDepth:0,depth=plateDepth;
      if(channel) {
        top=-Infinity;
        let lowest=Infinity;
        for(const dx of [-2.6,0,2.6]) for(const dz of [-2.7,0,2.7]) {
          const offset=side*(x+dx-shoreX(side,z+dz,channel));
          const ground=bankHeight(offset,z+dz,side,channel,section);
          top=Math.max(top,ground+.08);
          lowest=Math.min(lowest,ground);
        }
        depth=Math.max(depth,top-lowest+.4);
      }
      if(!models.has(index)) models.set(index,createBankProp(index,surfaces));
      const model=models.get(index).clone();
      model.position.set(x,top,z);
      model.rotation.y=side*.12+Math.sin(i*2)*.09;
      const plate=new THREE.Mesh(plateGeo,material);
      plate.name=channel?'落岸装饰基座':'装饰平台';
      plate.scale.y=depth/plateDepth;
      plate.position.set(x,top-depth/2,z);
      plate.receiveShadow=true;
      this.root.add(plate,model);
      const mount=mountGeo?new THREE.Mesh(mountGeo,mountMat):null;
      if(mount) {
        mount.name='轨道平台支座';mount.position.set(x-side*2.06,-.57,z);this.root.add(mount);
      }
      this.items.push({plane:model,plate,mount,z});
    }
  }

  update(dt,time,playerZ) {
    this.weatherSystem.update(dt,playerZ);
    const recycleBefore=playerZ-35;
    for(const item of this.items) {
      if(this.poolSpan) {
        const delta=item.z-recycleBefore;
        if(delta<0 || delta>=this.poolSpan) {
          item.z-=Math.floor(delta/this.poolSpan)*this.poolSpan;
          item.plane.position.z=item.z;
        }
      }
      const visible=item.z>playerZ-22 && item.z<playerZ+(this.drawDistance || 120);
      item.visible=visible;
      item.plane.visible=visible;
      if(item.plate) item.plate.visible=visible;
      if(item.mount) item.mount.visible=visible;
    }
    this.depth?.update(dt);
  }
}

export {ScenerySystem};
