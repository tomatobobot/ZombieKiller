import { THREE } from '../engine/three.js';

const PANELS=12, STEPS=3, RINGS=5, RADIUS=1.06;
const FABRIC=['#EBE0C0','#BB6939','#D4C8AA'];
const corners=[[-.5,-.33],[.5,-.33],[.5,.33],[-.5,.33]];
const scratch=new THREE.Vector3();

function hemPoint(angle,point) {
  const seam=Math.cos(angle*PANELS);
  const r=RADIUS*(.985+.015*seam);
  return point.set(r*Math.cos(angle),.04*(1+seam),r*Math.sin(angle));
}

function fabricGeometry() {
  const positions=[],colors=[],indices=[];
  const p=new THREE.Vector3();
  for(let panel=0;panel<PANELS;panel++) {
    const start=positions.length/3;
    const color=new THREE.Color(FABRIC[panel%4===0?1:panel%2===0?2:0]);
    for(let ring=0;ring<=RINGS;ring++) for(let step=0;step<=STEPS;step++) {
      const angle=(panel+step/STEPS)*Math.PI*2/PANELS;
      const theta=(ring/RINGS)*Math.PI/2,r=Math.sin(theta);
      hemPoint(angle,p);
      const seamShade=step===0 || step===STEPS?.86:1;
      positions.push(p.x*r,p.y*r+.64*Math.cos(theta),p.z*r);
      colors.push(color.r*seamShade,color.g*seamShade,color.b*seamShade);
      if(ring<RINGS && step<STEPS) {
        const i=start+ring*(STEPS+1)+step,next=i+STEPS+1;
        indices.push(i,i+1,next,i+1,next+1,next);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}

function makeCargoLines(count,color) {
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*6),3).setUsage(THREE.DynamicDrawUsage));
  const mesh=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color}));
  // The line endpoints are written in event-local space as the rig moves.
  mesh.frustumCulled=false;
  return mesh;
}

function attachCargoLines(lines,cargo,stride=2) {
  cargo.updateMatrix();
  const positions=lines.geometry.attributes.position;
  for(let i=0;i<corners.length;i++) {
    const [x,z]=corners[i];
    scratch.set(x,.975,z).applyMatrix4(cargo.matrix);
    positions.setXYZ(i*stride,scratch.x,scratch.y,scratch.z);
  }
  return positions;
}

function makeParachute(surfaces) {
  const name='多幅缝合降落伞';
  const geometry=surfaces?surfaces.geometry(name,fabricGeometry):fabricGeometry();
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide,forceSinglePass:true});
  const chute=new THREE.Mesh(geometry,material);chute.name=name;
  return chute;
}

function updateParachuteLines(lines,cargo,chute,slack) {
  const positions=attachCargoLines(lines,cargo,4);
  chute.updateMatrix();
  for(let i=0;i<corners.length;i++) {
    const [x,z]=corners[i];
    hemPoint(Math.atan2(z,x),scratch).applyMatrix4(chute.matrix);
    const start=i*4;
    const midX=(positions.getX(start)+scratch.x)*.5,midZ=(positions.getZ(start)+scratch.z)*.5;
    const midY=Math.max(.04,(positions.getY(start)+scratch.y)*.5-.42*slack);
    positions.setXYZ(start+1,midX,midY,midZ);
    positions.setXYZ(start+2,midX,midY,midZ);
    positions.setXYZ(start+3,scratch.x,scratch.y,scratch.z);
  }
  positions.needsUpdate=true;
}

export { makeParachute, makeCargoLines, attachCargoLines, updateParachuteLines };
