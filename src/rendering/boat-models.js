import { THREE } from '../engine/three.js';
import { WATER_LEVEL } from '../data/waterways.js';
import { VESSELS } from '../data/vessels.js';
import { Assets } from '../assets/asset-store.js';
import { createContactShadow, getTransparentFallbackTex } from './entity-resources.js';
import {shorelineGLSL} from './shoreline-shader.js';
import {waterWavesGLSL} from './water-motion.js';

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

// Shade the animated waterline in world space, including hull pitch and roll.
function shadeWaterline(material,water,flow) {
  material.onBeforeCompile=shader=>{
    shader.uniforms.hullTime=water.time;
    shader.uniforms.hullSpeed=flow;
    shader.uniforms.waterMotion=water.waterMotion;
    shader.uniforms.shoreProfile=water.shoreProfile;
    shader.vertexShader='uniform float hullTime; varying vec2 vHullWater;\n'+shorelineGLSL+waterWavesGLSL+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 hullWorld=(modelMatrix*vec4(transformed,1.0)).xyz;
      vHullWater=vec2(hullWorld.y-(${WATER_LEVEL})-waterWave(hullWorld.xz,hullTime),position.z);`);
    shader.fragmentShader='uniform float hullTime,hullSpeed; varying vec2 vHullWater;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float wetHull=1.0-smoothstep(.08,.38,vHullWater.x);
      float spray=smoothstep(.7,4.0,hullSpeed)*(.62+.26*sin(vHullWater.y*4.3+hullTime*hullSpeed*3.0));
      float froth=1.0-smoothstep(.018,.10,abs(vHullWater.x-.02));
      diffuseColor.rgb=mix(diffuseColor.rgb*(1.0-.28*wetHull),vec3(.67,.82,.79),froth*spray);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\n roughnessFactor*=1.0-.55*wetHull;');
  };
  material.customProgramCacheKey=()=> 'hull-waterline-v1';
}

function createBoat(type,wakeTexture,library,water,displacement) {
  const spec = VESSELS[type];
  if (!spec) throw new Error(`Unknown vessel: ${type}`);
  const group = library.create(type);
  group.rotation.order = 'YXZ';
  const bow = new THREE.Object3D();
  bow.name = '船首方向';
  bow.position.z = spec.length / 2;
  group.add(bow);

  const contact=createContactShadow(1,false);
  contact.name = '船体水线接触阴影';
  contact.scale.set(spec.beam * 0.5,spec.length * 0.4,1);
  contact.position.y = 0.015;
  contact.material.opacity = 0.16;
  group.add(contact);
  const materials = [];
  group.traverse(mesh => { if (mesh.material && mesh !== contact) materials.push(mesh.material); });
  const wakeLength = spec.length * 1.65;
  const surface=new THREE.PlaneGeometry(spec.beam*2.8,wakeLength,6,16).rotateX(-Math.PI/2);
  const uv=surface.getAttribute('uv');
  for(let i=0;i<uv.count;i++) uv.setY(i,1-uv.getY(i));
  surface.computeBoundingSphere();surface.boundingSphere.radius+=displacement;
  const wake = new THREE.Mesh(surface, new THREE.MeshBasicMaterial({
    map:wakeTexture,transparent:true,opacity:0.35,depthWrite:false,toneMapped:false
  }));
  wake.name = '真实泡沫尾流';
  const wakeFlow={value:0};
  const hull=materials.find(material=>material.name==='hull-'+type);
  if(hull) shadeWaterline(hull,water,wakeFlow);
  wake.material.onBeforeCompile = shader => {
    shader.uniforms.wakeTime=water.time;
    shader.uniforms.shoreProfile=water.shoreProfile;
    shader.uniforms.waterMotion=water.waterMotion;
    shader.uniforms.wakeFlow=wakeFlow;
    shader.vertexShader='uniform float wakeTime;\n'+shorelineGLSL+waterWavesGLSL+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec2 wakeWorld=(modelMatrix*vec4(transformed,1.0)).xz;
      transformed.y+=waterWave(wakeWorld,wakeTime);
    `);
    shader.fragmentShader='uniform float wakeTime; uniform float wakeFlow;\n'+shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
      `vec2 foamUV=vMapUv;
      float drift=wakeTime*(.9+wakeFlow*.21)+vMapUv.y*21.0;
      float edge=(1.0-vMapUv.y)*smoothstep(.0,.22,vMapUv.y);
      foamUV+=vec2(sin(drift)*.031,sin(drift*.69+vMapUv.x*8.0)*.038)*edge;
      float breakup=.77+.23*sin(drift*1.31+vMapUv.x*10.0);
      diffuseColor*=texture2D(map,foamUV);
      float aft=1.0-vMapUv.y;
      float crest=abs(abs(vMapUv.x-.5)-(.11+aft*.33+.012*sin(drift)));
      float wash=(1.0-smoothstep(.0,.045,crest))*smoothstep(.8,3.8,wakeFlow);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.89,.86),wash);
      diffuseColor.a=max(diffuseColor.a,wash*.64)*smoothstep(.0,.38,vMapUv.y)*(1.0-smoothstep(.96,1.0,vMapUv.y))*breakup;`);
  };
  wake.material.customProgramCacheKey = () => 'vessel-wake-water-v3';
  return {group,bow,contact,wake,wakeLength,wakeFlow,materials,length:spec.length,beam:spec.beam,spec,type};
}

export { createBoat, createWakeTexture };
