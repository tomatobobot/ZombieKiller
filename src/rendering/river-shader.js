import { THREE } from '../engine/three.js';
import { shorelineGLSL } from './shoreline-shader.js';

function waveHeight(x, z, time) {
  return Math.sin(x * 0.48 + z * 0.17 + time * 1.3) * 0.075
    + Math.sin(x * -0.24 + z * 0.39 - time * 0.85) * 0.045;
}

// River, bank geometry and wetness all use one signed distance and clock.
const riverShader = {
  uniforms: {
    ...THREE.UniformsLib.fog,
    color: { value: new THREE.Color('#123F49') },
    shallowColor: { value: new THREE.Color('#719081') },
    foamColor: { value: new THREE.Color('#D8EAE1') },
    shoreProfile: { value: new THREE.Vector4(64,0.4,1.1,0.2) },
    bedMap: { value: null }, bedReady: { value: 0 },
    foamMap: { value: null }, foamReady: { value: 0 },
    tDiffuse: { value: null }, textureMatrix: { value: new THREE.Matrix4() },
    time: { value: 0 }, currentSpeed: { value: 0.8 },
    sunDirection: { value: new THREE.Vector3(-0.3,0.8,0.5).normalize() }
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    uniform float time;
    varying vec4 vMirror;
    varying vec3 vWorld;
    #include <common>
    #include <fog_pars_vertex>
    ${shorelineGLSL}
    void main() {
      vec3 world = (modelMatrix * vec4(position, 1.0)).xyz;
      float wave = waterWave(world.xz, time);
      vec3 displaced = position + vec3(0.0, 0.0, wave);
      vWorld = (modelMatrix * vec4(displaced, 1.0)).xyz;
      vMirror = textureMatrix * vec4(displaced, 1.0);
      vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D bedMap;
    uniform sampler2D foamMap;
    uniform float bedReady;
    uniform float foamReady;
    uniform vec3 color;
    uniform vec3 shallowColor;
    uniform vec3 foamColor;
    uniform vec3 sunDirection;
    uniform float time;
    uniform float currentSpeed;
    varying vec4 vMirror;
    varying vec3 vWorld;
    #include <common>
    #include <fog_pars_fragment>
    ${shorelineGLSL}
    void main() {
      float distanceToShore = shoreDistance(vWorld.xz);
      float depth = smoothstep(0.0, 10.0, distanceToShore);
      float side = vWorld.x < channelCenter(vWorld.z) ? -1.0 : 1.0;
      float a = vWorld.x * 0.48 + vWorld.z * 0.17 + time * 1.3;
      float b = vWorld.x * -0.24 + vWorld.z * 0.39 - time * 0.85;
      float micro = sin(vWorld.x * 3.7 + vWorld.z * 2.9 - time * currentSpeed * 2.1);
      vec2 breakers = shoreBreakers(distanceToShore, vWorld.z, time, side);
      float shoreSlope = breakers.y * 0.18;
      vec3 normal = normalize(vec3(-cos(a) * 0.036 + cos(b) * 0.011 + side * shoreSlope + micro * 0.009,
                                   1.0, -cos(a) * 0.013 - cos(b) * 0.018 + micro * 0.007));
      vec3 viewDir = normalize(cameraPosition - vWorld);
      float fresnel = 0.035 + 0.965 * pow(1.0 - max(dot(viewDir, normal), 0.0), 5.0);
      vec2 reflectedUV = vMirror.xy / vMirror.w + normal.xz * 0.014;
      vec3 reflected = texture2D(tDiffuse, clamp(reflectedUV, 0.002, 0.998)).rgb;
      float sunlight = pow(max(dot(normal, normalize(viewDir + sunDirection)), 0.0), 110.0);

      vec3 gravel = texture2D(bedMap, vWorld.xz / 5.0 + normal.xz * 0.02).rgb;
      vec3 riverbed = mix(shallowColor, gravel * shallowColor * 1.8, bedReady * 0.6);
      vec3 waterColor = mix(riverbed, color, depth);
      vec3 shaded = mix(waterColor, reflected, mix(0.25, 0.2 + fresnel * 0.68, depth));
      shaded += vec3(1.0, 0.89, 0.68) * sunlight * 0.42;

      // Two broken fronts travel from deep water into the bank, then dissipate.
      float front = breakers.x;
      vec2 foamUV = vec2(vWorld.z * 0.11 - time * currentSpeed * 0.035,
                         distanceToShore * 0.29 + time * 0.016);
      float mask = texture2D(foamMap, foamUV).r;
      float fallback = 0.5 + sin(vWorld.z * 3.1 + distanceToShore * 5.3) * 0.3;
      float lace = smoothstep(0.08, 0.53, mix(fallback, mask, foamReady));
      float contact = (1.0 - smoothstep(0.0, 1.1, abs(distanceToShore))) * (0.16 + front * 0.52);
      float foam = clamp((front + contact) * lace, 0.0, 0.85)
                 * smoothstep(-1.2, 0.0, distanceToShore)
                 * (1.0 - smoothstep(7.5, 9.0, distanceToShore));
      shaded = mix(shaded, foamColor, foam * 0.78);
      gl_FragColor = vec4(shaded, 1.0);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      #include <fog_fragment>
    }`
};

export { riverShader, waveHeight };
