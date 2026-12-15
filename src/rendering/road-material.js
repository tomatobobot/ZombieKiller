import {THREE} from '../engine/three.js';
import {environmentLook} from '../data/environment-look.js';
import {FIRST_LAMP,LAMP_SPACING} from '../data/bridge-layout.js';

function createRoadMaterial(surfaces,paint,biome,width,wet=environmentLook(biome).wet,lamp={color:'#FFF1DA',strength:.2},lanes=4) {
  const detail=surfaces.tile('scene_surfaces_v1',0);
  const material=new THREE.MeshStandardMaterial({map:paint,bumpMap:detail,bumpScale:.025,
    roughness:biome==='arctic_glacier'?.38:.88,metalness:biome==='orbital_deck'?.28:.04,envMapIntensity:.45});
  material.name='细骨料与湿润沥青';
  material.userData.opening=new THREE.Vector4(0,0,0,0);
  material.onBeforeCompile=shader=>{
    shader.uniforms.deckOpening={value:material.userData.opening};
    shader.uniforms.roadDetail={value:detail};
    shader.uniforms.roadDetailScale={value:new THREE.Vector2(width/3,3)};
    shader.uniforms.roadDetailReady=detail.userData.readyUniform;
    shader.uniforms.roadLaneWidth={value:width/lanes};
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
      uniform float roadLaneWidth;
      uniform vec4 deckOpening;
      uniform vec3 roadLampGrid;
      uniform vec3 roadLampGlow;
      varying vec2 vRoadPosition;
    `+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec2 gap=abs(vRoadPosition-deckOpening.xy);
      if(gap.x<deckOpening.z && gap.y<deckOpening.w) discard;
      vec3 roadGrain=texture2D(roadDetail,vMapUv*roadDetailScale).rgb;
      float grainHeight=dot(roadGrain,vec3(0.333333));
      diffuseColor.rgb*=mix(1.0,.77+grainHeight*.7,roadDetailReady);
      // Metre-scale features are independent of the repeating nine-metre paint.
      float edgeDistance=roadLampGrid.x-abs(vRoadPosition.x);
      float along=vRoadPosition.y;
      float crossRoad=vRoadPosition.x;
      float undulation=sin(along*.31+crossRoad*1.9)*.5+sin(along*.79-crossRoad*3.1)*.3
        +sin(along*.085+crossRoad*.86)*.2;
      float lane=abs(mod(crossRoad+roadLampGrid.x,roadLaneWidth)-roadLaneWidth*.5);
      float tyre=1.0-smoothstep(.07,.32,abs(lane-.74+undulation*.065));
      float wetArea=smoothstep(.29,.68,grainHeight*.56+undulation*.28+.23+tyre*.08);
      float gutter=1.0-smoothstep(.0,.42,edgeDistance);
      float dampPatch=clamp(wetArea+.24*gutter+.12*tyre,0.0,1.0);
      float paintWear=smoothstep(.44,.85,grainHeight+.17*undulation);
      diffuseColor.rgb*=1.0-roadDetailReady*(tyre*(.13+.06*undulation)
        +paintWear*.19+roadWetness*.24*dampPatch);
      diffuseColor.rgb*=mix(.73,1.0,smoothstep(.04,.65,edgeDistance));
      float joint=abs(mod(along-roadLampGrid.y+roadLampGrid.z,2.0*roadLampGrid.z)-roadLampGrid.z);
      float aa=max(.006,fwidth(along)*.6);
      float seam=1.0-smoothstep(.025-aa,.025+aa,joint);
      float lip=1.0-smoothstep(.015-aa,.015+aa,abs(joint-.067));
      diffuseColor.rgb*=1.0+(.23*lip-.64*seam)*(1.0-smoothstep(.04,.19,aa));
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.18,roadWetness*dampPatch*roadDetailReady);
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
  material.customProgramCacheKey=()=> 'road-grain-lighting-v4';
  return material;
}
export {createRoadMaterial};
