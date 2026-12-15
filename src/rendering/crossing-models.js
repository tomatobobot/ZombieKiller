import {THREE} from '../engine/three.js';
import {box,cylinder,beveledBlock} from './equipment-parts.js';
import {mergeColoredParts} from './landmark-geometry.js';

const steel='#526578',carbon='#1C2936',silver='#B8CED4',amber='#FFAD34',glass='#183952';
const panel=(size,position,color,angle)=>{
  const part=box(size,position,color);
  part.geometry.rotateZ(angle);
  return part;
};

// Extruded parts have world-unit UVs. Project each face along its dominant
// normal so that the roof, sides and ends each use the full panel.
function skin(part,cell,projection='uv',repeatX=1,repeatY=1) {
  const g=part.geometry,{position:p,normal:n,uv}=g.attributes;
  if(projection!=='uv') g.computeBoundingBox();
  const coord=(i,axis)=>(p.getComponent(i,axis)-g.boundingBox.min.getComponent(axis))/
    Math.max(.0001,g.boundingBox.max.getComponent(axis)-g.boundingBox.min.getComponent(axis));
  for(let i=0;i<p.count;i++) {
    let u=uv.getX(i),v=uv.getY(i);
    if(projection==='box') {
      const x=Math.abs(n.getX(i)),y=Math.abs(n.getY(i)),z=Math.abs(n.getZ(i));
      u=coord(i,x>y && x>z?2:0);
      v=coord(i,y>x && y>z?2:1);
    } else if(projection==='xy') {
      u=coord(i,0);v=coord(i,1);
    }
    uv.setXY(i,u*repeatX,v*repeatY);
  }
  part.cell=cell;part.color='#FFFFFF';
  return part;
}

// Group by surface once per rigid assembly, including repeated parts such as
// windows. Each instance owns its moving transform, never the shared tiles.
function assembleParts(parts) {
  const batches=new Map();
  for(const part of parts) {
    const key=part.cell ?? -1;
    if(!batches.has(key)) batches.set(key,[]);
    batches.get(key).push(part);
  }
  const pieces=Array.from(batches.values(),group=>mergeColoredParts(group));
  const geometry=pieces.length===1?pieces[0]:THREE.mergeGeometries(pieces,true);
  if(pieces.length>1) pieces.forEach(piece=>piece.dispose());
  geometry.userData.cells=[...batches.keys()];
  return geometry;
}
function assembly(library,key,build,atlas) {
  const geometry=library.geometry('passage:'+key,()=>assembleParts(build()));
  const materials=geometry.userData.cells.map(cell=>{
    const options={vertexColors:true,roughness:.48,metalness:.23,envMapIntensity:.5};
    if(cell===-1) return library.material('passage:paint',options);
    const map=library.tile('passage_'+atlas+'_v1',cell);
    return library.material('passage:'+map.name,{...options,map});
  });
  const mesh=new THREE.Mesh(geometry,materials.length===1?materials[0]:materials);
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
  const blue='#2079C3';
  const shield=skin(beveledBlock(1.76,.22,1.48,.09,[0,2.32,-8.04]),1,'box');
  shield.geometry.rotateX(1.09);
  const parts=[skin({geometry:cab(),position:[0,0,0]},0,'xy'),shield,
    cylinder(.3,.26,.1,[0,.93,-10],'#CBD6DE','z',16),
    beveledBlock(1.62,.17,.22,.06,[0,1.08,-9.5],blue),
    box([2.02,1.72,.35],[0,1.46,1.65],carbon)];
  for(const z of [-2.58,5.87]) {
    parts.push(skin(beveledBlock(2.38,8.18,2.38,.32,[0,1.52,z]),0,'box'),
      box([2.05,.42,7.87],[0,.42,z],carbon),
      skin(box([1.53,.16,4.5],[0,2.76,z]),0));
    for(const side of [-1,1]) {
      parts.push(box([.095,.12,7.62],[side*.77,2.64,z],blue),
        box([.045,.29,7.75],[side*1.182,.98,z],blue),
        box([.045,.09,7.78],[side*1.181,1.21,z],'#34B5C8'),
        box([.04,1.7,.79],[side*1.206,1.5,z+2.88],steel));
      for(let n=0;n<7;n++) parts.push(skin(box([.05,.63,.76],[side*1.194,1.84,z-3.03+n*.865]),1));
      for(const dz of [-2.84,2.84]) parts.push(cylinder(.38,.38,.24,[side*.82,.44,z+dz],carbon,'x'));
    }
  }
  return parts;
}

function halls(cell,x,z,height,roof,topV=1) {
  const parts=[];
  for(const side of [-1,1]) {
    // Stop below the photographed skyline. The actual roof catches the
    // chapter lighting and projects out over the glazed facade.
    parts.push(skin(box([15,height,26],[x*side,height/2-.5,z]),cell,'uv',1,topV),
      box([16,.45,27],[x*side,height-.48,z],roof),
      box([16,.22,27],[x*side,height-.79,z],carbon),
      box([16,8,27],[x*side,-4.15,z],steel));
    for(const dz of [-13,-6.5,0,6.5,13]) {
      parts.push(box([.35,height,.35],[side*(x-7.55),height/2-.5,z+dz],roof));
    }
  }
  return parts;
}

function railParts() {
  const parts=halls(3,16,19,10,silver,.79);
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
  const parts=[-1,1].map(side=>box([.12,.08,128],[side*.72,.07,28],silver));
  parts.push(skin(box([2.42,.034,128],[0,.025,28]),2,'uv',1,29));
  return parts;
}

function pressParts() {
  const parts=[skin(beveledBlock(2.52,4.7,1.36,.13,[0,.71,0]),0,'box'),
    box([2.65,.19,4.85],[0,.12,0],carbon),box([2.36,.34,4.6],[0,1.5,0],steel)];
  for(const z of [-1.48,1.48]) parts.push(skin(cylinder(.45,.45,7.5,[0,5.34,z]),2));
  for(let i=-2;i<=2;i++) parts.push(panel([.23,1,.05],[i*.45,.76,-2.36],carbon,-.36));
  return parts;
}

function factoryParts() {
  const parts=halls(3,17,9,13,carbon);
  for(const side of [-1,1]) {
    for(let z=-18;z<=27;z+=9) {
      parts.push(box([1.6,13,1.5],[side*7,3,z],steel),
        skin(box([1.86,.74,1.92],[side*7,1,z]),0),
        cylinder(.6,.6,8,[side*8.7,2,z],silver));
    }
    for(const y of [2.3,4.1,5.9]) parts.push(skin(cylinder(.46,.46,47,[side*8.7,y,4],silver,'z'),y>5?0:2,'uv',1,8));
  }
  parts.push(skin(box([16,1.35,5.3],[0,8.8,0]),0,'uv',6),box([16,.35,5.4],[0,8.3,0],carbon));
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
  const parts=[skin(beveledBlock(3.9,1.99,.84,.13,[0,.85,0]),3,'box'),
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
  const parts=[skin({geometry:hull,position:[0,0,0]},0,'xy'),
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
  const parts=halls(1,24,22,10,silver,.84);
  for(const side of [-1,1]) {
    for(let z=-24;z<60;z+=4) parts.push(box([.3,.17,1.2],[side*6.5,.15,z],'#FFE492'));
    parts.push(box([18,1.2,110],[side*15,-.6,26],steel));
    for(let z=-12;z<60;z+=12) parts.push(box([.52,.04,6],[side*14,.012,z],'#FFFFFF'));
  }
  parts.push(cylinder(1.48,2,12,[17,0,59],silver),
    cylinder(3.47,1.72,1.4,[17,6.4,59],carbon),skin(cylinder(3.62,3.23,2.4,[17,8.3,59]),2,'uv',4),
    cylinder(3.73,3.73,.39,[17,9.62,59],silver),cylinder(.08,.15,2,[17,10.81,59],amber));
  return parts;
}

export {assembly,skin,box,trainParts,railParts,railTrack,pressParts,factoryParts,tunnelParts,tractorParts,jetParts,runwayParts};
