import { THREE } from '../engine/three.js';
import { shorelineGLSL } from './shoreline-shader.js';

// Surface and bank sample the same moving thermal field, with a slower cooled margin.
const lavaFieldGLSL = `
  uniform float time;
  uniform sampler2D flowMap;
  uniform float flowReady;
  ${shorelineGLSL}
  vec2 lavaUV(vec2 p) {
    float d = shoreDistance(p);
    float speed = mix(0.22, 1.0, smoothstep(0.0, 7.0, d));
    return vec2((p.x - channelCenter(p.y) * 0.35) / 13.0,
                p.y / 17.0 - time * 0.014 * speed)
         + vec2(sin(p.y * 0.047) * 0.07, sin(p.x * 0.12) * 0.025);
  }
  vec3 lavaSample(vec2 p) {
    vec3 fallback = vec3(0.20 + sin(p.x * 0.7 + p.y * 0.3 - time * 0.16) * 0.04, 0.045, 0.02);
    return mix(fallback, texture2D(flowMap, lavaUV(p)).rgb, flowReady);
  }
  float lavaHeat(vec3 sampleColor) {
    return smoothstep(0.07, 0.65, sampleColor.r - sampleColor.g * 0.48 - sampleColor.b * 0.35);
  }
`;
function lavaHeight(x,z,time,distance) {
  const edge=THREE.MathUtils.smoothstep(distance,0,5);
  return (Math.sin(x*.24+z*.09-time*.18)*.035+Math.sin(z*.21+x*.15-time*.11)*.018)*edge;
}
function createLavaMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms:{...THREE.UniformsLib.fog,...uniforms},fog:true,
    vertexShader:`
      uniform float time;
      varying vec3 vLavaWorld;
      #include <common>
      #include <fog_pars_vertex>
      ${shorelineGLSL}
      void main() {
        vec3 world = (modelMatrix * vec4(position, 1.0)).xyz;
        float edge = smoothstep(0.0, 5.0, shoreDistance(world.xz));
        float heave = (sin(world.x * 0.24 + world.z * 0.09 - time * 0.18) * 0.035
                    + sin(world.z * 0.21 + world.x * 0.15 - time * 0.11) * 0.018) * edge;
        vec3 displaced = position + vec3(0.0, 0.0, heave);
        vLavaWorld = (modelMatrix * vec4(displaced, 1.0)).xyz;
        vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      uniform sampler2D crustMap;
      uniform float crustReady;
      varying vec3 vLavaWorld;
      #include <common>
      #include <fog_pars_fragment>
      ${lavaFieldGLSL}
      void main() {
        float d = shoreDistance(vLavaWorld.xz);
        if (d < -2.35) discard;
        vec3 sampleColor = lavaSample(vLavaWorld.xz);
        vec3 rock = texture2D(crustMap, vLavaWorld.xz / 4.7).rgb;
        rock = mix(vec3(0.17), rock, crustReady);
        float cooling = smoothstep(-0.3, 5.0, d);
        float heat = lavaHeat(sampleColor) * mix(0.13, 1.0, cooling);
        heat *= 0.92 + 0.08 * sin(time * 0.37 + vLavaWorld.z * 0.17);
        vec3 crust = pow(mix(rock * 0.8, sampleColor, cooling * 0.38), vec3(1.7)) * 0.85
                   + vec3(0.018, 0.012, 0.009);
        vec3 molten = mix(vec3(1.0, 0.12, 0.006), vec3(1.0, 0.48, 0.06), pow(heat, 2.0));
        vec3 shaded = crust + molten * heat * 1.7;
        gl_FragColor = vec4(shaded, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
}
function addLavaBankShading(material,uniforms) {
  material.onBeforeCompile=shader=>{
    for(const key of ['time','flowMap','flowReady','shoreProfile']) shader.uniforms[key]=uniforms[key];
    shader.vertexShader='varying vec3 vLavaBank;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec4 bankLocal = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        bankLocal = instanceMatrix * bankLocal;
      #endif
      vLavaBank = (modelMatrix * bankLocal).xyz;
    `);
    shader.fragmentShader='varying vec3 vLavaBank;\n'+lavaFieldGLSL+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float margin = 1.0 - smoothstep(0.0, 3.2, -shoreDistance(vLavaBank.xz));
      float contact = margin * (1.0 - smoothstep(0.12, 1.4, vLavaBank.y + 6.5));
      diffuseColor.rgb *= mix(vec3(0.8), vec3(0.58, 0.31, 0.22), contact);
      float cooledFracture = lavaHeat(lavaSample(vLavaBank.xz)) * 0.10;
      diffuseColor.a *= smoothstep(-0.16, 0.30, vLavaBank.y + 6.5 - cooledFracture);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float heat = lavaHeat(lavaSample(vLavaBank.xz));
      totalEmissiveRadiance += vec3(0.7, 0.075, 0.004) * contact * (0.08 + heat * 0.4);
    `);
  };
  material.customProgramCacheKey=()=> 'lava-cooled-bank-v1';
}
export { createLavaMaterial,addLavaBankShading,lavaHeight };
