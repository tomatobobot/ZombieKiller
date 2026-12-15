import {THREE} from '../engine/three.js';
import {box,cylinder,beveledBlock} from './equipment-parts.js';
import {mergeColoredParts} from './landmark-geometry.js';

const steel='#526578',carbon='#1C2936',silver='#B8CED4',amber='#FFAD34',glass='#183952';
const panel=(size,position,color,angle)=>{
  const part=box(size,position,color);
  part.geometry.rotateZ(angle);
  return part;
};

// Only the rigid assemblies are cached. No moving transforms or lamp colours
// are shared between attempts, and each assembly needs one draw.
function assembly(library,key,build) {
  const geometry=library.geometry('passage:'+key,()=>mergeColoredParts(build()));
  const material=library.material('passage:paint',{vertexColors:true,roughness:.48,metalness:.23,envMapIntensity:.5});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.receiveShadow=true;
  mesh.name=key;
  return mesh;
}

// A sequence of elliptical cross sections forms a tapered streamlined cab.
// Both the body and windscreen face the approaching player (-Z).
function cab() {
  const sections=[[0,.30,.93,.26],[.45,.78,1,.53],[1.36,1.07,1.2,.79],
    [2.68,1.18,1.5,1.13],[3.42,1.19,1.53,1.2]];
  const positions=[],uv=[],indices=[];
  for(let i=0;i<sections.length;i++) {
    const [z,rx,y,ry]=sections[i];
    for(let j=0;j<=16;j++) {
      const a=Math.PI*2*j/16;
      positions.push(rx*Math.cos(a),y+ry*Math.sin(a),z-10);
      uv.push(j/16,i/4);
      if(!i || !j) continue;
      const k=i*17+j;
      indices.push(k-18,k-17,k,k-18,k,k-1);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return geometry;
}

function trainParts() {
  const white='#EAF1F2',blue='#2079C3';
  const shield=beveledBlock(1.76,.22,1.48,.09,[0,2.32,-8.04],glass);
  shield.geometry.rotateX(1.09);
  const parts=[{geometry:cab(),position:[0,0,0],color:white},shield,
    cylinder(.3,.26,.1,[0,.93,-10],blue,'z',16),
    beveledBlock(1.62,.17,.22,.06,[0,1.08,-9.5],blue),
    box([2.02,1.72,.35],[0,1.46,1.65],carbon)];
  for(const z of [-2.58,5.87]) {
    parts.push(beveledBlock(2.38,8.18,2.38,.32,[0,1.52,z],white),
      box([2.05,.42,7.87],[0,.42,z],carbon),
      box([1.53,.16,4.5],[0,2.76,z],silver));
    for(const side of [-1,1]) {
      parts.push(box([.095,.12,7.62],[side*.77,2.64,z],blue),
        box([.045,.29,7.75],[side*1.182,.98,z],blue),
        box([.045,.09,7.78],[side*1.181,1.21,z],'#34B5C8'),
        box([.04,1.7,.79],[side*1.206,1.5,z+2.88],steel));
      for(let n=0;n<7;n++) parts.push(box([.05,.63,.76],[side*1.194,1.84,z-3.03+n*.865],glass));
      for(const dz of [-2.84,2.84]) parts.push(cylinder(.38,.38,.24,[side*.82,.44,z+dz],carbon,'x'));
    }
  }
  return parts;
}

function railParts() {
  const parts=[];
  for(const side of [-1,1]) {
    for(let z=-28;z<94;z+=14) {
      parts.push(box([.18,12,.18],[side*7,5,z],steel),
        box([.46,.67,.46],[side*7,0,z],carbon));
      if(side===1) parts.push(box([14.3,.22,.25],[0,10.92,z],steel));
    }
  }
  return parts;
}

function railTrack() {
  const parts=[-1,1].map(side=>box([.18,.08,128],[side*.8,.07,28],silver));
  for(let z=-36;z<92;z+=1.24) parts.push(box([2.28,.034,.25],[0,.025,z],carbon));
  return parts;
}

function pressParts() {
  const parts=[beveledBlock(2.52,4.7,1.36,.13,[0,.71,0],amber),
    box([2.65,.19,4.85],[0,.12,0],carbon),box([2.36,.34,4.6],[0,1.5,0],steel)];
  for(const z of [-1.48,1.48]) parts.push(cylinder(.45,.45,7.5,[0,5.34,z],silver));
  for(let i=-2;i<=2;i++) parts.push(panel([.23,1,.05],[i*.45,.76,-2.36],carbon,-.36));
  return parts;
}

function factoryParts() {
  const parts=[];
  for(const side of [-1,1]) {
    for(let z=-18;z<=27;z+=9) {
      parts.push(box([1.6,13,1.5],[side*7,3,z],steel),
        box([1.86,.74,1.92],[side*7,1,z],amber),
        cylinder(.6,.6,8,[side*8.7,2,z],silver));
    }
    for(const y of [2.3,4.1,5.9]) parts.push(cylinder(.46,.46,47,[side*8.7,y,4],y>5?amber:steel,'z'));
  }
  parts.push(box([16,1.35,5.3],[0,8.8,0],carbon),box([16,.35,5.4],[0,8.3,0],amber));
  return parts;
}

function tunnelParts() {
  const parts=[];
  for(let z=-27;z<=45;z+=6) {
    parts.push({geometry:new THREE.TorusGeometry(7.55,.21,6,24,Math.PI),position:[0,2.65,z],color:silver});
    for(const side of [-1,1]) parts.push(box([.42,4,.42],[side*7.55,.75,z],steel));
  }
  for(const side of [-1,1]) for(const y of [1,2.7,5.65]) {
    parts.push(box([.14,.16,72],[side*(y>5?6.95:7.54),y,9],steel));
  }
  return parts;
}

function tractorParts() {
  const parts=[beveledBlock(3.9,1.99,.84,.13,[0,.85,0],amber),
    box([2.12,1.05,1.83],[.46,1.73,0],glass),box([2.31,.14,2],[.46,2.31,0],silver),
    cylinder(.14,.14,.24,[.34,2.49,0],'#FF6F1E')];
  for(const side of [-1,1]) {
    for(const dz of [-.92,.92]) parts.push(cylinder(.5,.5,.29,[side*1.27,.51,dz],carbon,'z',12));
    parts.push(box([.17,1.1,1.89],[.46+side*.98,1.73,0],steel),
      box([.38,.22,.12],[side*1.54,.9,-.99],'#FFF5D8'));
  }
  return parts;
}

function jetParts() {
  // Lathe from the tail to the nose, with the flight axis pointing along +X.
  const profile=[[-10.5,0],[-10,.25],[-8,.86],[-6.5,1.12],[6.5,1.12],[7.4,1.03],[8.4,.76],[9,.43],[9.27,0]];
  const hull=new THREE.LatheGeometry(profile.map(([x,r])=>new THREE.Vector2(r,x)),16).rotateZ(-Math.PI/2);
  const parts=[{geometry:hull,position:[0,0,0],color:'#F5F8FA'},
    panel([2.32,3.18,.29],[-8.46,1.75,0],'#2577CD',.41)];
  for(const side of [-1,1]) {
    const cockpit=box([1.13,.43,.16],[7.91,.37,side*.79],glass);
    cockpit.geometry.rotateY(side*.29);parts.push(cockpit);
    for(let i=0;i<18;i++) parts.push(box([.24,.33,.08],[-5.6+i*.69,.31,side*1.07],glass));
    parts.push(box([12.7,.16,.07],[0,.01,side*1.11],'#277DC0'),
      cylinder(.58,.58,.06,[2.31,-.7,side*4],carbon,'x',12));
    const wing=box([3.5,.21,10],[-1.5,0,side*5],silver);
    wing.geometry.rotateY(-side*.41);parts.push(wing);
    parts.push(cylinder(.72,.72,2.97,[.8,-.7,side*4],steel,'x',12),
      box([2.1,.18,4.1],[-8.1,.54,side*2],'#428AC1'));
  }
  return parts;
}

function runwayParts() {
  const parts=[];
  for(const side of [-1,1]) {
    for(let z=-24;z<60;z+=4) parts.push(box([.3,.17,1.2],[side*6.5,.15,z],'#FFE492'));
    parts.push(box([18,1.2,110],[side*15,-.6,26],steel));
    for(let z=-12;z<60;z+=12) parts.push(box([.52,.04,6],[side*14,.012,z],'#FFFFFF'));
  }
  parts.push(cylinder(1.82,2.6,20,[17,3,58],silver),
    cylinder(4.27,2.25,2.1,[17,13,58],carbon),cylinder(4.4,3.8,2.56,[17,15,58],glass),
    cylinder(4.51,4.51,.43,[17,16.45,58],silver),cylinder(.08,.15,4,[17,18.67,58],amber));
  return parts;
}

export {assembly,box,trainParts,railParts,railTrack,pressParts,factoryParts,tunnelParts,tractorParts,jetParts,runwayParts};
