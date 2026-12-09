import {THREE} from '../engine/three.js';
import {createGlowSpriteTexture} from '../rendering/textures.js';
import {sceneWeather,weatherVelocity} from '../data/scene-weather.js';

const RAIN_STREAK=.72;

class SceneWeather {
  constructor(biome,weather=sceneWeather({biome})) {
    const snow=weather==='snow';
    this.rain=weather==='rain';
    this.count=this.rain?48:snow?100:weather==='clear'?0:56;
    this.clock={value:0};
    this.anchor={value:0};
    this.velocity={value:new THREE.Vector3(...weatherVelocity(biome,weather))};
    const width=this.rain?24:48,height=this.rain?14:17,depth=this.rain?38:78,front=-12;
    this.volume={value:new THREE.Vector4(width,height,depth,front)};
    const positions=new Float32Array(this.count*(this.rain?6:3));
    const endpoints=this.rain?new Float32Array(this.count*2):null;
    for(let i=0;i<this.count;i++) {
      const x=(((i*.618033989)%1)-.5)*width,y=(i*1.73)%height,z=(i*7.31)%depth+front;
      const k=i*(this.rain?6:3);
      positions.set([x,y,z],k);
      if(this.rain) {
        positions.set([x,y+RAIN_STREAK,z],k+3);
        endpoints[2*i+1]=RAIN_STREAK;
      }
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
    const colors={sunset_canyon:'#DBC2A1',arctic_glacier:'#E0F5F8',desert_ruins:'#D8C39B',lava_foundry:'#FFB161',toxic_swamp:'#B9D798',crystal_cavern:'#A8DAE3',overgrown_city:'#C4D8AF'};
    if(this.rain) {
      geometry.setAttribute('rainTip',new THREE.BufferAttribute(endpoints,1));
      const material=new THREE.LineBasicMaterial({color:'#C1D5DF',transparent:true,opacity:.46,depthWrite:false});
      this.mesh=new THREE.LineSegments(geometry,material);
    } else {
      const material=new THREE.PointsMaterial({color:snow?'#E0F5F8':colors[biome] || '#C6D9DD',size:snow?.13:.075,
        map:createGlowSpriteTexture(),transparent:true,opacity:snow || biome==='lava_foundry'?.5:.18,depthWrite:false,sizeAttenuation:true});
      this.mesh=new THREE.Points(geometry,material);
    }
    this.mesh.name=this.rain?'受风倾斜的雨丝':snow?'飘落的雪粒':'环境微粒';
    this.mesh.frustumCulled=false;
    this.mesh.visible=this.count>0;
    if(this.count) this.setupMaterial(snow);
  }

  setupMaterial(snow) {
    const material=this.mesh.material;
    material.onBeforeCompile=shader=>{
      shader.uniforms.weatherTime=this.clock;
      shader.uniforms.weatherAnchor=this.anchor;
      shader.uniforms.weatherVelocity=this.velocity;
      shader.uniforms.weatherVolume=this.volume;
      shader.vertexShader=`uniform float weatherTime;
        uniform float weatherAnchor;
        uniform vec3 weatherVelocity;
        uniform vec4 weatherVolume;
        varying float vWeatherFade;
        ${this.rain?'attribute float rainTip;':''}
      `+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        float tip=${this.rain?'rainTip':'0.0'};
        vec3 drift=position-vec3(0.0,tip,0.0)+weatherVelocity*weatherTime;
        ${snow?`float flutter=weatherTime*1.55+position.x*.61+position.z*.35;
          drift.xz+=vec2(sin(flutter),cos(flutter*.72))*.42;`:''}
        float height=mod(drift.y,weatherVolume.y);
        float z=mod(drift.z-weatherAnchor-weatherVolume.w,weatherVolume.z);
        float x=mod(drift.x+weatherVolume.x*.5,weatherVolume.x);
        transformed=vec3(x-weatherVolume.x*.5,height-1.1,z+weatherVolume.w);
        vWeatherFade=smoothstep(0.0,1.35,height)*(1.0-smoothstep(weatherVolume.y-2.0,weatherVolume.y,height))
          *smoothstep(0.0,4.0,z)*(1.0-smoothstep(weatherVolume.z-7.0,weatherVolume.z,z))
          *smoothstep(0.0,2.0,x)*(1.0-smoothstep(weatherVolume.x-2.0,weatherVolume.x,x));
        ${this.rain?'transformed+=weatherVelocity*(tip/weatherVelocity.y);':''}
      `);
      shader.fragmentShader='varying float vWeatherFade;\n'+shader.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.a*=vWeatherFade;');
    };
    material.customProgramCacheKey=()=>this.rain?'world-rain-v2':snow?'world-snow-v2':'world-dust-v2';
  }

  update(dt,playerZ) {
    // The mesh follows the visible window. Subtract that offset in the shader
    // so particles keep moving through world space until they leave its edges.
    this.mesh.position.z=playerZ;
    this.anchor.value=playerZ;
    if(this.count && dt>0) this.clock.value+=dt;
  }
}

export {SceneWeather};
