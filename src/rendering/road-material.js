import {THREE} from '../engine/three.js';
import {environmentLook} from '../data/environment-look.js';
import {FIRST_LAMP,LAMP_SPACING} from '../data/bridge-layout.js';

function createRoadMaterial(surfaces,paint,biome,width,wet=environmentLook(biome).wet,lamp={color:'#FFF1DA',strength:.2}) {
  const detail=surfaces.tile('scene_surfaces_v1',0);
  const material=new THREE.MeshStandardMaterial({map:paint,bumpMap:detail,bumpScale:.025,
    roughness:biome==='arctic_glacier'?.38:.88,metalness:biome==='orbital_deck'?.28:.04,envMapIntensity:.45});
  material.name='细骨料与湿润沥青';
  material.onBeforeCompile=shader=>{
    shader.uniforms.roadDetail={value:detail};
    shader.uniforms.roadDetailScale={value:new THREE.Vector2(width/3,3)};
    shader.uniforms.roadDetailReady=detail.userData.readyUniform;
    shader.uniforms.roadWetness={value:wet};
    shader.uniforms.roadLampGrid={value:new THREE.Vector3(width/2,FIRST_LAMP,LAMP_SPACING)};
    shader.uniforms.roadLampGlow={value:new THREE.Color(lamp.color).multiplyScalar(lamp.strength)};
    shader.vertexShader='varying vec2 vRoadPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vRoadPosition=(modelMatrix*vec4(transformed,1.0)).xz;
    `);
    shader.fragmentShader=`uniform sampler2D roadDetail;
      uniform vec2 roadDetailScale;
      uniform float roadDetailReady;
      uniform float roadWetness;
      uniform vec3 roadLampGrid;
      uniform vec3 roadLampGlow;
      varying vec2 vRoadPosition;
    `+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec3 roadGrain=texture2D(roadDetail,vMapUv*roadDetailScale).rgb;
      float grainHeight=dot(roadGrain,vec3(0.333333));
      diffuseColor.rgb*=mix(1.0,.77+grainHeight*.7,roadDetailReady);
      float dampPatch=smoothstep(.32,.54,grainHeight);
      diffuseColor.rgb*=1.0-roadWetness*.12*dampPatch*roadDetailReady;
      float edgeDistance=roadLampGrid.x-abs(vRoadPosition.x);
      diffuseColor.rgb*=mix(.77,1.0,smoothstep(.04,.65,edgeDistance));
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.25,roadWetness*dampPatch*roadDetailReady);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      float lampOffset=mod(vRoadPosition.y-roadLampGrid.y+roadLampGrid.z*.5,roadLampGrid.z)-roadLampGrid.z*.5;
      vec2 lampRadius=vec2((edgeDistance+.14)/2.8,lampOffset/3.35);
      float pool=1.0-smoothstep(.04,1.0,dot(lampRadius,lampRadius));
      totalEmissiveRadiance+=roadLampGlow*pool*pool*(.24+.18*roadWetness*dampPatch);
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
  material.customProgramCacheKey=()=> 'road-grain-lighting-v2';
  return material;
}
export {createRoadMaterial};
