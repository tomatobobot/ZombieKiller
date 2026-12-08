import {THREE} from '../engine/three.js';
import {BOSS_ATTACK_STYLES} from '../data/boss-attacks.js';
const up=new THREE.Vector3(0,1,0),delta=new THREE.Vector3(),start=new THREE.Vector3();
const beamKinds=new Set(['drain','laser','powerline']);

// Actual attack forms, separate from the restrained warning footprint. Every
// view is bounded by its logical zone and disposed with that phase/field.
function createBossFieldView(game,boss,kind,zone,hand=boss.art.hand) {
  const root=new THREE.Group();root.name=`首领实体领域:${kind}`;
  const beam=beamKinds.has(kind),venom=kind==='poison' || kind==='roots',gravity=kind==='gravity';
  if(beam) {
    const geometry=new THREE.CylinderGeometry(.035,.055,1,6),material=new THREE.MeshBasicMaterial({color:boss.attackTint,toneMapped:false});
    for(const side of [-1,0,1]) {const ray=new THREE.Mesh(geometry,material);root.add(ray);ray.userData.target={x:zone.x+side*zone.width*.38,z:zone.z-zone.length*.45};}
  } else {
    const art=venom || gravity?game.bossFxArt:game.skillFxArt;
    const cell=gravity?7:venom?6:['fissure','resonance'].includes(kind)?14:15;
    const count=Math.max(2,Math.min(12,Math.ceil(zone.length/3)));
    for(let i=0;i<count;i++) {
      const patch=art.mesh(cell,true);patch.material.opacity=.8;
      if(kind==='roots') patch.material.color.set('#73985A');
      patch.rotation.x=-Math.PI/2;patch.position.set(zone.x+(i%2?.12:-.12),.11,zone.z-zone.length/2+(i+.5)*zone.length/count);
      patch.scale.set(zone.width*.98,zone.length/count*1.25,1);root.add(patch);
    }
    if(['eruption','lavafield','roots','fissure','resonance'].includes(kind)) {
      const geometry=new THREE.ConeGeometry(zone.width*.12,1,5),material=new THREE.MeshStandardMaterial({color:venom?'#687A45':kind==='resonance'?'#8777CB':'#5C666B',roughness:.8});
      for(let i=0;i<5;i++) {const spike=new THREE.Mesh(geometry,material);spike.position.set(zone.x+Math.sin(i*2.4)*zone.width*.3,.3,zone.z+(i-2)*Math.min(1.1,zone.length/6));spike.userData.spike=true;root.add(spike);}
    }
  }
  root.userData={kind,zone,beam,hand,age:0};return root;
}
function updateBossFieldView(game,boss,view,dt) {
  const d=view.userData;d.age+=dt;
  if(d.beam) {
    const origin=boss.art.origin('cast',d.hand);start.set(origin.x,origin.y,origin.z);
    for(const ray of view.children) {
      const target=ray.userData.target;delta.set(target.x,.12,target.z).sub(start);
      ray.position.copy(start).addScaledVector(delta,.5);ray.scale.y=delta.length();ray.quaternion.setFromUnitVectors(up,delta.normalize());
    }
  } else for(const child of view.children) if(child.userData.spike) {child.scale.y=Math.min(1,d.age/.18);child.position.y=.5*child.scale.y;}
}
function createBossSweepView(game,boss,phase) {
  const style=BOSS_ATTACK_STYLES[phase.kind];if(style!=='sweep' && style!=='slam') return null;
  const root=new THREE.Group();root.name=`首领动作轨迹:${style}`;
  if(phase.kind==='chain') {
    const geometry=new THREE.TorusGeometry(.11,.035,4,8),material=new THREE.MeshStandardMaterial({color:'#8E8070',roughness:.5,metalness:.8});
    const mesh=new THREE.InstancedMesh(geometry,material,16);mesh.frustumCulled=false;mesh.userData.dispose=()=>mesh.dispose();root.add(mesh);root.userData.chain=true;
    const anchor=game.bossFxArt.mesh(11,true);anchor.scale.set(.7,1,1);root.add(anchor);
  } else {
    const cell=phase.kind==='stormfront'?8:phase.kind==='pulse'?4:phase.kind==='sandblast'?3:2;
    for(let i=0;i<4;i++) {const shard=game.bossFxArt.mesh(cell,true);shard.scale.set(.7,.9,1);root.add(shard);}
  }
  root.visible=false;return root;
}
const matrix=new THREE.Matrix4(),rotation=new THREE.Quaternion(),scale=new THREE.Vector3(1,1,1),position=new THREE.Vector3();
function updateBossSweepView(game,boss,phase,view,t) {
  view.visible=t>0;const zone=phase.zones[0],z=THREE.MathUtils.lerp(boss.z,phase.impactZ,t);
  if(view.userData.chain) {
    const hand=boss.art.origin('cast',phase.hand),mesh=view.children[0];
    for(let i=0;i<16;i++) {const s=i/15;position.set(THREE.MathUtils.lerp(hand.x,zone.x+Math.sin(t*Math.PI*1.8)*zone.width*.45,s),THREE.MathUtils.lerp(hand.y,.2,s),THREE.MathUtils.lerp(hand.z,z,s));rotation.setFromAxisAngle(up,(i%2)*Math.PI/2);matrix.compose(position,rotation,scale);mesh.setMatrixAt(i,matrix);}
    mesh.instanceMatrix.needsUpdate=true;
    view.children[1].position.set(position.x,position.y,position.z);view.children[1].quaternion.copy(game.camera.quaternion);
  } else for(const [i,mesh] of view.children.entries()) {mesh.position.set(zone.x+((i+.5)/4-.5)*zone.width,.4+Math.sin(t*Math.PI)*.3,z);mesh.quaternion.copy(game.camera.quaternion);}
}
export {createBossFieldView,updateBossFieldView,createBossSweepView,updateBossSweepView};
