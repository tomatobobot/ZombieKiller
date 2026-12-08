import {THREE} from '../engine/three.js';
import {createGlowSpriteTexture} from '../rendering/textures.js';
import {sceneWeather} from '../data/scene-weather.js';

const RAIN_HEIGHT=12;
const RAIN_SPEED=16;

class SceneWeather {
  constructor(biome,weather=sceneWeather({biome})) {
    const snow=weather==='snow';
    this.rain=weather==='rain';
    this.speed=snow?-1.5:biome==='lava_foundry' || biome==='toxic_swamp'?1.1:-.25;
    this.count=this.rain?48:snow?100:weather==='clear'?0:56;
    this.rainTime={value:0};
    const positions=new Float32Array(this.count*(this.rain?6:3));
    const endpoints=this.rain?new Float32Array(this.count*2):null;
    this.heights=new Float32Array(this.count);
    for(let i=0;i<this.count;i++) {
      const x=this.rain?((i*.618033989)%1-.5)*15:Math.sin(i*12.9898)*24;
      const y=(i*1.73)%(this.rain?RAIN_HEIGHT:17);
      const z=this.rain?(i*7.31)%27-5:(i*7.31)%78-12;
      this.heights[i]=y;const k=i*(this.rain?6:3);positions[k]=x;positions[k+1]=y;positions[k+2]=z;
      if(this.rain) {
        positions[k+3]=x-.17;positions[k+4]=y+.72;positions[k+5]=z+.12;
        endpoints[2*i+1]=.72;
      }
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
    const colors={sunset_canyon:'#DBC2A1',arctic_glacier:'#E0F5F8',desert_ruins:'#D8C39B',lava_foundry:'#FFB161',toxic_swamp:'#B9D798',orbital_deck:'#B8D3F0',crystal_cavern:'#A8DAE3',overgrown_city:'#C4DBA3'};
    if(this.rain) {
      geometry.setAttribute('rainTip',new THREE.BufferAttribute(endpoints,1));
      const material=new THREE.LineBasicMaterial({color:'#C1D5DF',transparent:true,opacity:.46,depthWrite:false});
      material.onBeforeCompile=shader=>{
        shader.uniforms.rainTime=this.rainTime;
        shader.vertexShader='uniform float rainTime; attribute float rainTip;\n'+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          float base = position.y - rainTip;
          float fallen = mod(base - rainTime * ${RAIN_SPEED.toFixed(1)}, ${RAIN_HEIGHT.toFixed(1)});
          transformed.y = fallen + rainTip - 1.3;
          transformed.x += (base - fallen) * .21;
        `);
      };
      material.customProgramCacheKey=()=> 'falling-rain-streaks';
      this.mesh=new THREE.LineSegments(geometry,material);
      this.mesh.frustumCulled=false;
    } else this.mesh=new THREE.Points(geometry,new THREE.PointsMaterial({color:snow?'#E0F5F8':colors[biome] || '#C6D9DD',size:snow?.13:.075,
      map:createGlowSpriteTexture(),transparent:true,opacity:snow || biome==='lava_foundry'?.5:.18,depthWrite:false,sizeAttenuation:true}));
    this.mesh.name=this.rain?'倾斜雨丝':'环境微粒';
  }
  update(dt,playerZ) {
    this.mesh.position.z=playerZ;if(dt<=0)return;
    if(this.rain) {this.rainTime.value=(this.rainTime.value+dt)%(RAIN_HEIGHT/RAIN_SPEED);return;}
    if(this.count===0) return;
    const p=this.mesh.geometry.attributes.position;
    for(let i=0;i<this.count;i++) {
      const y=((this.heights[i]+dt*this.speed)%17+17)%17;this.heights[i]=y;
      p.setY(i,y);
    }
    p.needsUpdate=true;
  }
}
export {SceneWeather};
