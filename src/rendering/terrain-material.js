import {THREE} from '../engine/three.js';

function createTerrainMaterial(surfaces,profile,waterway,lava,ground) {
  const map=surfaces.tile('terrain_rock_surfaces_v1',profile.cell);
  map.wrapS=map.wrapT=THREE.MirroredRepeatWrapping;
  const material=new THREE.MeshStandardMaterial({
    map,color:profile.tint,vertexColors:true,roughness:.93,metalness:0,envMapIntensity:.16
  });
  if(!waterway && !ground) return material;
  const shore=surfaces.tile(ground?.tile ?? (lava?'basalt_bank_v1':'riverbank_gravel_v1'));
  const bankTint=new THREE.Color(ground?.color ?? (lava?'#9B918B':waterway.bank)).multiplyScalar(lava?.8:1);
  const sameTileScale=ground?'vec2(18.0,14.0)':'vec2(5.0)';
  material.onBeforeCompile=shader=>{
    shader.uniforms.terrainShoreMap={value:shore};
    shader.uniforms.terrainShoreReady=shore.userData.readyUniform;
    shader.uniforms.terrainBankTint={value:bankTint};
    shader.vertexShader='attribute float terrainFace; varying float vTerrainFace; varying vec2 vTerrainBankUv;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vTerrainFace = terrainFace;
      vTerrainBankUv = (modelMatrix * vec4(position, 1.0)).xz / ${sameTileScale};
    `);
    shader.fragmentShader=`
      uniform sampler2D terrainShoreMap;
      uniform float terrainShoreReady;
      uniform vec3 terrainBankTint;
      varying float vTerrainFace;
      varying vec2 vTerrainBankUv;
    `+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 bankDx = dFdx(vTerrainBankUv);
      vec2 bankDy = dFdy(vTerrainBankUv);
      if (vTerrainFace < 0.999 && terrainShoreReady > 0.5) {
        vec3 gravel = textureGrad(terrainShoreMap, vTerrainBankUv, bankDx, bankDy).rgb * terrainBankTint;
        diffuseColor.rgb = mix(gravel, diffuseColor.rgb, vTerrainFace);
      }
    `);
  };
  material.customProgramCacheKey=()=>ground?'terrain-ground-transition':'terrain-bank-transition';
  return material;
}

export {createTerrainMaterial};
