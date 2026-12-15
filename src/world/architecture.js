import { THREE } from '../engine/three.js';
import {WATERWAYS,shoreX} from '../data/waterways.js';
import {bankHeight} from './shoreline.js';

const facadeOrder={harbor:[0,1,3],neon_cyber:[0,2,0],toxic_swamp:[2,3],orbital_deck:[2,0]};
function texturedBox(width,height,depth,material,x,y,z,meters=4) {
  const geometry=new THREE.BoxGeometry(width,height,depth),uv=geometry.attributes.uv;
  for(let i=0;i<uv.count;i++) {
    const face=Math.floor(i/4),u=face<2?depth:width,v=face===2 || face===3?depth:height;
    uv.setXY(i,uv.getX(i)*u/meters,uv.getY(i)*v/meters);
  }
  const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.receiveShadow=true;return mesh;
}

/** Real depth, restrained rooftop equipment, and a physical facade scale instead of stretched windows. */
function addBuilding(root,library,{biome,x,z,width,height}) {
  const index=Math.abs(Math.floor((z+6)/16)),order=facadeOrder[biome] || [3,1];
  const cell=order[index%order.length],ground=biome==='harbor'?-5.5:-6.5;
  const body=texturedBox(width,height,width,library.facade(cell),x,ground+height/2,z,cell===0?9:8);
  body.name=biome==='harbor'?'滨水建筑':'主题建筑';body.userData.facadeCell=cell;
  root.add(body);
  const roof=library.structure(3),concrete=library.structure(0);
  const top=ground+height;
  if(biome==='harbor') {
    // Cover the buried lower storey with a level plinth reaching into the slope.
    const half=width*.5+1.15,profile=WATERWAYS.harbor,side=Math.sign(x);
    let low=ground,high=ground;
    for(const dx of [-half,0,half]) for(const dz of [-half,0,half]) {
      const y=bankHeight(side*(x+dx-shoreX(side,z+dz,profile)),z+dz,side,profile);
      low=Math.min(low,y-.38);
      high=Math.max(high,y+.48);
    }
    const podium=texturedBox(half*2,high-low,half*2,concrete,x,(high+low)/2,z);
    podium.name='滨水建筑挡土基座';
    root.add(podium);
  }
  if(biome==='neon_cyber') {
    const apron=texturedBox(width+3.4,.62,width+2.8,concrete,x,ground+.28,z,5);
    const pedestal=texturedBox(width+.95,1.48,width+.86,roof,x,ground+.91,z);
    apron.name='湿地混凝土街区基座';
    pedestal.name='楼底设备层';root.add(apron,pedestal);
  }
  const cap=texturedBox(width+.3,.28,width+.3,concrete,x,top+.13,z);
  cap.name='建筑压顶';root.add(cap);
  const service=texturedBox(width*.48,1.2,width*.45,roof,x+width*.12,top+.88,z+width*.1);
  service.name='屋顶设备间';root.add(service);
  // A setback volume gives varied silhouettes without allocating individual windows.
  if(index%3===0) {
    const annex=texturedBox(width*.38,height*.48,width*.72,library.facade((cell+1)%4),x+Math.sign(x)*width*.58,ground+height*.24,z+.15,8);
    annex.name='建筑附楼';root.add(annex);
  }
  return body;
}
export { addBuilding, texturedBox };
