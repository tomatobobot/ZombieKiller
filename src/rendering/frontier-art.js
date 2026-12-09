import {THREE} from '../engine/three.js';
import {crystalGeometry,mergeColoredParts,rubbleGeometry} from './landmark-geometry.js';

const box=(size,position,color)=>({geometry:new THREE.BoxGeometry(...size),position,color});
const rock=(size,position,color)=>({geometry:rubbleGeometry().scale(...size),position,color});

function rover() {
  // The cab faces along the road. The cargo controls and tail lights face the player.
  const cab=new THREE.Shape();
  cab.moveTo(-.44,.54);cab.lineTo(-.44,1.47);cab.lineTo(.43,1.47);
  cab.lineTo(.83,.98);cab.lineTo(1.22,.89);cab.lineTo(1.22,.54);cab.closePath();
  const hull=new THREE.ExtrudeGeometry(cab,{depth:1.32,bevelThickness:.04,bevelSize:.04,bevelSegments:1,curveSegments:1});
  hull.translate(0,0,-.66).rotateY(-Math.PI/2);
  const parts=[
    {geometry:hull,position:[0,0,0],color:'#DB953E'},
    box([1.38,.38,2.64],[0,.53,0],'#99623C'),
    box([1.41,.74,.85],[0,.97,-.89],'#A36B3C'),
    box([1.55,.15,.91],[0,1.4,-.88],'#E6AA49'),
    box([1.66,.16,.17],[0,.47,-1.42],'#4E5558'),
    box([.71,.32,.05],[0,1.02,-1.34],'#24424A'),
    box([.36,.083,.055],[0,1.07,-1.37],'#82CCC7'),
    box([.18,.13,.36],[0,1.58,-.1],'#FFC365'),
    {geometry:new THREE.BoxGeometry(1.18,.57,.035).rotateX(-.66),position:[0,1.24,.64],color:'#526B75'}
  ];
  const track=new THREE.Shape();
  track.moveTo(-.98,.02);track.lineTo(.99,.02);track.lineTo(1.36,.25);track.lineTo(1.27,.52);
  track.lineTo(.89,.66);track.lineTo(-.98,.66);track.lineTo(-1.37,.4);track.lineTo(-1.37,.21);track.closePath();
  for(const side of [-1,1]) {
    const tread=new THREE.ExtrudeGeometry(track,{depth:.37,bevelEnabled:false,curveSegments:1});
    tread.translate(0,0,-.185).rotateY(-Math.PI/2);
    parts.push({geometry:tread,position:[side*.76,0,0],color:'#394145'});
    parts.push(box([.038,.51,.59],[side*.684,1.17,.04],'#3F5861'));
    parts.push(box([.22,.13,.055],[side*.57,.72,-1.34],'#FA6050'));
    parts.push(box([.08,.55,.08],[side*.67,1.12,-1.39],'#E6AF50'));
    parts.push(box([.09,.1,.91],[side*.63,1.53,-.89],'#B89157'));
    for(const z of [-.92,-.46,0,.46,.92]) {
      const wheel=new THREE.CylinderGeometry(.2,.2,.06,8).rotateZ(Math.PI/2);
      parts.push({geometry:wheel,position:[side*.96,.29,z],color:'#747570'});
    }
  }
  for(const z of [-1.12,-.98,-.84]) parts.push(box([.72,.045,.07],[0,1.49,z],'#524D41'));
  return parts;
}

function sporeNest() {
  const parts=[rock([1.27,.67,1.11],[0,.32,0],'#4E5544')];
  for(const [i,[x,z,height]] of [[.08,.08,1.98],[-.63,-.13,1.34],[.64,-.16,1.52],[-.29,.65,1.03],[.49,.58,1.13]].entries()) {
    const stem=new THREE.CylinderGeometry(.17,.28,height,7).rotateZ(x*-.28);
    parts.push({geometry:stem,position:[x*.75,height*.46,z],color:'#7B7350'});
    parts.push(rock([.45,.46,.41],[x,height-.06,z],i===0?'#969151':'#6F7946'));
    parts.push(rock([.25,.22,.19],[x+.06,height+.17,z-.15],'#B9AA64'));
    const root=new THREE.CylinderGeometry(.09,.18,.95,6).rotateZ(-Math.PI/2+x*.45).rotateY(i*1.8);
    parts.push({geometry:root,position:[x*1.25,.22,z*1.1],color:'#69634B'});
  }
  return parts;
}

function crystalCore() {
  const parts=[rock([.88,.51,.8],[0,.25,0],'#596077')];
  for(const [x,z,height,width,tilt,color] of [
    [.04,.02,2.3,.42,-.12,'#74CFEC'],[-.4,-.09,1.53,.28,.32,'#408EB6'],
    [.39,.17,1.58,.29,-.37,'#9CC7E9'],[.04,-.44,.88,.24,.12,'#557AC1']
  ]) {
    const geometry=crystalGeometry().scale(width,height,width).rotateZ(tilt).rotateY(x*3);
    parts.push({geometry,position:[x,.13,z],color});
  }
  return parts;
}

const MODELS={
  convoy:{parts:rover,name:'实体履带维修车',tile:'infrastructure_surfaces_v1',cell:1,roughness:.64,metalness:.28},
  nest:{parts:sporeNest,name:'实体孢巢',tile:'scene_surfaces_v1',cell:1,roughness:.9,metalness:0},
  crystals:{parts:crystalCore,name:'实体可击碎晶核',tile:'scene_surfaces_v1',cell:2,roughness:.35,metalness:.26,glow:.42}
};

function createFrontierModel(surfaces,kind) {
  const {parts,name,tile,cell,roughness,metalness,glow}=MODELS[kind];
  const geometry=mergeColoredParts(parts(),1.6);
  geometry.computeBoundingBox();
  const material=new THREE.MeshStandardMaterial({
    map:surfaces.tile(tile,cell),vertexColors:true,roughness,metalness,envMapIntensity:.4
  });
  if(glow) {
    // The cyan facets remain readable inside the dark cave without local lights.
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * ${glow};`);
    };
    material.customProgramCacheKey=()=>`frontier-objective-glow:${glow}`;
  }
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;
  mesh.receiveShadow=true;
  return mesh;
}

export {createFrontierModel};
