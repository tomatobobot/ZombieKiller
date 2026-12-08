import {THREE} from '../engine/three.js';
import {createGlowSpriteTexture} from '../rendering/textures.js';
import {tourMapsByBiome} from '../data/tour-maps.js';

class SceneWeather {
  constructor(biome) {
    const snow=biome==='arctic_glacier' || biome==='glacier_bastion';
    this.rain=biome==='storm_coast' || biome==='neon_cyber' || tourMapsByBiome.get(biome)?.rain===true;
    this.speed=this.rain?-12:snow?-1.5:biome==='lava_foundry' || biome==='toxic_swamp'?1.1:-.25;
    this.count=this.rain?40:snow?100:biome==='orbital_blockade'?0:56;
    const positions=new Float32Array(this.count*(this.rain?6:3));
    this.heights=new Float32Array(this.count);
    for(let i=0;i<this.count;i++) {
      const x=Math.sin(i*12.9898)*24,y=(i*1.73)%17,z=(i*7.31)%78-12;
      this.heights[i]=y;const k=i*(this.rain?6:3);positions[k]=x;positions[k+1]=y;positions[k+2]=z;
      if(this.rain) {positions[k+3]=x-.17;positions[k+4]=y+.72;positions[k+5]=z+.12;}
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
    const colors={sunset_canyon:'#DBC2A1',arctic_glacier:'#E0F5F8',desert_ruins:'#D8C39B',lava_foundry:'#FFB161',toxic_swamp:'#B9D798',orbital_deck:'#B8D3F0',crystal_cavern:'#A8DAE3',overgrown_city:'#C4DBA3'};
    if(this.rain) this.mesh=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:'#B2C8CE',transparent:true,opacity:.28,depthWrite:false}));
    else this.mesh=new THREE.Points(geometry,new THREE.PointsMaterial({color:snow?'#E0F5F8':colors[biome] || '#C6D9DD',size:snow?.13:.075,
      map:createGlowSpriteTexture(),transparent:true,opacity:snow || biome==='lava_foundry'?.5:.18,depthWrite:false,sizeAttenuation:true}));
    this.mesh.name=this.rain?'倾斜雨丝':'环境微粒';
  }
  update(dt,playerZ) {
    this.mesh.position.z=playerZ;if(dt<=0)return;
    const p=this.mesh.geometry.attributes.position;
    for(let i=0;i<this.count;i++) {
      const y=((this.heights[i]+dt*this.speed)%17+17)%17;this.heights[i]=y;
      const k=i*(this.rain?2:1);p.setY(k,y);if(this.rain)p.setY(k+1,y+.72);
    }
    p.needsUpdate=true;
  }
}
export {SceneWeather};
