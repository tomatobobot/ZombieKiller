import {box,cylinder,equipmentMesh} from '../rendering/equipment-parts.js';

function createTreatmentSilo(surfaces) {
  return equipmentMesh(surfaces,'废弃水处理罐',()=>{
    const shell=cylinder(2.27,2.57,12.1,[0,6.32,0],'#838C75','y',18);
    const uv=shell.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*4,uv.getY(i)*3);
    const parts=[
      box([6.3,.86,5.9],[0,-.22,0],'#7C8174'),
      shell,
      cylinder(1.85,2.33,.83,[0,12.74,0],'#7B8474','y',18),
      cylinder(2.39,2.41,.23,[0,11.58,0],'#A1A189','y',18),
      cylinder(2.5,2.51,.26,[0,2.44,0],'#74796A','y',18),
      cylinder(.72,.75,.41,[-.75,13.18,.35],'#A2A289'),
      cylinder(.154,.177,3.3,[.86,14.6,.19],'#777D70'),
      cylinder(.13,.13,9.52,[-2.41,5.81,.32],'#AC9A6C'),
      cylinder(.27,.26,4.3,[2.71,3.03,.16],'#75806F'),
      cylinder(.27,.27,1.2,[2.19,5.2,.16],'#75806F','x'),
      box([.48,.74,.12],[.54,6.72,-2.45],'#C1AD74'),
      box([1.5,.12,.78],[-2.34,10.31,.24],'#747B6B')
    ];
    for(const x of [-1.73,-1.34]) parts.push(box([.058,9.15,.085],[x,5.62,-1.84],'#999E86'));
    for(let y=1.22;y<10.1;y+=.52) parts.push(box([.44,.054,.085],[-1.53,y,-1.86],'#969981'));
    return parts;
  },{roughness:.86,metalness:.22,cell:2});
}

export {createTreatmentSilo};
