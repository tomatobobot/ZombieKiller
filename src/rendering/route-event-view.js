import { THREE } from '../engine/three.js';
import { createSheetCloneTexture } from './entity-resources.js';
import { disposeBranch } from './dispose.js';
import { ROUTE_EVENTS } from '../data/route-events.js';
import {FRONTIER_EVENTS} from '../systems/frontier-events.js';
import {FrontierEventView} from './frontier-event-view.js';
import {ENDGAME_EVENTS} from '../systems/endgame-events.js';
import {EndgameEventView} from './endgame-event-view.js';

/** One small scene branch per active event; existing painted atlases supply all figures. */
class RouteEventView {
  constructor(game,event) {
    this.game=game;this.root=new THREE.Group();this.root.name=`途中事件:${event.kind}`;game.scene.add(this.root);
    const spec=ROUTE_EVENTS[event.kind];
    if(FRONTIER_EVENTS.has(event.kind)) {this.frontier=new FrontierEventView(game,event,this.root);return;}
    if(ENDGAME_EVENTS.has(event.kind)) {this.objective=new EndgameEventView(game,event,this.root,spec);return;}
    if(event.kind==='supply') {
      this.drone=game.skillFxArt.mesh(12);this.drone.scale.set(2.6,2.6,1);this.root.add(this.drone);
      const cargoTexture=createSheetCloneTexture('prop_crate',1);
      this.cargo=new THREE.Mesh(new THREE.PlaneGeometry(1.45,.98),new THREE.MeshBasicMaterial({map:cargoTexture,transparent:true,alphaTest:.1,side:THREE.DoubleSide,forceSinglePass:true}));
      this.root.add(this.cargo);
    } else if(event.kind==='charge') {
      this.beacon=game.skillFxArt.mesh(11);this.beacon.scale.set(1.5,1.5,1);this.root.add(this.beacon);
      const w=game.currentChapter.roadWidth/game.currentChapter.lanes*.92;
      this.field=new THREE.Mesh(new THREE.PlaneGeometry(w,10),new THREE.MeshBasicMaterial({color:'#20e6ca',transparent:true,opacity:.3,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false}));
      this.field.rotation.x=-Math.PI/2;this.root.add(this.field);
      this.edges=[-1,1].map(side=>{
        const mesh=new THREE.Mesh(new THREE.PlaneGeometry(.1,10),new THREE.MeshBasicMaterial({color:'#81ffe2',transparent:true,opacity:.95,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false}));
        mesh.rotation.x=-Math.PI/2;mesh.userData.side=side;this.root.add(mesh);return mesh;
      });
      this.ring=new THREE.Mesh(new THREE.RingGeometry(.65,.8,24),new THREE.MeshBasicMaterial({color:'#adffcf',side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false}));
      this.ring.rotation.x=-Math.PI/2;this.root.add(this.ring);
    } else {
      this.marks=event.targets.map(()=>{
        const mesh=new THREE.Mesh(new THREE.RingGeometry(.3,.46,4),new THREE.MeshBasicMaterial({color:spec.color,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false,toneMapped:false}));
        this.root.add(mesh);return mesh;
      });
    }
    this.sync(event);
  }
  sync(event) {
    if(this.frontier || this.objective) {(this.frontier || this.objective).sync(event);return;}
    const {game}=this,p=game.player,camera=game.camera;
    if(event.kind==='supply') {
      const {x,z}=event.target,bob=Math.sin(event.elapsed*4)*.12;
      this.drone.position.set(x,2.15+bob,z);this.cargo.position.set(x,.95+bob,z);
      this.drone.quaternion.copy(camera.quaternion);this.cargo.quaternion.copy(camera.quaternion);
    } else if(event.kind==='charge') {
      const x=game.levels.laneX(game.currentChapter,event.lanes[Math.min(1,event.nodes)]),w=game.currentChapter.roadWidth/game.currentChapter.lanes*.46;
      this.field.position.set(x,.07,p.z+2);
      this.field.material.opacity=.3+event.held/1.4*.16;
      for(const edge of this.edges) edge.position.set(x+edge.userData.side*w,.08,p.z+2);
      this.ring.position.set(x,.1,p.z+2);this.ring.scale.setScalar(.85+event.held/1.4*.2);
      this.beacon.position.set(x,1.2,p.z+6);this.beacon.quaternion.copy(camera.quaternion);
    } else {
      event.targets.forEach((enemy,i)=>{
        const mesh=this.marks[i];mesh.visible=!enemy.dead;
        mesh.position.set(enemy.x,enemy.spriteH+.8,enemy.z);mesh.quaternion.copy(camera.quaternion);
      });
    }
  }
  dispose() {this.root.removeFromParent();disposeBranch(this.root);}
}
export { RouteEventView };
