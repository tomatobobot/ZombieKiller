import {THREE} from '../engine/three.js';
import {box,beveledBlock,equipmentMesh} from './equipment-parts.js';

function createLaunchRamp(surfaces) {
  return equipmentMesh(surfaces,'实体滑翔跳台',()=>{
    const deck=new THREE.Shape();
    deck.moveTo(-1.12,.04);
    deck.lineTo(1.02,.04);deck.lineTo(1.02,.71);deck.lineTo(-1.12,.07);
    deck.closePath();
    const wedge=new THREE.ExtrudeGeometry(deck,{depth:2.1,bevelEnabled:false,curveSegments:1});
    wedge.translate(0,0,-1.05).rotateY(-Math.PI/2);
    const parts=[{geometry:wedge,position:[0,0,0],color:'#7B8581'}];
    for(const x of [-.99,.99]) {
      const lip=box([.115,.074,2.2],[x,.426,-.06],'#D4A15B');
      lip.geometry.rotateX(-.291);
      parts.push(lip);
    }
    for(const z of [-.54,-.05,.44,.93]) {
      const grip=box([1.81,.025,.038],[0,.409+z*.299,z],'#A2A99D');
      grip.geometry.rotateX(-.291);
      parts.push(grip);
    }
    return parts;
  },{roughness:.87});
}

function createSpeedPlate(surfaces) {
  return equipmentMesh(surfaces,'实体加速带底板',()=>[
    beveledBlock(2.1,2.5,.125,.034,[0,.061,0],'#677B87'),
    beveledBlock(1.66,2.23,.07,.02,[0,.107,0],'#405761'),
    ...[-.925,.925].map(x=>box([.07,.035,2.16],[x,.141,0],'#92B8B5'))
  ],{roughness:.64,metalness:.35});
}

export {createLaunchRamp,createSpeedPlate};
