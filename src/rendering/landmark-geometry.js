import {THREE} from '../engine/three.js';

function merged(parts) {
  const copies=parts.map(([geometry,x=0,y=0,z=0,angle=0])=>{
    const g=geometry.index?geometry.toNonIndexed():geometry.clone();g.rotateZ(angle);g.translate(x,y,z);return g;
  });
  const result=THREE.mergeGeometries(copies,false);copies.forEach(g=>g.dispose());
  new Set(parts.map(p=>p[0])).forEach(g=>g.dispose());return result;
}
function turbineGeometries() {
  const blade=new THREE.Shape();blade.moveTo(-.16,.3);blade.lineTo(.24,.4);blade.lineTo(.65,2.1);
  blade.lineTo(.12,7.4);blade.lineTo(-.07,7.55);blade.lineTo(-.2,2.4);blade.closePath();
  const bladeGeo=new THREE.ExtrudeGeometry(blade,{depth:.1,bevelEnabled:false,curveSegments:1});
  return {
    foundation:new THREE.CylinderGeometry(1.7,2.1,2.6,12),
    metal:merged([[new THREE.CylinderGeometry(.22,.64,17,10),0,10.7],
      [new THREE.BoxGeometry(1.05,.9,2.1),0,19.1,.55],[new THREE.SphereGeometry(.44,10,8),0,19.1,-.8]]),
    rotor:merged([[bladeGeo,0,0,0,0],[bladeGeo,0,0,0,Math.PI*2/3],[bladeGeo,0,0,0,Math.PI*4/3],
      [new THREE.SphereGeometry(.34,10,8),0,0,-.1]])
  };
}
function crystalGeometry() {
  const positions=[],uvs=[];
  const triangle=(a,b,c)=>{positions.push(...a,...b,...c);uvs.push(0,0,1,0,.5,1);};
  for(let i=0;i<6;i++) {
    const a=i*Math.PI/3,b=(i+1)*Math.PI/3;
    const lowA=[Math.cos(a),0,Math.sin(a)],lowB=[Math.cos(b),0,Math.sin(b)];
    const topA=[Math.cos(a)*.85,.76,Math.sin(a)*.85],topB=[Math.cos(b)*.85,.76,Math.sin(b)*.85];
    triangle(lowA,topA,lowB);triangle(lowB,topA,topB);triangle(topA,[.12,1,.08],topB);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.computeVertexNormals();return geometry;
}
function rubbleGeometry() {
  const geometry=new THREE.IcosahedronGeometry(1,1),p=geometry.attributes.position;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),r=1+.09*Math.sin(x*7+y*4+z*9);
    p.setXYZ(i,x*r,y*r*.6,z*r);
  }
  geometry.computeVertexNormals();return geometry;
}

// Paint and bake a small assembly into one draw. The input geometries are owned
// by the assembly and are released once their vertices have been copied.
function mergeColoredParts(parts, shadeHeight=0) {
  const geometries=parts.map(({geometry:source,position,color})=>{
    const geometry=source.index?source.toNonIndexed():source;
    if(geometry!==source) source.dispose();
    geometry.translate(...position);
    const rgb=new THREE.Color(color),vertices=geometry.attributes.position;
    const colors=new Float32Array(vertices.count*3);
    for(let i=0;i<vertices.count;i++) {
      const shade=shadeHeight?.92+.08*Math.min(1,vertices.getY(i)/shadeHeight):1;
      colors.set([rgb.r*shade,rgb.g*shade,rgb.b*shade],i*3);
    }
    geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    return geometry;
  });
  const geometry=THREE.mergeGeometries(geometries);
  geometries.forEach(part=>part.dispose());
  geometry.computeBoundingSphere();
  return geometry;
}

function ruinFacadeGeometry() {
  const parts=[
    [new THREE.BoxGeometry(12.3,.45,.8),0,-4.25,-.1],
    [new THREE.BoxGeometry(10.4,.52,.95),-.65,.15,-.18],
    [new THREE.BoxGeometry(8.6,.56,1.15),1.2,6.68,-.1],
    [new THREE.BoxGeometry(2.8,4.3,2.2),-4.1,-4.43,.04]
  ];
  for(const x of [-5.6,-2.9,.1,3.1,5.6]) {
    const height=11.2+Math.cos(x*1.31)*1.3;
    parts.push([new THREE.BoxGeometry(.57,height,.7),x,-6.9+height/2,-.04]);
  }
  for(const [geometry] of parts) {
    const {uv,normal}=geometry.attributes,{width,height,depth}=geometry.parameters;
    for(let i=0;i<uv.count;i++) {
      const u=Math.abs(normal.getX(i))>.5?depth:width;
      const v=Math.abs(normal.getY(i))>.5?depth:height;
      uv.setXY(i,uv.getX(i)*u/3,uv.getY(i)*v/3);
    }
  }
  return merged(parts);
}

export {turbineGeometries,crystalGeometry,rubbleGeometry,ruinFacadeGeometry,mergeColoredParts};
