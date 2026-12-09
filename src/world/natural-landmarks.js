import {THREE} from '../engine/three.js';
import {mergeColoredParts,rubbleGeometry} from '../rendering/landmark-geometry.js';
import {WATER_LEVEL} from '../data/waterways.js';
import {caveCeilingHeight} from './cave-ceiling.js';
import {landTerrainHeight} from './terrain-scenery.js';

function woodlandTree() {
  const parts=[];
  const branch=(from,to,base,tip,color)=>{
    const start=new THREE.Vector3(...from),end=new THREE.Vector3(...to);
    const axis=end.clone().sub(start);
    const geometry=new THREE.CylinderGeometry(tip,base,axis.length(),6);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize()));
    parts.push({geometry,position:start.lerp(end,.5).toArray(),color});
  };
  branch([0,-.85,0],[.35,5.6,.12],.58,.18,'#75634D');
  for(const [from,to] of [
    [[0,.55,0],[-1.4,-.45,.8]],[[.1,.42,0],[1.25,-.45,.58]],[[0,.3,.1],[.34,-.48,-1.18]],
    [[.16,2.8,0],[-1.55,5.15,.5]],[[.27,3.8,.03],[1.95,5.7,-.3]],[[.29,4.15,.1],[.48,5.55,1.7]]
  ]) branch(from,to,.24,.07,'#625940');
  for(const [position,size,color] of [
    [[-.28,6.15,-.16],[2.5,2.22,2.13],'#709557'],
    [[-1.79,5.26,.51],[1.94,1.62,1.52],'#617D48'],
    [[1.86,5.77,-.3],[2.16,1.81,1.79],'#789454'],
    [[.2,5.36,1.65],[1.64,1.42,1.74],'#66864D'],
    [[.43,6.53,-1.51],[1.57,1.61,1.58],'#8DA661']
  ]) parts.push({geometry:rubbleGeometry().scale(...size),position,color});
  return mergeColoredParts(parts);
}

function brokenMasonry(city) {
  const parts=[];
  for(const [size,position,tilt,color] of [
    [[8.1,.8,3.25],[0,-.25,-.65],0,'#777B62'],
    [[3.1,2.28,1.13],[-2.24,.74,0],-.07,'#7A8067'],
    [[2.5,1.23,1.38],[.4,.36,-.15],.05,'#909074'],
    [[1.16,2.85,1.29],[2.5,1.04,-.7],-.18,'#787C61'],
    [[2.6,.39,1.9],[1.65,.19,1.03],.12,'#A1A386']
  ]) {
    const geometry=new THREE.BoxGeometry(...size).rotateZ(tilt);
    if(city) geometry.scale(1.06,.81,1);
    parts.push({geometry,position,color});
  }
  for(const [x,z] of [[-3.2,1.75],[-1.65,1.4],[.82,1.55],[2.96,1.8],[3.98,-.63]]) {
    const scale=.59+.24*Math.cos(x*1.29);
    parts.push({geometry:rubbleGeometry().scale(scale,.67,scale*.87),position:[x,.12,z],color:'#8F9276'});
  }
  return mergeColoredParts(parts);
}

function buildWoodlandDetails(biome,roadHalfWidth,surfaces,batch,count) {
  const city=biome==='overgrown_city';
  const material=surfaces.material('湿地林木与藤蔓石块',{
    map:surfaces.tile('scene_surfaces_v1',1),vertexColors:true,roughness:.96,envMapIntensity:.15
  });
  const treesPerSite=city?2:3;
  const trees=batch(woodlandTree(),material,count*treesPerSite,'立体树冠与板根');
  const masonry=batch(brokenMasonry(city),material,count,'街巷断墙与碎石');
  return (place,index,x,z)=>{
    const side=Math.sign(x),phase=z*.14;
    const wallX=x+side*(city?3.6:1.6),wallZ=z-6.6;
    const wallY=Math.min(
      landTerrainHeight(biome,roadHalfWidth,wallX-3.7,wallZ),
      landTerrainHeight(biome,roadHalfWidth,wallX+3.7,wallZ)
    );
    place(masonry,index,wallX,wallY-.2,wallZ,
      1+.22*Math.sin(phase),1,1,side*.22+.13*Math.sin(phase));
    for(let row=0;row<treesPerSite;row++) {
      const outer=row===1;
      const understory=row===2;
      const treeX=x+side*((outer?18:understory?11:6)+(outer?4:2)*Math.sin(phase+row*2));
      const treeZ=z+(outer?10:understory?18:-4)+3*Math.cos(phase+row);
      const scale=(understory?.55:.82)+.17*Math.sin(phase+row*2);
      const height=landTerrainHeight(biome,roadHalfWidth,treeX,treeZ);
      place(trees,index*treesPerSite+row,treeX,height-.56,treeZ,
        scale*(outer?1.5:1.09),scale*(outer?1.65:1.25),scale,phase+row);
    }
  };
}

function buildCaveDetails(_biome,roadHalfWidth,surfaces,batch,count) {
  const parts=[];
  for(const [x,z,depth,width] of [[0,0,6.7,1.02],[-1.72,1.41,4.2,.71],[1.81,-.51,8.5,1.03],[3.56,2.35,3.9,.64]]) {
    const geometry=new THREE.CylinderGeometry(width,.035,depth,6,2).rotateZ(x*.06);
    parts.push({geometry,position:[x,-depth/2,z],color:'#8998B1'});
  }
  const material=surfaces.material('洞顶垂岩',{
    map:surfaces.tile('terrain_rock_surfaces_v1',1),color:'#687B96',vertexColors:true,
    emissive:'#152945',emissiveIntensity:.35,roughness:.95,envMapIntensity:.16
  });
  const hanging=batch(mergeColoredParts(parts),material,count,'洞顶垂岩群');
  return (place,index,x,z)=>{
    const px=Math.sign(x)*(10+3.2*Math.cos(z*.108)),pz=z+6;
    // The thick ends are buried in the same height field as the ceiling.
    const y=caveCeilingHeight(px,pz,roadHalfWidth+34)+2.2;
    place(hanging,index,px,y,pz,1,.88+.23*Math.sin(z*.097),1,z*.053);
  };
}

const DETAIL_BUILDERS={
  rainforest_citadel:buildWoodlandDetails,
  overgrown_city:buildWoodlandDetails,
  crystal_cavern:buildCaveDetails
};

function buildNaturalDetails(chapter,surfaces,batch,count) {
  return DETAIL_BUILDERS[chapter.biome]?.(chapter.biome,chapter.roadWidth/2,surfaces,batch,count);
}

export {buildNaturalDetails};
