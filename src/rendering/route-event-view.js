import { THREE } from '../engine/three.js';
import { createContactShadow } from './entity-resources.js';
import { disposeBranch } from './dispose.js';
import { ROUTE_EVENTS } from '../data/route-events.js';
import {FRONTIER_EVENTS} from '../systems/frontier-events.js';
import {FrontierEventView} from './frontier-event-view.js';
import {ENDGAME_EVENTS} from '../systems/endgame-events.js';
import {EndgameEventView} from './endgame-event-view.js';
import {createSupplyCrate,createChargeBeacon,createCargoSling,CARGO_HINGE_Y} from './supply-models.js';
import {createDroneBody,updateDroneRotors} from './drone-models.js';
import {ROUTE_COLORS,routeSymbolTexture} from './route-symbols.js';
import {AirdropEventView} from './airdrop-event-view.js';

/** One small scene branch per active event. */
class RouteEventView {
  constructor(game,event) {
    this.game=game;this.root=new THREE.Group();this.root.name=`途中事件:${event.kind}`;game.scene.add(this.root);
    const spec=ROUTE_EVENTS[event.kind];
    if(event.kind==='airdrop') {this.objective=new AirdropEventView(game,event,this.root);return;}
    if(FRONTIER_EVENTS.has(event.kind)) {this.frontier=new FrontierEventView(game,event,this.root);return;}
    if(ENDGAME_EVENTS.has(event.kind)) {this.objective=new EndgameEventView(game,event,this.root,spec);return;}
    const surfaces=game.world.surfaces;
    if(event.kind==='supply') {
      this.rig=new THREE.Group();
      this.drone=createDroneBody(surfaces,'supply',{armed:false});
      this.drone.position.y=CARGO_HINGE_Y+.23;
      this.cargo=createSupplyCrate(surfaces,'cargo');
      this.payload=new THREE.Group();
      this.payload.position.y=CARGO_HINGE_Y;
      this.cargo.position.y=.6-CARGO_HINGE_Y;
      this.payload.add(this.cargo,createCargoSling(surfaces));
      this.rig.add(this.drone,this.payload);
      this.shadow=createContactShadow(.92,false);
      this.shadow.material.opacity=.37;
      this.lastElapsed=0;
      this.reticle=new THREE.Mesh(new THREE.PlaneGeometry(2.28,1.68),new THREE.MeshBasicMaterial({
        map:routeSymbolTexture('target',ROUTE_COLORS.supply),transparent:true,depthWrite:false,toneMapped:false
      }));
      this.reticle.name='补给货箱准星';
      this.root.add(this.shadow,this.rig,this.reticle);
    } else if(event.kind==='charge') {
      this.beacon=createChargeBeacon(surfaces);this.root.add(this.beacon);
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
      const {x,z}=event.target,t=event.elapsed;
      const motion=this.drone.userData.flight.reduced?.45:1;
      const drift=Math.sin(t*.9);
      this.rig.position.set(x,.068*Math.sin(t*1.7)*motion,z);
      this.drone.rotation.set(.105*motion,Math.cos(t*.9)*.08*motion,drift*.13*motion,'YXZ');
      this.payload.rotation.set(Math.sin(t*1.9)*.04*motion,0,(.105*Math.sin(t*.9-.52)+.027*Math.sin(t*2.3))*motion);
      updateDroneRotors(this.drone,t-this.lastElapsed,Math.abs(drift));
      this.lastElapsed=t;
      this.shadow.position.set(x,.025,z);
      this.reticle.quaternion.copy(camera.quaternion);
      this.cargo.getWorldPosition(this.reticle.position);
      this.reticle.position.y+=.49;
      this.reticle.translateZ(.95);
    } else if(event.kind==='charge') {
      const x=game.levels.laneX(game.currentChapter,event.lanes[Math.min(1,event.nodes)]),w=game.currentChapter.roadWidth/game.currentChapter.lanes*.46;
      this.field.position.set(x,.07,p.z+2);
      this.field.material.opacity=.3+event.held/1.4*.16;
      for(const edge of this.edges) edge.position.set(x+edge.userData.side*w,.08,p.z+2);
      this.ring.position.set(x,.1,p.z+2);this.ring.scale.setScalar(.85+event.held/1.4*.2);
      this.beacon.position.set(x+Math.sign(x)*w*.82,.045,p.z+6);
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
