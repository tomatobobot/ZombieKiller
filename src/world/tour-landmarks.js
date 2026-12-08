import {THREE} from '../engine/three.js';

function box(size,position,surface,tilt=0) {
  return {size,position,surface,tilt};
}

const LANDMARKS={
  mirror_reservoir:[
    box([8,3.8,8],[0,-1.75,0],'concrete'),
    box([5.2,7.6,5.8],[0,3.9,0],'concrete'),
    box([6.6,.6,6.5],[0,7.95,0],'steel'),
    box([3.7,4.1,.24],[0,2.24,-2.96],'gate'),
    box([3.7,.18,.14],[0,5.17,-2.99],'amber'),
    box([1.5,2.15,1.5],[0,9.34,0],'steel')
  ],
  redrock_quarry:[
    box([8,1.4,6],[0,.7,0],'concrete'),
    box([1.1,6.8,1.7],[-2.6,4.05,0],'steel'),
    box([1.1,10.1,1.7],[2.6,5.7,0],'steel'),
    box([11.8,.9,2.75],[0,8.55,0],'rust',.5),
    box([11.3,.3,1.65],[0,9.06,0],'gate',.5),
    box([2.9,1.55,2.55],[4.4,11.45,0],'rust')
  ],
  blacksand_shipyard:[
    box([9,4,7],[0,-1.9,0],'concrete'),
    box([1.25,13,1.5],[-3.2,6.5,0],'steel'),
    box([1.25,13,1.5],[3.2,6.5,0],'steel'),
    box([10.6,1.45,2.1],[0,13.4,0],'steel'),
    box([6.8,.38,1.1],[0,12.65,0],'rust'),
    box([2,1.35,1.85],[1.7,12.14,-.2],'rust'),
    box([.13,5.7,.13],[1.7,8.88,-.2],'gate'),
    box([.8,.78,.66],[1.7,5.89,-.2],'amber')
  ],
  rainforest_citadel:[
    box([10.2,1.6,7],[0,.8,0],'moss'),
    box([8.4,1.15,5.5],[0,2.18,0],'concrete'),
    box([2.1,5.5,3.8],[-2.5,5.5,0],'moss'),
    box([2.1,5.5,3.8],[2.5,5.5,0],'concrete'),
    box([7.4,1.2,4.25],[0,8.8,0],'moss'),
    box([6.1,.85,3.5],[0,9.83,0],'concrete'),
    box([4.25,.7,2.8],[0,10.6,0],'moss')
  ]
};

function tourLandmarkParts(biome,surfaces,batch,count) {
  const materials={
    concrete:()=>surfaces.structure(0,'#B8B3A1'),
    steel:()=>surfaces.structure(1,'#8598A2'),
    gate:()=>surfaces.structure(1,'#5C6468'),
    rust:()=>surfaces.structure(1,'#AC855B'),
    moss:()=>surfaces.material('雨林石砌',{map:surfaces.tile('scene_surfaces_v1',1),color:'#A0AC83',roughness:.96}),
    amber:()=>surfaces.material('地图琥珀信号',{color:'#FFBF72',emissive:'#FFAE5E',emissiveIntensity:.55,roughness:.6})
  };
  return LANDMARKS[biome].map(({size,position,surface,tilt},index)=>{
    const geometry=new THREE.BoxGeometry(...size);
    const {uv,normal}=geometry.attributes;
    for(let i=0;i<uv.count;i++) {
      const s=Math.abs(normal.getX(i))>.5?size[2]:size[0];
      const t=Math.abs(normal.getY(i))>.5?size[2]:size[1];
      uv.setXY(i,uv.getX(i)*s/3,uv.getY(i)*t/3);
    }
    if(tilt) geometry.rotateZ(tilt);
    const [x,y,z]=position;
    return {mesh:batch(geometry,materials[surface](),count,biome+' 地标 '+(index+1)),x,y,z};
  });
}

function tourGateway(root,surfaces,roadWidth,{height,width,depth,cap,material,color},light) {
  const wall=material==='moss'?surfaces.material('石城跨路石门',{map:surfaces.tile('scene_surfaces_v1',1),color,roughness:.96})
    :surfaces.structure(material==='concrete'?0:1,color);
  const x=roadWidth/2+width*.6;
  const post=new THREE.BoxGeometry(width,height,depth),beam=new THREE.BoxGeometry(2*x+width,cap,depth*1.15);
  const trim=new THREE.BoxGeometry(width*.65,.23,.16);
  return z=>{
    for(const side of [-1,1]) {
      const column=new THREE.Mesh(post,wall);
      column.position.set(side*x,height/2,z);
      const signal=new THREE.Mesh(trim,light);
      signal.position.set(side*x,height-.9,z-depth/2-.081);
      root.add(column,signal);
    }
    const top=new THREE.Mesh(beam,wall);
    top.position.set(0,height+cap/2,z);
    root.add(top);
  };
}

export {tourLandmarkParts,tourGateway};
