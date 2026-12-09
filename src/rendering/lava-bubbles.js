import {THREE} from '../engine/three.js';
import {WATER_LEVEL,shoreX} from '../data/waterways.js';
import {shorelineGLSL} from './shoreline-shader.js';
import {lavaSwellsGLSL} from './lava-shader.js';

const VENT_SPACING=13,VENTS_PER_CHUNK=6;
const RISE=1.05,TEAR=.27,SETTLE=1.45;
const BUBBLE_RADIUS=1.45,PATCH_RADIUS=2.8,DROPLETS=7;

function createVentParts() {
  const positions=[],parts=[],droplets=[];
  function append(source,part,drop=[0,0,0,0]) {
    const geometry=source.index?source.toNonIndexed():source;
    const position=geometry.getAttribute('position');
    for(let i=0;i<position.count;i++) {
      positions.push(position.getX(i),position.getY(i),position.getZ(i));
      parts.push(part);droplets.push(...drop);
    }
    geometry.dispose();if(geometry!==source) source.dispose();
  }
  append(new THREE.SphereGeometry(1,14,7,0,Math.PI*2,0,Math.PI*.5),0);
  append(new THREE.PlaneGeometry(2,2,3,3).rotateX(-Math.PI/2),1);
  for(let i=0;i<DROPLETS;i++) {
    const angle=i*Math.PI*2/DROPLETS;
    const speed=.85+(i*7%5)*.23;
    append(new THREE.IcosahedronGeometry(1),2,[Math.cos(angle)*speed,Math.sin(angle)*speed,4.35+(i*3%7)*.24,.145+(i*5%7)*.014]);
  }
  return {
    position:new THREE.Float32BufferAttribute(positions,3),
    ventPart:new THREE.Float32BufferAttribute(parts,1),
    droplet:new THREE.Float32BufferAttribute(droplets,4)
  };
}

function createVentMaterial({time,shoreProfile,flowMap,flowReady},motion) {
  return new THREE.ShaderMaterial({
    uniforms:{...THREE.UniformsLib.fog,time,shoreProfile,flowMap,flowReady,motion:{value:motion}},
    fog:true,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time;
      uniform float motion;
      attribute vec4 vent;
      attribute float ventPart;
      attribute vec4 droplet;
      varying vec3 vShape;
      varying vec4 vEvent;
      varying vec2 vVentWorld;
      #include <common>
      #include <fog_pars_vertex>
      ${shorelineGLSL}
      ${lavaSwellsGLSL}
      void main() {
        float seed=vent.w;
        float age=mod(time+seed*6.7,mix(4.65,6.85,seed));
        float rise=smoothstep(0.0,${RISE},age);
        float rupture=smoothstep(${RISE},${RISE+TEAR},age);
        float fall=age-${RISE};
        float recoil=max(0.0,fall)/${SETTLE};
        float strength=mix(.80,1.22,seed);
        vec3 local=position;
        float opacity=0.0;
        if(ventPart<.5) {
          float stretch=1.0+.11*sin(position.x*4.0+position.z*5.0+seed*5.0);
          local.xz*=${BUBBLE_RADIUS}*strength*(.32+.80*rise+.16*rupture)*stretch;
          local.y=(position.y*(.06+rise*1.28)*(1.0-rupture)-.085)*strength*motion;
          local.x+=.16*rise*position.y;
          opacity=smoothstep(.0,.28,age)*(1.0-rupture);
        } else if(ventPart<1.5) {
          local.xz*=${PATCH_RADIUS};
          local.y=.048;
          opacity=smoothstep(.0,.16,fall)*(1.0-smoothstep(.20,1.0,recoil));
        } else {
          float flight=fall-(droplet.w-.145)*1.8;
          float t=max(0.0,flight);
          vec2 velocity=mat2(cos(seed*5.0),sin(seed*5.0),-sin(seed*5.0),cos(seed*5.0))*droplet.xy;
          float y=.44+droplet.z*t-6.2*t*t;
          local=position*droplet.w*vec3(.82,1.36,.82)*strength;
          local.xz*=1.0-.42*max(0.0,position.y);
          local.xz+=velocity*(.20+t)*strength;
          local.y+=y*motion;
          opacity=smoothstep(.0,.07,flight)*smoothstep(.0,.20,y)*step(.8,motion);
        }
        if(opacity<=.005) {
          gl_Position=vec4(2.0,2.0,2.0,1.0);
          return;
        }
        vec3 point=vec3(vent.x,vent.y,vent.z)+local;
        vVentWorld=(modelMatrix*vec4(point,1.0)).xz;
        point.y+=lavaSwells(vVentWorld,time).x;
        vShape=position;
        vEvent=vec4(ventPart,opacity,recoil,seed);
        vec4 mvPosition=modelViewMatrix*vec4(point,1.0);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      uniform sampler2D flowMap;
      uniform float flowReady;
      varying vec3 vShape;
      varying vec4 vEvent;
      varying vec2 vVentWorld;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        float opacity=vEvent.y;
        if(opacity<=.005) discard;
        vec3 color;
        if(vEvent.x<.5) {
          float angle=atan(vShape.z,vShape.x+.0001);
          float cracks=sin(angle*5.0+vShape.y*12.0+sin(angle*3.0)*1.9+vEvent.w*7.0);
          vec2 crustUV=vVentWorld*.29+vec2(vEvent.w,vShape.y*.24);
          float cracksFromMap=smoothstep(.21,.68,texture2D(flowMap,crustUV).r);
          float hot=mix(smoothstep(.60,.97,cracks),cracksFromMap,flowReady)*smoothstep(.15,.55,vShape.y);
          float rim=(1.0-smoothstep(.02,.37,vShape.y))*.82;
          float skin=smoothstep(.26,.96,vShape.y)*.19;
          color=mix(vec3(.26,.036,.012),vec3(2.9,.67,.045),clamp(hot+rim+skin,0.0,1.0));
          color*=.87+.33*max(0.0,vShape.x*.4+vShape.y*.7-vShape.z*.3);
        } else if(vEvent.x<1.5) {
          float angle=atan(vShape.z,vShape.x+.0001);
          float radius=length(vShape.xz)+.046*sin(angle*5.0+vEvent.w*5.0)+.029*sin(angle*9.0);
          float front=.20+.75*clamp(vEvent.z,0.0,1.0);
          float crest=1.0-smoothstep(.012,.118,abs(radius-front));
          float trailing=(1.0-smoothstep(.025,.17,abs(radius-front+.14)))*.34;
          float gaps=smoothstep(-.74,.42,sin(angle*3.0-vEvent.z*2.0)+.45*sin(angle*8.0+vEvent.w*8.0));
          opacity*=min(.82,(crest+trailing)*gaps)*(1.0-smoothstep(.83,1.0,radius));
          color=mix(vec3(.84,.105,.013),vec3(2.5,.62,.052),crest*.8);
        } else {
          vec3 normal=normalize(vShape);
          float lit=clamp(dot(normal,vec3(.54,.71,.45)),0.0,1.0);
          float heat=1.0-smoothstep(.34,.76,vEvent.z);
          color=mix(vec3(.77,.078,.008),vec3(3.0,.69,.052),(.24+lit*.76)*heat);
        }
        if(opacity<=.005) discard;
        gl_FragColor=vec4(color,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
}

function addLavaBubbles(root,chapter,profile,uniforms) {
  const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? .58 : 1;
  const material=createVentMaterial(uniforms,motion),parts=createVentParts();
  const count=Math.ceil((chapter.length+72)/VENT_SPACING);
  for(let start=0;start<count;start+=VENTS_PER_CHUNK) {
    const vents=[],bounds=new THREE.Box3(),origin=18+start*VENT_SPACING;
    const length=Math.min(VENTS_PER_CHUNK,count-start);
    for(let j=0;j<length;j++) {
      const i=start+j,side=i%2===0?1:-1;
      const seed=((i*41+chapter.id*23)%97)/96;
      const z=18+i*VENT_SPACING+(i===0?0:(seed-.5)*4);
      const near=chapter.roadWidth/2+3.25;
      const x=side*Math.min(Math.abs(shoreX(side,z,profile))-4,near+seed*2.2);
      const localZ=z-origin;
      vents.push(x,WATER_LEVEL,localZ,seed);
      bounds.expandByPoint(new THREE.Vector3(x-3.05,WATER_LEVEL-.62,localZ-3.05));
      bounds.expandByPoint(new THREE.Vector3(x+3.05,WATER_LEVEL+2.45,localZ+3.05));
    }
    const geometry=new THREE.InstancedBufferGeometry();
    for(const [key,value] of Object.entries(parts)) geometry.setAttribute(key,value);
    geometry.setAttribute('vent',new THREE.InstancedBufferAttribute(new Float32Array(vents),4));
    geometry.instanceCount=length;
    geometry.boundingBox=bounds;
    geometry.boundingSphere=bounds.getBoundingSphere(new THREE.Sphere());
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name='岩浆气泡与熔滴';mesh.position.z=origin;root.add(mesh);
  }
}

export {addLavaBubbles};
