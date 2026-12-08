import {THREE} from '../engine/three.js';
import {createContainerStack} from './industrial-props.js';

function box(size,position,color) {return {geometry:new THREE.BoxGeometry(...size),position,color};}
function barrel(top,bottom,height,position,color,sideways=false) {
  const geometry=new THREE.CylinderGeometry(top,bottom,height,10,1);
  if(sideways) geometry.rotateZ(Math.PI/2);
  return {geometry,position,color};
}
function stone(size,position,color) {
  return {geometry:new THREE.IcosahedronGeometry(1,1).scale(...size),position,color};
}

function rescueVan() {
  // Extrude a continuous side profile rather than stacking rectangular volumes.
  const side=new THREE.Shape();
  side.moveTo(-1.83,.43);
  side.lineTo(-1.83,1.94);
  side.quadraticCurveTo(-1.78,2.03,-1.65,2.03);
  side.lineTo(.48,2.03);
  side.quadraticCurveTo(.66,2.02,.76,1.84);
  side.lineTo(1.18,1.28);
  side.lineTo(1.65,1.19);
  side.quadraticCurveTo(1.84,1.16,1.84,.91);
  side.lineTo(1.84,.43);
  side.lineTo(1.43,.43);
  side.quadraticCurveTo(1.4,.78,1.11,.78);
  side.quadraticCurveTo(.79,.78,.77,.43);
  side.lineTo(-.75,.43);
  side.quadraticCurveTo(-.79,.78,-1.1,.78);
  side.quadraticCurveTo(-1.4,.78,-1.44,.43);
  side.closePath();
  const body=new THREE.ExtrudeGeometry(side,{depth:1.84,steps:1,curveSegments:3,bevelEnabled:true,
    bevelThickness:.044,bevelSize:.044,bevelSegments:2});
  body.translate(0,0,-.92).rotateY(Math.PI/2);
  const uv=body.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*.45,uv.getY(i)*.45);
  const windshield=box([1.65,.58,.035],[0,1.57,-.99],'#354953');
  windshield.geometry.rotateX(.64);
  return [
    {geometry:body,position:[0,0,0],color:'#D9DFD4'},windshield,
    box([1.88,.18,.22],[0,.46,-1.86],'#42494A'),
    box([.71,.24,.07],[0,.83,-1.865],'#3B484D'),
    box([.81,.105,.27],[0,2.1,.21],'#C87544'),
    ...[-1,1].flatMap(direction=>[
      box([.025,.12,2.68],[direction*.969,.82,.09],'#AD624A'),
      box([.033,.43,.72],[direction*.958,1.59,-.41],'#3A515C'),
      box([.028,.45,.88],[direction*.958,1.55,.66],'#59717D'),
      box([.47,.2,.065],[direction*.59,.99,-1.862],'#CCD7C9'),
      box([.18,.36,.05],[direction*.72,.93,1.868],'#A35745'),
      ...[-1.1,1.1].flatMap(z=>[
        barrel(.383,.383,.29,[direction*.84,.385,z],'#262C30',true),
        barrel(.202,.202,.045,[direction*1,.385,z],'#828C8B',true)
      ])
    ])
  ];
}

const designs={
  0:rescueVan,
  1:()=>[
    ...[-1,1].flatMap(side=>[0,1,2].map(i=>stone([.58,.25,.42],[side*(.52+i*.78),.21+(i%2)*.12,.6],'#98896A'))),
    ...[-1,0,1].map(i=>stone([.7,.25,.46],[i*.92,.56,.52],'#B6A37E')),
    box([.23,1.9,.23],[.51,1.01,-.5],'#6E7369'),box([.58,.38,.44],[.51,2.08,-.52],'#E7AE61')
  ],
  3:()=>[
    box([3.3,1.98,2.95],[0,1,0],'#A1BCC0'),box([3.56,.22,3.2],[0,2.08,0],'#E2EDED'),
    box([1.1,1.71,.1],[.65,.92,-1.5],'#738D98'),box([1.04,.56,.09],[-.6,1.36,-1.51],'#364F66'),
    box([.09,.58,1.2],[1.67,1.39,.16],'#495B6E'),box([.85,.49,.9],[-.57,2.43,.52],'#929FA4'),
    barrel(.039,.066,1.36,[.87,2.87,.38],'#BECAD1'),box([.27,.27,.29],[.87,3.54,.38],'#FFB884')
  ],
  4:()=>[
    stone([1.03,.54,.9],[-1.17,.48,.1],'#AC8B6B'),stone([.96,.62,.91],[1.18,.57,.17],'#AA876C'),
    stone([.74,.8,.78],[-1.32,1.05,.07],'#BB9B79'),stone([.76,.71,.79],[1.21,1,.13],'#BD9C7E'),
    {geometry:new THREE.TorusGeometry(1.24,.43,7,16,Math.PI).scale(1,1.1,1.15),position:[-.05,1.08,.07],color:'#C1A17C'},
    stone([.6,.43,.53],[.15,2.55,.08],'#B4916C')
  ],
  5:()=>[
    box([3.3,.44,2.8],[0,.22,0],'#6D6161'),barrel(.67,1.06,2.05,[-.56,1.45,.28],'#695958'),
    barrel(.83,.83,.27,[-.56,2.56,.28],'#BC8162'),barrel(.4,.44,2.62,[1.01,1.65,.48],'#5B5252'),
    barrel(.45,.45,.24,[1.01,2.99,.48],'#A8836D'),box([1.02,1.02,1.07],[.76,.86,-.72],'#B68564'),
    barrel(.21,.21,1.55,[.15,1.41,-.73],'#C6A688',true)
  ],
  6:()=>[
    box([3.15,.34,2.65],[0,.17,0],'#777D65'),
    ...[-.79,.79].flatMap(x=>[
      barrel(.56,.57,1.66,[x,1.17,.29],'#788B62'),stone([.55,.31,.55],[x,2.02,.29],'#A6AB7B'),
      barrel(.61,.61,.15,[x,.56,.29],'#576753'),barrel(.21,.21,.48,[x,2.38,.29],'#98A18C')
    ]),
    box([2.2,.48,.58],[0,.55,-.76],'#5C7150'),box([.55,.17,.1],[0,.65,-1.08],'#D9CA70')
  ],
  7:()=>[
    box([2.6,.48,2.56],[0,.24,0],'#646D82'),barrel(.29,.44,2.48,[0,1.65,.1],'#8594AC'),
    box([1.31,.5,.76],[0,2.94,0],'#9BACBA'),box([.86,.13,.12],[0,2.93,-.43],'#AFBAD8'),
    {geometry:new THREE.TorusGeometry(.79,.12,6,16),position:[0,3.57,0],color:'#708DAD'},
    barrel(.075,.089,1.36,[0,3.56,.09],'#B2BECE')
  ]
};

const names={0:'立体救援车',1:'实体沙袋与路标灯',3:'冰岸观测站',4:'风化石拱',5:'铸造冷却站',6:'岸边净化设备',7:'通信中继塔'};

function createBankProp(index,surfaces) {
  if(index===2) return createContainerStack(surfaces);
  const parts=designs[index]().map(({geometry:source,position,color})=>{
    const geometry=source.index?source.toNonIndexed():source;
    if(geometry!==source) source.dispose();
    geometry.translate(...position);
    const rgb=new THREE.Color(color),positions=geometry.attributes.position;
    const colors=new Float32Array(positions.count*3);
    for(let i=0;i<positions.count;i++) {
      const shade=.92+.08*Math.min(1,positions.getY(i)/1.5);
      colors.set([rgb.r*shade,rgb.g*shade,rgb.b*shade],i*3);
    }
    geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    return geometry;
  });
  const geometry=THREE.mergeGeometries(parts);
  parts.forEach(part=>part.dispose());
  geometry.computeBoundingSphere();
  const rock=index===1 || index===4;
  const map=index===4?surfaces.tile('terrain_rock_surfaces_v1',2):surfaces.tile('infrastructure_surfaces_v1',rock?0:1);
  const material=new THREE.MeshStandardMaterial({map,
    vertexColors:true,roughness:rock?.93:.72,metalness:rock?0:.18});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.receiveShadow=true;
  mesh.name=names[index];
  return mesh;
}

export {createBankProp};
