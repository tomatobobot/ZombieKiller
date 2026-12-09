import {THREE} from '../engine/three.js';
import {box,cylinder,beveledBlock,equipmentMesh} from './equipment-parts.js';

const CRATES={
  weapon:{title:'武器补给箱',shell:'#7E8C68',lid:'#A5AA80',stripe:'#D4C58D'},
  overdrive:{title:'狂暴空投箱',shell:'#896445',lid:'#C39052',stripe:'#F0C971'},
  cargo:{title:'悬吊货箱',shell:'#4F877B',lid:'#82AAA0',stripe:'#BCDBB9'}
};

function createSupplyCrate(surfaces,kind) {
  const {title,shell,lid,stripe}=CRATES[kind];
  return equipmentMesh(surfaces,title,()=>{
    const parts=[
      beveledBlock(1.55,1.03,.72,.075,[0,.47,0],shell),
      beveledBlock(1.59,1.06,.16,.04,[0,.88,0],lid),
      box([1.57,.065,1.06],[0,.77,0],'#394349'),
      box([1.38,.18,.025],[0,.61,-.522],stripe),
      box([.33,.13,.034],[0,.61,-.542],'#586264')
    ];
    for(const x of [-.52,.52]) {
      parts.push(box([.17,.09,1.03],[x,.075,0],'#545750'));
      parts.push(box([.13,.045,1.055],[x,.982,0],stripe));
      for(const side of [-1,1]) {
        parts.push(box([.13,.65,.035],[x,.43,side*.526],lid));
        parts.push(box([.105,.14,.055],[x,.755,side*.55],'#C3C5B4'));
      }
    }
    for(const side of [-1,1]) for(const z of [-.31,0,.31]) {
      parts.push(box([.045,.5,.07],[side*.785,.43,z],lid));
    }
    return parts;
  },{roughness:.83,metalness:.16});
}

function createChargeBeacon(surfaces) {
  return equipmentMesh(surfaces,'实体充能信标',()=>[
    cylinder(.32,.44,.19,[0,.095,0],'#505B63'),
    cylinder(.22,.32,.29,[0,.325,0],'#8CACA9'),
    cylinder(.20,.20,.48,[0,.66,0],'#81F3DB'),
    cylinder(.33,.23,.14,[0,.96,0],'#9EC3BA'),
    cylinder(.065,.105,.22,[0,1.14,0],'#AFEFE2'),
    ...[-1,1].flatMap(side=>[
      box([.065,.59,.13],[side*.21,.67,0],'#52666B'),
      box([.11,.09,.14],[side*.23,.27,0],'#AFC3B8')
    ])
  ],{roughness:.52,metalness:.31});
}

const CARGO_HINGE_Y=2.03;
function createCargoSling(surfaces) {
  return equipmentMesh(surfaces,'无人机吊索',()=>[-1,1].flatMap(side=>[-1,1].map(end=>{
    const bottom=new THREE.Vector3(side*.50,1.57-CARGO_HINGE_Y,end*.33);
    const top=new THREE.Vector3(0,0,0);
    const axis=top.clone().sub(bottom);
    const rope=cylinder(.017,.017,axis.length(),bottom.lerp(top,.5).toArray(),'#A3ACA1','y',6);
    rope.geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize()));
    return rope;
  })),{roughness:.87,metalness:.08});
}

export {createSupplyCrate,createChargeBeacon,createCargoSling,CARGO_HINGE_Y};
