import {THREE} from '../engine/three.js';
import {PAD_DEPTH} from '../systems/endgame-events.js';

class EndgameEventView {
  constructor(game,event,root,spec) {
    const chapter=game.currentChapter,width=chapter.roadWidth/chapter.lanes*.82;
    const padGeometry=new THREE.PlaneGeometry(width,PAD_DEPTH*2);
    const edgeGeometry=new THREE.PlaneGeometry(width,.17);
    const padMaterial=new THREE.MeshBasicMaterial({color:spec.color,transparent:true,opacity:.38,depthWrite:false,toneMapped:false});
    const edgeMaterial=new THREE.MeshBasicMaterial({color:spec.color,toneMapped:false});
    this.pads=event.pads.map(({x,z})=>{
      const group=new THREE.Group();
      const floor=new THREE.Mesh(padGeometry,padMaterial);
      floor.rotation.x=-Math.PI/2;group.add(floor);
      for(const offset of [-PAD_DEPTH,PAD_DEPTH]) {
        const edge=new THREE.Mesh(edgeGeometry,edgeMaterial);
        edge.rotation.x=-Math.PI/2;edge.position.set(0,.016,offset);group.add(edge);
      }
      group.position.set(x,.06,z);root.add(group);
      return group;
    });
    if(event.target) {
      const {x,z}=event.target;
      const base=new THREE.Mesh(new THREE.CylinderGeometry(.64,1,.55,6),new THREE.MeshStandardMaterial({color:'#353146',metalness:.65,roughness:.45}));
      base.position.set(x,.29,z);
      this.core=new THREE.Mesh(new THREE.OctahedronGeometry(.8),new THREE.MeshBasicMaterial({color:'#9D83BB',toneMapped:false}));
      this.core.position.set(x,1.4,z);
      this.shield=new THREE.Mesh(new THREE.CylinderGeometry(.95,1.12,2.1,8,1,true),
        new THREE.MeshBasicMaterial({color:'#A78CD7',wireframe:true,transparent:true,opacity:.49,depthWrite:false}));
      this.shield.position.set(x,1.35,z);
      root.add(base,this.shield,this.core);
    }
    this.sync(event);
  }

  sync(event) {
    for(const [i,pad] of this.pads.entries()) pad.visible=i===event.passed;
    if(!this.core) return;
    const enabled=event.passed===1;
    this.shield.visible=!enabled;
    this.core.rotation.y=event.elapsed*(enabled?2.7:.7);
    this.core.material.color.set(enabled?'#FFD093':'#9D83BB');
    this.core.scale.setScalar(.55+.45*event.target.hp/event.target.maxHp);
  }
}

export {EndgameEventView};
