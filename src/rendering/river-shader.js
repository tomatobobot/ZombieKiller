import { THREE } from '../engine/three.js';

function waveHeight(x, z, time) {
  return Math.sin(x * 0.48 + z * 0.17 + time * 1.3) * 0.075
    + Math.sin(x * -0.24 + z * 0.39 - time * 0.85) * 0.045;
}

// Reflection comes from the npm Reflector addon; wave and light shading are local.
const riverShader = {
  uniforms: {
    ...THREE.UniformsLib.fog,
    color: { value: new THREE.Color('#123F49') },
    tDiffuse: { value: null }, textureMatrix: { value: new THREE.Matrix4() },
    time: { value: 0 }, sunDirection: { value: new THREE.Vector3(-0.3, 0.8, 0.5).normalize() }
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    uniform float time;
    varying vec4 vMirror;
    varying vec3 vWorld;
    #include <common>
    #include <fog_pars_vertex>
    void main() {
      vec3 world = (modelMatrix * vec4(position, 1.0)).xyz;
      float wave = sin(world.x * 0.48 + world.z * 0.17 + time * 1.3) * 0.075
                 + sin(world.x * -0.24 + world.z * 0.39 - time * 0.85) * 0.045;
      vec3 displaced = position + vec3(0.0, 0.0, wave);
      vWorld = (modelMatrix * vec4(displaced, 1.0)).xyz;
      vMirror = textureMatrix * vec4(displaced, 1.0);
      vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec3 color;
    uniform vec3 sunDirection;
    uniform float time;
    varying vec4 vMirror;
    varying vec3 vWorld;
    #include <common>
    #include <fog_pars_fragment>
    void main() {
      float a = vWorld.x * 0.48 + vWorld.z * 0.17 + time * 1.3;
      float b = vWorld.x * -0.24 + vWorld.z * 0.39 - time * 0.85;
      float micro = sin(vWorld.x * 3.7 + vWorld.z * 2.9 + time * 2.1);
      vec3 normal = normalize(vec3(-cos(a) * 0.12 + cos(b) * 0.05 + micro * 0.022,
                                  1.0, -cos(a) * 0.07 - cos(b) * 0.09 + micro * 0.018));
      vec3 viewDir = normalize(cameraPosition - vWorld);
      float fresnel = 0.035 + 0.965 * pow(1.0 - max(dot(viewDir, normal), 0.0), 5.0);
      vec2 reflectedUV = vMirror.xy / vMirror.w + normal.xz * 0.018;
      vec3 reflected = texture2D(tDiffuse, clamp(reflectedUV, 0.002, 0.998)).rgb;
      vec3 halfDir = normalize(viewDir + sunDirection);
      float sun = pow(max(dot(normal, halfDir), 0.0), 160.0);
      float ripples = sin(a * 2.7 + micro * 0.12) * 0.018;
      vec3 deepWater = color * (0.85 + normal.y * 0.25) + vec3(ripples * 0.25, ripples * 0.5, ripples * 0.65);
      vec3 shaded = mix(deepWater, reflected, 0.18 + fresnel * 0.72);
      shaded += vec3(1.0, 0.89, 0.68) * sun * 0.65;
      gl_FragColor = vec4(shaded, 1.0);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      #include <fog_fragment>
    }`
};

export { riverShader, waveHeight };
