import { THREE } from '../engine/three.js';
import { shorelineGLSL } from './shoreline-shader.js';
import {waterWavesGLSL} from './water-motion.js';
import {FIRST_LAMP,LAMP_SPACING} from '../data/bridge-layout.js';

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
    rippleMap:{value:null},rippleReady:{value:0},detailLayers:{value:2},bridgePierX:{value:4.25},
    waterMotion:{value:new THREE.Vector3(1,1,1)},pierSpacing:{value:new THREE.Vector2(FIRST_LAMP,LAMP_SPACING)},
    tDiffuse: { value: null }, textureMatrix: { value: new THREE.Matrix4() },
    time: { value: 0 }, currentSpeed: { value: 0.8 },rainStrength:{value:0},
    waterStyle:{value:new THREE.Vector4(0,1,0,1)},
    sunDirection:{value:new THREE.Vector3(-0.3,0.8,0.5).normalize()},
    sunColor:{value:new THREE.Color('#FFF1DD')},sunGlint:{value:new THREE.Vector2(.42,110)},
    bridgeSpan:{value:new THREE.Vector2(-14,550)}
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    uniform float time;
    varying vec4 vMirror;
    varying vec3 vWorld;
    #include <common>
    #include <fog_pars_vertex>
    ${shorelineGLSL}
    ${waterWavesGLSL}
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
    uniform sampler2D rippleMap;
    uniform float rippleReady;
    uniform float detailLayers;
    uniform float bridgePierX;
    uniform vec2 pierSpacing;
    uniform float bedReady;
    uniform float foamReady;
    uniform vec3 color;
    uniform vec3 shallowColor;
    uniform vec3 foamColor;
    uniform vec3 sunDirection;
    uniform vec3 sunColor;
    uniform vec2 sunGlint;
    uniform vec2 bridgeSpan;
    uniform float time;
    uniform float currentSpeed;
    uniform float rainStrength;
    uniform vec4 waterStyle; // turbidity, reflectivity, drifting surface film, foam strength
    varying vec4 vMirror;
    varying vec3 vWorld;
    #include <common>
    #include <fog_pars_fragment>
    ${shorelineGLSL}
    ${waterWavesGLSL}
    vec3 rippleSample(vec2 uv) {
      float h=texture2D(rippleMap,uv).r;
      vec2 gradient=clamp(vec2(texture2D(rippleMap,uv+vec2(0.003,0.0)).r-h,
                        texture2D(rippleMap,uv+vec2(0.0,0.003)).r-h)*6.0,vec2(-0.22),vec2(0.22));
      return vec3(gradient,h);
    }
    void main() {
      float distanceToShore = shoreDistance(vWorld.xz);
      float depth = smoothstep(0.0, 10.0, distanceToShore);
      float side = vWorld.x < channelCenter(vWorld.z) ? -1.0 : 1.0;
      vec3 swell=openSwell(vWorld.xz,time);
      float micro = sin(vWorld.x * 3.7 + vWorld.z * 2.9 - time * currentSpeed * 2.1);
      vec2 breakers = shoreBreakers(distanceToShore, vWorld.z, time, side);
      float shoreSlope = breakers.y * 0.18;
      vec3 normal=normalize(vec3(-swell.y+side*shoreSlope+micro*.009,1.0,-swell.z+micro*.007));
      float waterDistance=distance(cameraPosition,vWorld);
      if(rainStrength>0.0 && waterDistance<70.0) {
        vec2 cell=vWorld.xz*1.8;
        vec2 tile=floor(cell);
        vec2 seed=fract(vec2(dot(tile,vec2(.518,.713)),dot(tile,vec2(.173,.367))));
        float age=fract(time*(1.1+seed.y*.85)+seed.x);
        vec2 delta=fract(cell)-mix(vec2(.32),vec2(.68),seed);
        float radius=length(delta);
        float crest=radius-age*(.18+seed.x*.075);
        float ring=(1.0-smoothstep(.0,.058,abs(crest)))*
          sin(crest*62.0)*smoothstep(.0,.1,age)*(1.0-age)*(1.0-smoothstep(35.0,70.0,waterDistance));
        normal=normalize(normal+vec3(delta.x,0.0,delta.y)*ring*.28);
      }
      float flowHeight=.5;
      if(rippleReady>0.5) {
        vec2 flow=vec2(time*0.009,time*currentSpeed*-0.027);
        vec3 primary=rippleSample(vWorld.xz*0.22+flow);vec2 ripple=primary.xy;flowHeight=primary.z;
        if(detailLayers>1.5) {
          vec3 secondary=rippleSample(mat2(0.8,-0.6,0.6,0.8)*vWorld.xz*0.37-flow*0.67);
          ripple+=mat2(0.8,0.6,-0.6,0.8)*secondary.xy*0.6;
          flowHeight=mix(flowHeight,secondary.z,.35);
        }
        float fade=(1.0-smoothstep(65.0,150.0,waterDistance))*clamp(waterMotion.x,.48,1.4);
        normal=normalize(normal+vec3(ripple.x,0.0,ripple.y)*fade);
      }
      float pierZ=pierSpacing.x+floor((vWorld.z-pierSpacing.x)/pierSpacing.y+.5)*pierSpacing.y;
      float hasPier=step(pierSpacing.x,pierZ)*step(pierZ,bridgeSpan.y);
      vec2 pier=vec2(abs(vWorld.x)-bridgePierX,vWorld.z-pierZ);
      float pierRadius=length(pier),pierDistance=pierRadius-0.78;
      float eddy=0.0;
      if(hasPier>0.0 && pierRadius<3.8) eddy=(1.0-smoothstep(0.8,3.8,pierRadius))*sin(pierRadius*6.0-time*2.2)*0.04;
      vec2 pierSlope=vec2(sign(vWorld.x)*pier.x,pier.y)/max(0.1,pierRadius)*eddy;
      normal=normalize(normal+vec3(pierSlope.x,0.0,pierSlope.y));
      vec3 viewDir = normalize(cameraPosition - vWorld);
      float fresnel = 0.035 + 0.965 * pow(1.0 - max(dot(viewDir, normal), 0.0), 5.0);
      vec2 reflectedUV = vMirror.xy / vMirror.w + normal.xz * 0.032;
      vec3 reflected = texture2D(tDiffuse, clamp(reflectedUV, 0.002, 0.998)).rgb;
      float sunlight=pow(max(dot(normal,normalize(viewDir+sunDirection)),0.0),sunGlint.y);

      float roadHalfWidth=bridgePierX+.55;
      vec2 onDeck=vWorld.xz+sunDirection.xz*(-vWorld.y/max(.25,sunDirection.y));
      float alongBridge=smoothstep(bridgeSpan.x-1.0,bridgeSpan.x+1.0,onDeck.y)
        *(1.0-smoothstep(bridgeSpan.y-1.0,bridgeSpan.y+1.0,onDeck.y));
      float deckShadow=alongBridge*(1.0-smoothstep(roadHalfWidth-.45,roadHalfWidth+1.5,abs(onDeck.x)));
      float underBridge=(1.0-smoothstep(roadHalfWidth*.64,roadHalfWidth+1.8,abs(vWorld.x)))
        *smoothstep(bridgeSpan.x-2.0,bridgeSpan.x,vWorld.z)*(1.0-smoothstep(bridgeSpan.y,bridgeSpan.y+2.0,vWorld.z));

      // Deep water has a zero riverbed weight. Do not fetch a texture that the
      // depth blend discards; retain the same full-resolution sample near shore.
      vec3 waterColor=color;
      if(depth<1.0) {
        vec3 riverbed=shallowColor;
        if(bedReady>0.0 && waterStyle.x<1.0) {
          vec3 gravel=texture2D(bedMap,vWorld.xz/5.0+normal.xz*0.02).rgb;
          riverbed=mix(shallowColor,gravel*shallowColor*1.8,bedReady*0.6*(1.0-waterStyle.x));
        }
        waterColor=mix(riverbed,color,depth);
      }
      vec3 shaded = mix(waterColor, reflected, mix(0.13, 0.1 + fresnel * 0.58, depth)*waterStyle.y);
      shaded *= 1.0-.15*underBridge-.13*deckShadow;
      shaded += sunColor*sunlight*sunGlint.x*(1.0-.9*deckShadow);
      // Subtle advected suspended matter shares the already-sampled ripple
      // height and clock; it is neither another scrolling plane nor a texture fetch.
      float film=smoothstep(.43,.68,flowHeight)*waterStyle.z*rippleReady;
      shaded=mix(shaded,mix(shallowColor,foamColor,.22),film*.22);

      // Two broken fronts travel from deep water into the bank, then dissipate.
      float foam=0.0;
      if(waterMotion.z<0.0 && depth>.48) {
        float whitecap=smoothstep(.16,.252,swell.x)*smoothstep(.47,.69,flowHeight);
        foam=whitecap*smoothstep(.48,.88,depth)*.57;
      }
      // Both factors are exactly zero outside this shoreline band.
      if(distanceToShore>-1.2 && distanceToShore<9.0) {
        float front = breakers.x;
        vec2 foamUV = vec2(vWorld.z * 0.11 - time * currentSpeed * 0.035,
                         distanceToShore * 0.29 + time * 0.016);
        float mask=foamReady>0.0?texture2D(foamMap,foamUV).r:0.0;
        float fallback=0.0;
        if(foamReady<1.0) fallback=0.5+sin(vWorld.z*3.1+distanceToShore*5.3)*0.3;
        float lace = smoothstep(0.08, 0.53, mix(fallback, mask, foamReady));
        float contact = (1.0 - smoothstep(0.0, 1.1, abs(distanceToShore))) * (0.16 + front * 0.52);
        foam = clamp((front + contact) * lace, 0.0, 0.85)
                 * smoothstep(-1.2, 0.0, distanceToShore)
                 * (1.0 - smoothstep(7.5, 9.0, distanceToShore));
      }
      if(hasPier>0.0 && abs(pier.x)<3.5) {
        float pierContact=(1.0-smoothstep(0.0,.65,abs(pierDistance)))*smoothstep(-.18,0.0,pierDistance);
        float downstream=smoothstep(.4,1.2,pier.y)*(1.0-smoothstep(1.2,7.2,pier.y));
        float spread=.46+max(0.0,pier.y)*.13;
        float wake=exp(-abs(pier.x)/spread)*downstream*(1.0-smoothstep(2.8,3.5,abs(pier.x)));
        if(detailLayers>1.5) {
          float phase=pier.y*3.0-time*currentSpeed*3.5;
          float curl=pier.x+.18*sin(phase);
          float ridge=abs(abs(curl)-.62-.19*pier.y);
          wake+=downstream*(1.0-smoothstep(.0,.30,ridge))*(.48+.29*cos(phase+curl));
          pierContact*=1.0-.30*clamp(pier.y,-1.0,1.0);
        }
        if(pierContact>0.0 || wake>0.0) {
          float pierLace=foamReady>0.0?texture2D(foamMap,pier*.42-vec2(0.0,time*currentSpeed*.13)).r:0.0;
          foam=max(foam,(pierContact*.57+wake*.27)*mix(.6,pierLace,foamReady));
        }
      }
      shaded = mix(shaded, foamColor, foam * 0.78*waterStyle.w);
      gl_FragColor = vec4(shaded, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`
};

export {riverShader};
