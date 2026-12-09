import {THREE} from '../engine/three.js';
import {box,cylinder,beveledBlock} from './equipment-parts.js';

function tracks(length,spacing,scale=1) {
  const parts=[],half=length/2;
  const shape=new THREE.Shape();
  shape.moveTo(-half+.17,.043);shape.lineTo(half-.18,.043);
  shape.lineTo(half,.25);shape.lineTo(half-.12,.48);
  shape.lineTo(half-.32,.57);shape.lineTo(-half+.34,.57);
  shape.lineTo(-half,.39);shape.lineTo(-half,.22);shape.closePath();
  for(const side of [-1,1]) {
    const x=side*spacing;
    const track=new THREE.ExtrudeGeometry(shape,{depth:.34,bevelSize:.025,bevelThickness:.025,bevelSegments:1,curveSegments:1});
    track.translate(0,0,-.17).rotateY(-Math.PI/2).scale(1,scale,1);
    parts.push({geometry:track,position:[x,0,0],color:'#555953'});
    for(const z of [-.65,-.325,0,.325,.65].map(n=>n*half)) {
      parts.push(cylinder(.177*scale,.177*scale,.07,[x+side*.173,.257*scale,z],'#A39C82','x',8));
      parts.push(cylinder(.082*scale,.082*scale,.034,[x+side*.216,.257*scale,z],'#696D62','x',6));
    }
    for(const z of [-.78,-.52,-.26,0,.26,.52,.78].map(n=>n*half)) {
      parts.push(box([.41,.042,.057],[x,.56*scale,z],'#74796C'));
    }
  }
  return parts;
}

function tankParts() {
  const hull='#858C65',armor='#A2A781',steel='#606B65';
  return [
    ...tracks(2.58,.97),
    beveledBlock(1.89,2.44,.62,.17,[0,.61,0],hull),
    beveledBlock(1.42,1.45,.52,.164,[0,1.13,.02],armor),
    cylinder(.29,.32,.11,[-.19,1.435,-.21],'#6D775B'),
    cylinder(.113,.155,.41,[0,1.32,.77],hull,'z'),
    cylinder(.063,.085,1.02,[0,1.32,1.23],'#A8AB96','z'),
    cylinder(.105,.12,.22,[0,1.32,1.74],steel,'z'),
    cylinder(.074,.074,.012,[0,1.32,1.856],'#313C40','z'),
    box([1.65,.21,.39],[0,.83,-.95],'#6A735A'),
    box([1.35,.07,.11],[0,.51,-1.19],'#A3A086'),
    ...[-1,1].flatMap(side=>[
      box([.29,.12,2.31],[side*.9,.64,0],hull),
      box([.21,.115,.045],[side*.686,.73,-1.18],'#BA6C52'),
      box([.13,.16,.36],[side*.71,.86,-.8],'#768167')
    ]),
    ...[-.81,-.7,-.59].map(z=>box([.91,.036,.054],[0,.96,z],'#545E54'))
  ];
}

function dozerParts() {
  const safety='#C79754',metal='#626D71';
  const parts=[
    ...tracks(1.85,.59,.75),
    beveledBlock(1.33,1.65,.49,.1,[0,.48,-.06],safety),
    beveledBlock(.91,.78,.56,.078,[0,.953,-.5],'#59696D'),
    beveledBlock(1.04,.9,.107,.04,[0,1.27,-.5],safety),
    box([.78,.31,.03],[0,1.035,-.868],'#425965'),
    box([.91,.42,.083],[0,.642,.36],safety),
    cylinder(.046,.069,.41,[.43,.886,.19],metal),
    box([2.34,.12,.29],[0,.107,1.23],'#9A9C8E')
  ];
  for(const x of [-.74,0,.74]) {
    const blade=beveledBlock(.82,.28,.69,.057,[x,.44,1.19-Math.abs(x)*.18],x===0?'#AC935A':'#BA9D63');
    blade.geometry.rotateX(-.19).rotateY(-x*.24);parts.push(blade);
  }
  for(const x of [-.67,.67]) {
    const arm=new THREE.BoxGeometry(.12,.12,.97).rotateX(.2);
    parts.push({geometry:arm,position:[x,.414,.72],color:metal});
    parts.push(box([.088,.36,.076],[x*.68,1.04,-.89],safety));
    parts.push(box([.119,.086,.045],[x*.84,.64,-.87],'#E5C77E'));
  }
  return parts;
}

function boardParts() {
  const deck=beveledBlock(.77,1.76,.13,.035,[0,.14,.16],'#547576');
  const vertices=deck.geometry.attributes.position;
  for(let i=0;i<vertices.count;i++) {
    vertices.setY(i,vertices.getY(i)+Math.max(0,Math.abs(vertices.getZ(i))-.51)**2*.58);
  }
  deck.geometry.computeVertexNormals();
  const parts=[deck,box([.56,.025,1.07],[0,.216,.16],'#4A5350'),
    box([.13,.029,.94],[0,.222,.16],'#9EC7B6')];
  for(const z of [-.42,.72]) {
    parts.push(cylinder(.034,.034,.65,[0,.074,z],'#778389','x',8));
    for(const x of [-.315,.315]) parts.push(cylinder(.076,.076,.091,[x,.076,z],'#414B4C','x',12));
  }
  return parts;
}

export {tankParts,dozerParts,boardParts};
