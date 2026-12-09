import {THREE} from '../engine/three.js';
import {beveledBlock,box,cylinder,equipmentMesh} from './equipment-parts.js';
import {mergeColoredParts} from './landmark-geometry.js';

const AIRFRAMES={
  scout:{name:'侦察无人机',shell:'#939D97',accent:'#D5BB68',width:.68,length:1.12,height:.36,
    front:[.74,.57],rear:[.65,-.61],rotorRadius:.30,rotorY:.24,rate:22,muzzle:[0,-.16,.81]},
  supply:{name:'补给无人机',shell:'#758D75',accent:'#D5B76B',width:.91,length:1.27,height:.44,
    front:[.88,.59],rear:[.88,-.62],rotorRadius:.306,rotorY:.245,rate:18,muzzle:[0,-.18,.86]},
  assault:{name:'强袭无人机',shell:'#9B8B70',accent:'#B98154',width:.94,length:1.39,height:.46,
    front:[.80,.68],rear:[.87,-.64],rotorRadius:.34,rotorY:.26,rate:21,muzzle:[0,-.19,1.04]}
};
const FRAME='#363E42', RUBBER='#252C30', ALLOY='#787F7C', GLASS='#315663';
const AIM_LIGHT='#9AADC0', PORT_LIGHT='#B65443', STARBOARD_LIGHT='#5C9B78';
const _rotorPose=new THREE.Object3D();

function shell(width,length,height,color) {
  const w=width/2-.045,z=length/2-.045;
  const shape=new THREE.Shape();
  shape.moveTo(-w*.67,-z);shape.lineTo(w*.67,-z);shape.lineTo(w,-z*.59);
  shape.lineTo(w,z*.48);shape.lineTo(w*.60,z);shape.lineTo(-w*.60,z);
  shape.lineTo(-w,z*.48);shape.lineTo(-w,-z*.59);shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:height-.09,curveSegments:1,bevelThickness:.045,bevelSize:.045,bevelSegments:1});
  geometry.translate(0,0,-(height-.09)/2).rotateX(Math.PI/-2).rotateY(Math.PI);
  return {geometry,position:[0,.035,0],color};
}

function brace(parts,a,b,width,depth,color) {
  const axis=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
  const part=box([width,axis.length(),depth],a.map((value,i)=>(value+b[i])*.5),color);
  part.geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize()));
  parts.push(part);
}

function rotorMounts({front,rear,rotorY}) {
  return [front,rear].flatMap(([x,z],row)=>[-1,1].map((side,column)=>({
    x:side*x,y:rotorY,z,direction:(row+column)%2===0?1:-1
  })));
}

function droneParts(spec,kind,mounts,armed) {
  const {width:w,length:l,height:h,shell:paint,accent,rotorRadius:r,rotorY:y,muzzle}=spec;
  const parts=[
    shell(w,l,h,paint),
    beveledBlock(w*.84,l*.78,.16,.043,[0,-.09,0],FRAME),
    beveledBlock(w*.72,l*.63,.12,.031,[0,h/2+.05,-.06],paint),
    box([w*.65,.13,.039],[0,.055,-l/2-.007],RUBBER),
    cylinder(.112,.128,.14,[0,-.034,l/2+.036],FRAME,'z'),
    cylinder(.073,.082,.033,[0,-.034,l/2+.118],GLASS,'z',12),
    cylinder(.031,.038,.009,[.023,-.012,l/2+.137],AIM_LIGHT,'z',8)
  ];
  for(let i=-2;i<=2;i++) parts.push(box([.024,.084,.018],[i*w*.108,.056,-l/2-.032],ALLOY));
  for(const side of [-1,1]) {
    const skidX=side*w*.5,skidY=kind==='supply'?-.22:-.265;
    const lamp=side>0?PORT_LIGHT:STARBOARD_LIGHT;
    const railColor=kind==='supply'?accent:FRAME;
    brace(parts,[side*w*.32,-.09,-.31],[skidX,skidY,-.33],.05,.054,ALLOY);
    brace(parts,[side*w*.32,-.09,.31],[skidX,skidY,.34],.05,.054,ALLOY);
    parts.push(beveledBlock(.079,l*.82,.055,.018,[skidX,skidY,0],railColor));
    parts.push(box([w*.23,.026,.35],[side*w*.32,h/2+.071,.09],accent));
    parts.push(box([.077,.062,.032],[side*w*.28,.133,-l/2-.017],lamp));
  }
  for(const {x,z} of mounts) {
    const side=Math.sign(x),rootZ=z*.61;
    brace(parts,[side*w*.36,-.022,rootZ],[x,y-.115,z],kind==='assault'?.145:.106,.088,paint);
    brace(parts,[side*w*.32,-.094,rootZ+.045],[x,y-.172,z],.048,.05,FRAME);
    parts.push(cylinder(.117,.092,.17,[x,y-.112,z],FRAME,'y',12));
    parts.push(cylinder(.093,.107,.056,[x,y-.02,z],ALLOY,'y',12));
    if(kind==='supply') {
      // A short, open duct with two lips and solid spokes supports each motor.
      const duct=new THREE.LatheGeometry([
        new THREE.Vector2(r+.015,-.081),new THREE.Vector2(r+.065,-.075),
        new THREE.Vector2(r+.066,.053),new THREE.Vector2(r+.035,.067),
        new THREE.Vector2(r+.014,.043),new THREE.Vector2(r+.015,-.081)
      ],16);
      parts.push({geometry:duct,position:[x,y,z],color:paint});
      for(const direction of [-1,1]) {
        brace(parts,[x,y-.106,z],[x+direction*(r+.04),y-.06,z],.047,.042,FRAME);
        brace(parts,[x,y-.106,z],[x,y-.06,z+direction*(r+.04)],.045,.046,FRAME);
      }
    }
    if(kind==='assault') {
      parts.push(beveledBlock(.22,.33,.14,.035,[x,y-.18,z],paint));
    }
  }
  if(kind==='supply') {
    parts.push(beveledBlock(.66,.65,.22,.04,[0,-.17,-.12],FRAME));
    parts.push(box([.46,.073,.049],[0,-.17,-.47],accent));
  }
  if(armed) {
    const [,barrelY,tip]=muzzle;
    const length=kind==='assault'?.39:.25;
    parts.push(beveledBlock(kind==='assault'?.32:.20,.36,.18,.036,[0,barrelY,.36],FRAME));
    parts.push(cylinder(.052,.066,length,[0,barrelY,tip-length/2],ALLOY,'z',10));
    parts.push(cylinder(.039,.044,.013,[0,barrelY,tip+.003],RUBBER,'z',10));
  } else {
    parts.push(cylinder(.11,.135,.074,[0,-.22,0],ALLOY,'y',10));
  }
  return parts;
}

function propellerGeometry(direction) {
  const parts=[cylinder(.18,.21,.13,[0,0,0],ALLOY,'y',10)];
  const blade=new THREE.Shape();
  blade.moveTo(0,.12);blade.lineTo(-.11,.42);blade.lineTo(-.12,.79);
  blade.lineTo(-.077,.98);blade.lineTo(.022,1);blade.lineTo(.10,.79);
  blade.lineTo(.15,.36);blade.closePath();
  for(const angle of [0,Math.PI]) {
    const geometry=new THREE.ExtrudeGeometry(blade,{depth:.055,bevelEnabled:false,curveSegments:1});
    geometry.rotateX(-Math.PI/2).translate(0,-.022,0).rotateZ(direction*.19).rotateY(angle);
    parts.push({geometry,position:[0,0,0],color:'#454B4C'});
    const tip=box([.084,.058,.062],[0,0,0],'#C9B77D');
    tip.geometry.translate(-.025,0,-.934).rotateZ(direction*.19).rotateY(angle);
    parts.push(tip);
  }
  return mergeColoredParts(parts);
}

function createDroneBody(surfaces,kind,{armed=true}={}) {
  const spec=AIRFRAMES[kind],mounts=rotorMounts(spec);
  const title=armed?spec.name:`${spec.name} · 吊运`;
  const hull=equipmentMesh(surfaces,title,()=>droneParts(spec,kind,mounts,armed),{roughness:.64,metalness:.24});
  const plastic=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.76,metalness:.14});
  const rotorPairs=[1,-1].map(direction=>{
    const name=direction===1?'顺时针桨叶':'逆时针桨叶';
    const geometry=surfaces?surfaces.geometry(name,()=>propellerGeometry(direction)):propellerGeometry(direction);
    const mesh=new THREE.InstancedMesh(geometry,plastic,2);
    mesh.name=name;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.userData.dispose=()=>mesh.dispose();
    const pair=mounts.filter(mount=>mount.direction===direction);
    const reach=Math.max(...pair.map(({x,z})=>Math.hypot(x,z)))+spec.rotorRadius*1.05;
    mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,spec.rotorY,0),reach);
    hull.add(mesh);
    return {mesh,direction,mounts:pair};
  });
  hull.userData.flight={
    rotorPairs,radius:spec.rotorRadius,rate:spec.rate,phase:0,muzzle:spec.muzzle,
    reduced:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
  };
  poseRotors(hull.userData.flight);
  return hull;
}

function poseRotors({rotorPairs,phase,radius}) {
  _rotorPose.scale.setScalar(radius);
  for(const {mesh,mounts,direction} of rotorPairs) {
    for(let i=0;i<mounts.length;i++) {
      const {x,y,z}=mounts[i];
      _rotorPose.position.set(x,y,z);
      _rotorPose.rotation.y=direction*phase+i*1.12+direction*.38;
      _rotorPose.updateMatrix();
      mesh.setMatrixAt(i,_rotorPose.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  }
}

function updateDroneRotors(hull,dt,effort=0) {
  if(dt<=0) return;
  const flight=hull.userData.flight;
  // Keep apparent blade speed below the aliasing threshold of the mobile frame cap.
  flight.phase=(flight.phase+dt*flight.rate*(flight.reduced?.51:1)*(1+effort*.12))% (Math.PI*2);
  poseRotors(flight);
}

export {createDroneBody,updateDroneRotors};
