import {THREE} from '../engine/three.js';
import {mergeColoredParts} from '../rendering/landmark-geometry.js';
import {WATER_LEVEL,WATERWAYS,shoreX} from '../data/waterways.js';

const box=(size,position,color)=>({geometry:new THREE.BoxGeometry(...size),position,color});

function addWaterfrontMesh(root,name,geometry,material,z) {
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;
  mesh.position.z=z;
  mesh.receiveShadow=true;
  root.add(mesh);
}

function addReservoirDam(root,chapter,surfaces) {
  const material=surfaces.material('潮湿坝体混凝土',{
    map:surfaces.tile('infrastructure_surfaces_v1',0),vertexColors:true,roughness:.87
  });
  const z=76,profile=WATERWAYS.mirror_reservoir;
  for(const side of [-1,1]) {
    const bank=Math.abs(shoreX(side,z,profile)),inner=chapter.roadWidth/2+.8,outer=bank+21;
    const bayCount=4,bayWidth=(bank-inner)/bayCount;
    const parts=[];
    for(let i=0;i<=bayCount;i++) {
      const x=inner+i*bayWidth,bend=(i/bayCount)**2*4;
      const geometry=new THREE.BoxGeometry(1.42,8.1,4.9);
      const positions=geometry.attributes.position;
      for(let j=0;j<positions.count;j++) positions.setZ(j,positions.getZ(j)-.34*positions.getY(j));
      geometry.computeVertexNormals();
      parts.push({geometry,position:[side*x,-3.6,bend],color:'#A0A39A'});
      if(i===bayCount) break;
      const nextBend=((i+1)/bayCount)**2*4;
      const crest=new THREE.BoxGeometry(Math.hypot(bayWidth,nextBend-bend)+.12,1.45,3.35);
      crest.rotateY(-side*Math.atan2(nextBend-bend,bayWidth));
      const crestZ=(bend+nextBend)/2,mid=side*(x+bayWidth/2);
      parts.push({geometry:crest,position:[mid,.28,crestZ],color:'#ABA99B'});
      parts.push(box([bayWidth-1.1,2.15,.42],[mid,-5.52,crestZ+.9],'#596B6B'));
      parts.push(box([bayWidth-1.1,.17,.13],[mid,-4.46,crestZ+.65],'#87938B'));
    }
    const wing=outer-bank,centerX=side*(bank+wing/2);
    parts.push(box([wing+1.2,8.1,5.2],[centerX,-3.62,4.1],'#8F938A'));
    parts.push(box([wing+1.65,.68,5.65],[centerX,.7,4.1],'#A9A99D'));
    parts.push(box([1.25,3.35,6.75],[side*(bank+6),-.65,3.8],'#969B91'));
    addWaterfrontMesh(root,'水库坝肩与多孔泄洪闸',mergeColoredParts(parts),material,z);
  }
}

const DOCK_SPACING=144,QUAY_CHUNK=48,QUAY_STEP=3;
const dockOffset=side=>side===1?33:93;

function createQuayGeometry(side,start,end) {
  const profile=WATERWAYS.blacksand_shipyard,positions=[],uvs=[],indices=[];
  // The top follows the bank. The retaining face enters the water, while
  // the rear edge sinks into the gravel.
  for(let z=start,row=0;z<=end;z+=QUAY_STEP,row++) {
    const edge=shoreX(side,z,profile);
    const station=THREE.MathUtils.euclideanModulo(z-dockOffset(side),DOCK_SPACING);
    const gate=Math.min(station,DOCK_SPACING-station);
    const crest=THREE.MathUtils.lerp(-5.63,-3.85,THREE.MathUtils.smoothstep(gate,3.2,7.2));
    const section=[[-.46,-7.48],[-.46,crest],[1.15,crest],[5.35,-5.65]];
    for(const [column,[offset,height]] of section.entries()) {
      positions.push(edge+side*offset,height,z-start);
      uvs.push((offset+height)/3,z/5);
      if(!row || !column) continue;
      const lower=(row-1)*section.length+column-1,upper=row*section.length+column-1;
      if(side>0) indices.push(lower,upper,lower+1,lower+1,upper,upper+1);
      else indices.push(lower,lower+1,upper,lower+1,upper+1,upper);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createDryDockGeometry() {
  const parts=[
    box([15,.45,9.8],[7.35,1.08,0],'#77918D'),
    box([.38,2.95,7.6],[.16,.14,0],'#728891'),
    box([.44,.22,7.6],[.18,1.68,0],'#A8A48F'),
    box([1.35,3.35,9.8],[14.7,.31,0],'#868B83')
  ];
  for(const side of [-1,1]) {
    parts.push(box([15.5,3.5,2.15],[7.25,.67,side*5.1],'#89918C'));
    parts.push(box([15.8,.42,2.37],[7.22,2.42,side*5.1],'#A6A99B'));
    parts.push(box([14.8,1.45,1.25],[7.7,.76,side*3.85],'#929990'));
    for(const x of [1.15,7.3,13.5]) {
      parts.push({geometry:new THREE.CylinderGeometry(.28,.36,.63,8),position:[x,2.93,side*4.96],color:'#626E6D'});
    }
  }
  for(const z of [-2.76,-1.38,0,1.38,2.76]) {
    parts.push(box([.16,2.95,.12],[-.1,.14,z],'#A6A49A'));
  }
  return mergeColoredParts(parts);
}

function addShipyardDocks(root,chapter,surfaces) {
  const wall=surfaces.structure(0,'#8E9A97');
  const dock=surfaces.material('干船坞钢闸与混凝土',{
    map:surfaces.tile('infrastructure_surfaces_v1',0),vertexColors:true,roughness:.86,metalness:.06
  });
  const dockGeometry=createDryDockGeometry(),profile=WATERWAYS.blacksand_shipyard;
  for(const side of [-1,1]) {
    for(let z=-QUAY_CHUNK;z<chapter.length+18;z+=QUAY_CHUNK) {
      addWaterfrontMesh(root,'沿岸码头墙',createQuayGeometry(side,z,z+QUAY_CHUNK),wall,z);
    }
    for(let z=dockOffset(side);z<chapter.length;z+=DOCK_SPACING) {
      const mesh=new THREE.Mesh(dockGeometry,dock);
      mesh.name='干船坞闸门、坞底和系缆平台';
      mesh.position.set(shoreX(side,z,profile)+side*.28,WATER_LEVEL+.4,z);
      mesh.rotation.y=side===1?0:Math.PI;
      mesh.receiveShadow=true;
      root.add(mesh);
    }
  }
}

// Local +X points inland. The projecting boom reaches over the outer berth,
// leaving the moving fleet in the clear. One shared mesh per terminal.
function harborTerminal() {
  const steel='#62727A',paint='#C87942',concrete='#91958F';
  const parts=[
    box([15,1.2,31],[0,.6,0],concrete),
    box([17,1.95,33],[16,.225,0],concrete),
    box([8,4.85,24],[18,3.64,0],'#B8B5A8'),
    box([8.65,.34,24.6],[18,6.23,0],steel),
    box([2.6,.74,3.5],[18,6.72,5],steel),
    box([.54,.31,31],[-7.3,1.29,0],'#BFB5A0'),
    box([22,.74,1.7],[-4.9,12,0],paint),
    box([3.5,1.95,2],[3.9,13.3,0],steel),
    box([2.4,1.5,1.85],[-6,11,0],'#D0CAB8'),
    box([1.55,.64,1.94],[-6.32,11.15,0],'#354951')
  ];
  for(const z of [-9,-3,3,9]) {
    parts.push(box([.18,3.56,4.1],[13.96,3,z],'#536875'));
    parts.push(box([.85,.18,4.6],[13.68,4.89,z],concrete));
    parts.push(box([.2,.54,4.1],[13.95,5.5,z],'#8BA7AB'));
  }
  for(const z of [-12,-6,0,6,12]) {
    parts.push(box([.63,2.5,.63],[-7.58,.12,z],'#303D40'));
    for(const x of [-6.3,.3]) parts.push(box([.94,3,.94],[x,-1.42,z],steel));
  }
  for(const side of [-1,1]) {
    const z=side*2.5;
    for(const x of [-4.8,2.5]) {
      parts.push(box([.78,9.5,.78],[x,5.95,z],paint));
      parts.push(box([1.45,.9,1.2],[x,1.65,z],steel));
    }
    parts.push(box([9,.83,.93],[-1,10.8,z],paint));
    parts.push(box([.96,.96,6.2],[-1+side*3.48,11.5,0],steel));
    parts.push(box([.48,6.7,.48],[-2,15.6,side*.62],paint));
    for(const end of [-15.4,5.3]) {
      const dx=end+2;
      parts.push({geometry:new THREE.BoxGeometry(Math.hypot(dx,6.4),.13,.13).rotateZ(Math.atan2(-6.4,dx)),
        position:[-2+dx/2,15.5,side*.62],color:steel});
    }
    parts.push(box([.09,4,.09],[-12,9.65,side*.55],steel));
  }
  parts.push(box([1.8,.32,3.1],[-12,7.55,0],paint));
  const cargo=['#9D5640','#487078','#BA995D','#6B8075'];
  for(let i=0;i<4;i++) for(let j=0;j<1+i%3;j++) {
    const x=i<2?-3.6:2.8,z=i%2?9.6:-9.6;
    parts.push(box([2.42,2.4,6],[x,2.42+j*2.46,z],cargo[(i+j)%4]));
  }
  return mergeColoredParts(parts,15);
}

function addHarborTerminals(root,chapter,surfaces) {
  const geometry=surfaces.geometry('harborTerminal',harborTerminal);
  const material=surfaces.material('岸桥与货运栈台',{
    map:surfaces.tile('infrastructure_surfaces_v1',1),vertexColors:true,roughness:.72,metalness:.18
  });
  for(let i=0,z=69;z<chapter.length+40;z+=108,i++) {
    const side=i%2?-1:1;
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name='港口装卸桥';
    mesh.position.set(shoreX(side,z,WATERWAYS.harbor)-side*5,WATER_LEVEL+.13,z);
    mesh.rotation.y=side>0?0:Math.PI;
    mesh.receiveShadow=true;
    root.add(mesh);
  }
}

function addWaterfront(root,chapter,surfaces) {
  if(chapter.biome==='harbor') addHarborTerminals(root,chapter,surfaces);
  if(chapter.biome==='mirror_reservoir') addReservoirDam(root,chapter,surfaces);
  if(chapter.biome==='blacksand_shipyard') addShipyardDocks(root,chapter,surfaces);
}

export {addWaterfront};
