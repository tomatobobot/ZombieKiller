import { THREE } from '../engine/three.js';
import { shorelineGLSL } from './shoreline-shader.js';

// Keep the CPU sampler and render bounds tied to the vertex shader's waves.
const SWELLS=[{x:.19,z:.24,speed:.42,height:.105},{x:-.31,z:.29,speed:.62,height:.045}];
const LAVA_MAX_DISPLACEMENT=SWELLS.reduce((sum,wave)=>sum+wave.height,0);
const vector=key=>`vec2(${SWELLS.map(wave=>wave[key]).join(',')})`;
const lavaSwellsGLSL=`
  vec3 lavaSwells(vec2 p, float t) {
    vec2 phase=p.x*${vector('x')}+p.y*${vector('z')}-t*${vector('speed')};
    vec2 amplitudes=${vector('height')};
    vec2 slopes=cos(phase)*amplitudes;
    float edge=smoothstep(0.0,7.0,shoreDistance(p));
    return vec3(dot(sin(phase),amplitudes),dot(slopes,${vector('x')}),dot(slopes,${vector('z')}))*edge;
  }
`;

// Surface and bank sample the same moving thermal field, with a slower cooled margin.
const lavaFieldGLSL = `
  uniform float time;
  uniform sampler2D flowMap;
  uniform float flowReady;
  ${shorelineGLSL}
  vec2 lavaUV(vec2 p) {
    return vec2((p.x - channelCenter(p.y) * 0.35) / 13.0,
                p.y / 17.0 - time * 0.043)
         + vec2(sin(p.y*.16+p.x*.07-time*.31)*.035,
                sin(p.x*.19-p.y*.08+time*.24)*.024);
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
  const edge=THREE.MathUtils.smoothstep(distance,0,7);
  return SWELLS.reduce((sum,wave)=>sum+Math.sin(x*wave.x+z*wave.z-time*wave.speed)*wave.height,0)*edge;
}
function createLavaMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms:{...THREE.UniformsLib.fog,...uniforms},fog:true,
    vertexShader:`
      uniform float time;
      varying vec3 vLavaWorld;
      varying vec2 vLavaSlope;
      #include <common>
      #include <fog_pars_vertex>
      ${shorelineGLSL}
      ${lavaSwellsGLSL}
      void main() {
        vec3 world = (modelMatrix * vec4(position, 1.0)).xyz;
        vec3 swell=lavaSwells(world.xz,time);
        vec3 displaced=position+vec3(0.0,0.0,swell.x);
        vLavaWorld = (modelMatrix * vec4(displaced, 1.0)).xyz;
        vLavaSlope=swell.yz;
        vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      uniform sampler2D crustMap;
      uniform float crustReady;
      varying vec3 vLavaWorld;
      varying vec2 vLavaSlope;
      #include <common>
      #include <fog_pars_fragment>
      ${lavaFieldGLSL}
      void main() {
        float d = shoreDistance(vLavaWorld.xz);
        if (d < -2.35) discard;
        vec3 sampleColor = lavaSample(vLavaWorld.xz);
        float flow=smoothstep(-0.3,7.0,d);
        vec3 crust=sampleColor*vec3(.69,.53,.47);
        if(flow<1.0) {
          vec3 rock=mix(vec3(.17),texture2D(crustMap,vLavaWorld.xz/4.7).rgb,crustReady);
          crust=mix(rock*.8,crust,flow);
        }
        float heat=lavaHeat(sampleColor)*mix(.08,1.0,flow);
        heat*=.94+.09*sin(vLavaWorld.z*.22+vLavaWorld.x*.13-time*.55);
        crust=pow(crust,vec3(1.6))*.78+vec3(.018,.012,.009);
        vec3 molten = mix(vec3(1.0, 0.12, 0.006), vec3(1.0, 0.48, 0.06), pow(heat, 2.0));
        vec3 normal=normalize(vec3(-vLavaSlope.x,1.0,-vLavaSlope.y));
        vec3 viewDir=normalize(cameraPosition-vLavaWorld);
        float grazing=1.0-clamp(dot(normal,viewDir),0.0,1.0);
        float crest=clamp(dot(normal,vec3(.78,.36,-.51)),0.0,1.0);
        vec3 glow=vec3(.15,.055,.027)*grazing*grazing*flow*(.34+crest);
        vec3 shaded=crust*(.85+crest*.45)+molten*heat*1.7+glow;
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
      float bankHeat = lavaHeat(lavaSample(vLavaBank.xz));
      float cooledFracture = bankHeat * 0.10;
      diffuseColor.a *= smoothstep(-0.16, 0.30, vLavaBank.y + 6.5 - cooledFracture);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(0.76, 0.12, 0.018) * contact * (0.08 + bankHeat * 0.4);
    `);
  };
  material.customProgramCacheKey=()=> 'lava-cooled-bank-v2';
}
export { createLavaMaterial,addLavaBankShading,lavaHeight,lavaSwellsGLSL,LAVA_MAX_DISPLACEMENT };
