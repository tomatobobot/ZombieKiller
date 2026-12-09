import {THREE} from '../engine/three.js';

function createCyberFloorMaterial(surfaces,grid) {
  const surface=surfaces.tile('infrastructure_surfaces_v1',0);
  const material=new THREE.MeshStandardMaterial({
    map:grid,color:'#657780',roughness:.69,metalness:.1,envMapIntensity:.18
  });
  material.onBeforeCompile=shader=>{
    shader.uniforms.cyberPavement={value:surface};
    shader.vertexShader='varying vec3 vPavementWorld;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vPavementWorld=(modelMatrix*vec4(position,1.0)).xyz;`);
    shader.fragmentShader='uniform sampler2D cyberPavement; varying vec3 vPavementWorld;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 gridInk=texture2D(map,vMapUv).rgb;
      vec3 pavement=texture2D(cyberPavement,vPavementWorld.xz/6.2).rgb;
      float gridNear=1.0-smoothstep(24.0,66.0,abs(vPavementWorld.x));
      diffuseColor.rgb*=pavement*(0.83+0.17*gridNear);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      totalEmissiveRadiance += gridInk * 0.38 * gridNear;`);
  };
  material.customProgramCacheKey=()=> 'cyber-pavement-grid-v1';
  return material;
}

export {createCyberFloorMaterial};
