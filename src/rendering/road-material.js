import {THREE} from '../engine/three.js';
import {environmentLook} from '../data/environment-look.js';

function createRoadMaterial(surfaces,paint,biome,width,wet=environmentLook(biome).wet) {
  const detail=surfaces.tile('scene_surfaces_v1',0);
  const material=new THREE.MeshStandardMaterial({map:paint,bumpMap:detail,bumpScale:.025,
    roughness:biome==='arctic_glacier'?.38:.88,metalness:biome==='orbital_deck'?.28:.04,envMapIntensity:.45});
  material.name='细骨料与湿润沥青';
  material.onBeforeCompile=shader=>{
    shader.uniforms.roadDetail={value:detail};
    shader.uniforms.roadDetailScale={value:new THREE.Vector2(width/3,3)};
    shader.uniforms.roadDetailReady=detail.userData.readyUniform;
    shader.uniforms.roadWetness={value:wet};
    shader.fragmentShader='uniform sampler2D roadDetail;\nuniform vec2 roadDetailScale;\nuniform float roadDetailReady;\nuniform float roadWetness;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec3 roadGrain=texture2D(roadDetail,vMapUv*roadDetailScale).rgb;
      float grainHeight=dot(roadGrain,vec3(0.333333));
      diffuseColor.rgb*=mix(1.0,.77+grainHeight*.7,roadDetailReady);
      float dampPatch=smoothstep(.32,.54,grainHeight);
      diffuseColor.rgb*=1.0-roadWetness*.12*dampPatch*roadDetailReady;
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.25,roadWetness*dampPatch*roadDetailReady);
    `);
    // Reuse the single color-detail sample for the bump gradient instead of
    // making the standard forward-difference path fetch it three more times.
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #ifdef USE_BUMPMAP
        normal=perturbNormalArb(-vViewPosition,normal,
          vec2(dFdx(grainHeight),dFdy(grainHeight))*bumpScale*roadDetailReady,faceDirection);
      #endif
    `);
  };
  material.customProgramCacheKey=()=> 'road-grain-wetness-v1';
  return material;
}
export {createRoadMaterial};
