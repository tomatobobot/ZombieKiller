import {THREE} from '../engine/three.js';

// Rigid armor pieces share a single skinned geometry and two material groups.
// The outline and atlas rectangles are offline alpha measurements, not runtime
// image tracing; mobile never reads back the large generated image.
function buildBossGeometry(parts,bones,attachments,size) {
  const geometries=[],caps=[],sides=[];let offset=0;
  bones.root.updateMatrixWorld(true);
  for(let i=0;i<parts.length;i++) {
    const p=parts[i],a=attachments[i],height=a.height,width=height*p.aspect*(a.widthScale || 1),depth=(a.depth || .16)*.4;
    const shape=new THREE.Shape(p.outline.map(([x,y])=>new THREE.Vector2((x-.5)*width,(.5-y)*height)));
    const rect=p.rect;
    const geometry=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,steps:1,UVGenerator:{
      generateTopUV(_,vertices,...indices) {return indices.map(index=>new THREE.Vector2(
        (rect[0]+(vertices[index*3]/width+.5)*rect[2])/size[0],
        1-(rect[1]+(.5-vertices[index*3+1]/height)*rect[3])/size[1]));},
      generateSideWallUV(_,vertices,...indices){return indices.map(index=>new THREE.Vector2(
        (rect[0]+(.48+THREE.MathUtils.clamp(vertices[index*3]/width,-.5,.5)*.04)*rect[2])/size[0],
        1-(rect[1]+THREE.MathUtils.clamp(.5-vertices[index*3+1]/height,.25,.65)*rect[3])/size[1]));}
    }});
    geometry.translate(a.x || 0,a.y || 0,(a.z || 0)-depth/2);
    geometry.applyMatrix4(bones[a.bone].matrixWorld);
    const count=geometry.attributes.position.count,indices=new Uint16Array(count*4),weights=new Float32Array(count*4);
    for(let j=0;j<count;j++) {indices[j*4]=bones.list.indexOf(bones[a.bone]);weights[j*4]=1;}
    geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));
    geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    for(const group of geometry.groups) {
      const target=group.materialIndex===0?caps:sides;
      for(let j=group.start;j<group.start+group.count;j++) target.push(offset+j);
    }
    offset+=count;geometries.push(geometry);
  }
  // Low-resolution solid tissue/armor beneath the generated surfaces closes
  // elbows, knees and the collar when an arm turns toward the camera.
  for(const [name,length,radius] of [['armL',.76,.20],['armR',.76,.20],['elbowL',.78,.18],['elbowR',.78,.18],['thighL',.76,.23],['thighR',.76,.23],['kneeL',.9,.20],['kneeR',.9,.20],['head',.3,.19]]) {
    const geometry=new THREE.CapsuleGeometry(radius,length,3,6).toNonIndexed();
    const partIndex={armL:2,armR:3,elbowL:4,elbowR:5,thighL:6,thighR:7,kneeL:8,kneeR:9,head:0}[name];
    const rect=parts[partIndex].rect,uv=geometry.attributes.uv;
    // Match exposed joint tissue to its generated armor/skin. Sampling the
    // opaque center strip avoids both gray filler and cutout alpha holes.
    for(let j=0;j<uv.count;j++) uv.setXY(j,(rect[0]+(.46+uv.getX(j)*.08)*rect[2])/size[0],1-(rect[1]+(.25+(1-uv.getY(j))*.4)*rect[3])/size[1]);
    geometry.translate(0,name==='head'?-.06:-length/2,-.23);geometry.applyMatrix4(bones[name].matrixWorld);
    const count=geometry.attributes.position.count,indices=new Uint16Array(count*4),weights=new Float32Array(count*4);
    for(let j=0;j<count;j++) {indices[j*4]=bones.list.indexOf(bones[name]);weights[j*4]=1;caps.push(offset+j);}
    geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    offset+=count;geometries.push(geometry);
  }
  const merged=THREE.mergeGeometries(geometries,false);
  merged.setIndex([...caps,...sides]);merged.clearGroups();
  merged.addGroup(0,caps.length,0);merged.addGroup(caps.length,sides.length,1);
  merged.computeBoundingSphere();geometries.forEach(g=>g.dispose());return merged;
}
function makeBossBones() {
  const bones={list:[]};
  function add(name,parent,x,y,z=0) {const bone=new THREE.Bone();bone.name=name;bone.position.set(x,y,z);bones[name]=bone;bones.list.push(bone);parent?.add(bone);return bone;}
  add('root',null,0,1.68);add('spine',bones.root,0,0);add('head',bones.spine,0,1.48,.14);
  for(const [side,sign] of [['L',-1],['R',1]]) {
    add(`arm${side}`,bones.spine,sign*.77,1.3,.06);
    add(`elbow${side}`,bones[`arm${side}`],0,-.76);
    add(`hand${side}`,bones[`elbow${side}`],0,-.78,.02);
    add(`cap${side}`,bones.spine,sign*.78,1.35,.02);
    add(`thigh${side}`,bones.root,sign*.36,-.02,0);
    add(`knee${side}`,bones[`thigh${side}`],0,-.76,0);
    add(`foot${side}`,bones[`knee${side}`],0,-.9,0);
  }
  add('muzzle',bones.capR,.2,.36,.25);
  return bones;
}
const BOSS_ATTACHMENTS=[
  {bone:'head',height:1.12,y:.30,depth:.34},
  {bone:'spine',height:1.80,y:.63,widthScale:1.4,depth:.48,z:-.04},
  {bone:'armL',height:.92,y:-.35,depth:.25},{bone:'armR',height:.92,y:-.35,depth:.25},
  {bone:'elbowL',height:.97,y:-.36,depth:.3,z:.03},{bone:'elbowR',height:.97,y:-.36,depth:.3,z:.03},
  {bone:'thighL',height:.91,y:-.34,widthScale:1.2,depth:.3},{bone:'thighR',height:.91,y:-.34,widthScale:1.2,depth:.3},
  {bone:'kneeL',height:1.02,y:-.39,widthScale:1.12,depth:.34},{bone:'kneeR',height:1.02,y:-.39,widthScale:1.12,depth:.34},
  {bone:'capL',height:.7,y:-.04,depth:.3,z:.04},{bone:'capR',height:.7,y:-.04,depth:.3,z:.04}
];

export {buildBossGeometry,makeBossBones,BOSS_ATTACHMENTS};
