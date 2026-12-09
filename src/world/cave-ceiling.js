import {THREE} from '../engine/three.js';

const CROSS_SECTION=[-1,-.92,-.8,-.68,-.55,-.4,-.2,0,.2,.4,.55,.68,.8,.92,1];

function caveCeilingHeight(x,z,halfWidth) {
  const wall=Math.abs(x-.95*Math.sin(z*.061))/halfWidth;
  const arch=1-Math.pow(wall,2.1);
  const folds=2.8*Math.sin(z*.062+x*.12)+1.55*Math.cos(z*.164-x*.25);
  return -11+arch*(37+folds)+1.1*Math.sin(x*.43+z*.09);
}

function createCeilingGeometry(rows) {
  const columns=CROSS_SECTION.length,vertices=rows*columns;
  const geometry=new THREE.BufferGeometry();
  for(const [name,components] of [['position',3],['normal',3],['color',3],['uv',2]]) {
    geometry.setAttribute(name,new THREE.BufferAttribute(new Float32Array(vertices*components),components).setUsage(THREE.DynamicDrawUsage));
  }
  const indices=[];
  for(let row=0;row<rows-1;row++) for(let column=0;column<columns-1;column++) {
    const a=row*columns+column,b=a+columns;
    indices.push(a,a+1,b,a+1,b+1,b);
  }
  geometry.setIndex(indices);
  const stripSize=(columns-1)*6;
  geometry.setDrawRange(stripSize,(rows-3)*stripSize);
  return geometry;
}

function rebuildCeiling(geometry,origin,step,rows,halfWidth) {
  const {position,uv,color,normal}=geometry.attributes;
  for(let row=0;row<rows;row++) {
    const z=origin+(row-1)*step;
    for(const [column,across] of CROSS_SECTION.entries()) {
      const x=across*halfWidth+.95*Math.sin(z*.061);
      const y=caveCeilingHeight(x,z,halfWidth);
      const index=row*CROSS_SECTION.length+column;
      position.setXYZ(index,x,y,z-origin);
      uv.setXY(index,(x+.22*y)/9,z/12);
      const tone=.88+.12*Math.sin(z*.13+x*.32)+.1*Math.cos(x*.47-z*.19);
      color.setXYZ(index,tone*.87,tone*.95,tone);
    }
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  position.needsUpdate=uv.needsUpdate=color.needsUpdate=normal.needsUpdate=true;
}

export {createCeilingGeometry,rebuildCeiling,caveCeilingHeight};
