import { THREE } from '../engine/three.js';
import { AIRDROP } from '../data/route-events.js';
import { sceneWeather, weatherVelocity } from '../data/scene-weather.js';
import { createDroneBody, updateDroneRotors } from './drone-models.js';
import { createSupplyCrate, CARGO_HINGE_Y } from './supply-models.js';
import { createContactShadow } from './entity-resources.js';
import { ROUTE_COLORS, routeSymbolTexture } from './route-symbols.js';
import { makeParachute, makeCargoLines, attachCargoLines, updateParachuteLines } from './airdrop-parachute.js';
import { createLaneWarning } from './lane-warning.js';

const SLING_LENGTH=CARGO_HINGE_Y-.6, HOOK_Y=-.23;
const GRAVITY=9.81, INFLATE_AFTER=.34, TERMINAL_SPEED=2.55, DRAG_RESPONSE=.19;
const FALL_TIME=AIRDROP.landingTime-AIRDROP.releaseTime;
const DEPARTURE_TIME=1.9, CLOTH_SETTLE=.58;
const clamp01=value=>Math.max(0,Math.min(1,value));
const smooth=t=>t*t*(3-2*t);

// Free fall until the canopy catches air, then a continuous approach to terminal velocity.
function fallDistance(t) {
  if(t<=INFLATE_AFTER) return .5*GRAVITY*t*t;
  const dragTime=t-INFLATE_AFTER;
  return .5*GRAVITY*INFLATE_AFTER**2+TERMINAL_SPEED*dragTime
    +(GRAVITY*INFLATE_AFTER-TERMINAL_SPEED)*DRAG_RESPONSE*(-Math.expm1(-dragTime/DRAG_RESPONSE));
}

const RELEASE_HEIGHT=fallDistance(FALL_TIME);
const DRONE_HEIGHT=RELEASE_HEIGHT+SLING_LENGTH;

function airTravel(t,speed,wind) {
  const response=.38;
  return wind*t+(speed-wind)*response*(-Math.expm1(-t/response));
}

function makeLandingGuide(color) {
  const corners=[];
  const points=[[1.14,.85],[.71,.85],[.71,.77],[1.06,.77],[1.06,.48],[1.14,.48]];
  for(const x of [-1,1]) for(const z of [-1,1]) {
    const shape=new THREE.Shape(points.map(([a,b])=>new THREE.Vector2(x*a,z*b)));
    corners.push(shape);
  }
  const guide=new THREE.Mesh(new THREE.ShapeGeometry(corners),new THREE.MeshBasicMaterial({
    color,transparent:true,depthWrite:false,toneMapped:false
  }));
  guide.rotation.x=-Math.PI/2;guide.position.y=.045;
  return guide;
}

class AirdropEventView {
  constructor(game,event,root) {
    this.game=game;this.root=root;this.lastElapsed=0;
    const surfaces=game.world.surfaces;
    root.position.set(event.target.x,0,event.target.z);
    this.drone=createDroneBody(surfaces,'supply',{armed:false});
    this.sling=makeCargoLines(4,'#A3ACA1');
    this.cargo=createSupplyCrate(surfaces,event.payload.reward.overdrive?'overdrive':'cargo');
    this.chute=makeParachute(surfaces);this.cords=makeCargoLines(8,'#DED3B5');
    this.side=event.target.x<0?-1:1;
    this.cargoYaw=-this.side*.48;
    this.reduced=this.drone.userData.flight.reduced;
    const chapter=game.currentChapter,weather=sceneWeather(chapter);
    const [windX,,windZ]=weatherVelocity(chapter.biome,weather);
    const windScale=this.reduced?.1:.2;
    this.windX=windX*windScale;this.windZ=windZ*windScale;
    this.collapseSide=Math.sign(windX) || this.side;
    this.releaseVX=-this.side*1.38;this.releaseVZ=.72;
    // The pilot releases upwind so the crate touches the actual pickup point.
    this.releaseX=-airTravel(FALL_TIME,this.releaseVX,this.windX);
    this.releaseZ=-airTravel(FALL_TIME,this.releaseVZ,this.windZ);
    this.shadow=createContactShadow(.88,false);this.shadow.position.y=.03;
    this.marker=makeLandingGuide(event.payload.color);
    if(event.contamination) {
      const zone=event.contamination;
      this.contamination=createLaneWarning({...zone,x:zone.x-event.target.x,z:zone.z-event.target.z},AIRDROP.contamination.color);
      root.add(this.contamination);
    }
    this.marks=[];
    if(event.raiders.length) {
      const geometry=new THREE.PlaneGeometry(.58,.58),material=new THREE.MeshBasicMaterial({
        map:routeSymbolTexture('elite',ROUTE_COLORS.elite),transparent:true,opacity:.94,depthWrite:false,toneMapped:false
      });
      this.marks=event.raiders.map(()=>new THREE.Mesh(geometry,material));
    }
    root.add(this.shadow,this.drone,this.sling,this.cargo,this.chute,this.cords,this.marker,...this.marks);
    this.sync(event);
  }

  sync(event) {
    const {elapsed,target}=event,{camera}=this.game;
    const flightTime=Math.min(elapsed-AIRDROP.releaseTime,DEPARTURE_TIME);
    const beforeRelease=flightTime<0,phase=Math.abs(flightTime),squared=phase*phase;
    const motion=this.reduced?.32:1;
    const side=this.side,accel=beforeRelease?6.3:-2.5;
    const flightX=this.releaseX+this.releaseVX*flightTime+side*accel*squared;
    const flightY=DRONE_HEIGHT+(beforeRelease?.77:.68)*squared;
    const flightZ=this.releaseZ+this.releaseVZ*flightTime+(beforeRelease?1.8:1.25)*squared;
    const velocityX=this.releaseVX+side*2*accel*flightTime;
    const velocityZ=this.releaseVZ+2*(beforeRelease?1.8:1.25)*flightTime;
    this.drone.visible=flightTime<DEPARTURE_TIME;
    this.drone.position.set(flightX,flightY,flightZ);
    this.drone.rotation.set(-.12*motion*Math.tanh(flightTime*2),Math.atan2(velocityX,velocityZ),side*.22*motion*Math.tanh(flightTime*2.4),'YXZ');
    if(this.drone.visible) updateDroneRotors(this.drone,elapsed-this.lastElapsed,Math.min(1,Math.abs(velocityX)/7));
    this.lastElapsed=elapsed;

    const fallTime=Math.max(0,Math.min(FALL_TIME,flightTime));
    const groundTime=Math.max(0,elapsed-AIRDROP.landingTime),landed=elapsed>=AIRDROP.landingTime;
    const rebound=groundTime<.18?Math.sin(Math.PI*groundTime/.18)*motion:0;
    const sway=Math.sin(Math.PI*fallTime/FALL_TIME)*motion;
    const dropY=landed?.052*rebound:RELEASE_HEIGHT-fallDistance(fallTime);
    const dropX=landed?0:this.releaseX+airTravel(fallTime,this.releaseVX,this.windX);
    const dropZ=landed?0:this.releaseZ+airTravel(fallTime,this.releaseVZ,this.windZ);
    this.cargo.position.set(beforeRelease?flightX:dropX,beforeRelease?flightY-SLING_LENGTH:dropY,beforeRelease?flightZ:dropZ);
    this.cargo.rotation.set(.037*motion*Math.min(0,flightTime),this.cargoYaw,
      beforeRelease?this.drone.rotation.z*.37:side*.07*sway+side*.032*rebound,'YXZ');
    this.syncRig(flightTime,groundTime,landed,sway);

    const height=this.cargo.position.y,penumbra=Math.min(1,height/RELEASE_HEIGHT);
    this.shadow.position.set(this.cargo.position.x,.03,this.cargo.position.z);
    this.shadow.scale.set(1.98+.9*penumbra,1.28+.72*penumbra,1);
    this.shadow.material.opacity=.49-.37*penumbra;
    this.marker.material.opacity=.68*(1-.56*smooth(clamp01(groundTime/.32)));
    if(this.contamination) {
      const {start,end}=AIRDROP.contamination;
      this.contamination.visible=elapsed<end;
      this.contamination.children[0].material.opacity=elapsed<start?.045+.09*elapsed/start:.28;
    }
    for(const [i,enemy] of event.raiders.entries()) {
      const mark=this.marks[i];mark.visible=!enemy.dead;
      if(mark.visible) {
        mark.position.set(enemy.x-target.x,enemy.spriteH+.36,enemy.z-target.z-.23);
        mark.quaternion.copy(camera.quaternion);
      }
    }
  }

  syncRig(time,groundTime,landed,sway) {
    const {cargo,drone,sling,chute,cords}=this;
    sling.visible=time<.19;
    if(sling.visible) {
      const positions=attachCargoLines(sling,cargo),takeUp=1-smooth(clamp01(time/.19));
      const {x,y,z}=drone.position,hook=y+HOOK_Y;
      for(let i=0;i<4;i++) {
        const start=i*2;
        positions.setXYZ(start,x+(positions.getX(start)-x)*takeUp,hook+(positions.getY(start)-hook)*takeUp,z+(positions.getZ(start)-z)*takeUp);
        positions.setXYZ(start+1,x,hook,z);
      }
      positions.needsUpdate=true;
    }
    chute.visible=cords.visible=time>=.14;
    if(!chute.visible || groundTime>CLOTH_SETTLE && this.clothResting) return;
    const open=smooth(clamp01((time-.14)/.43)),settle=smooth(clamp01(groundTime/CLOTH_SETTLE));
    const collapse=this.reduced?.72:1;
    chute.position.set(cargo.position.x+this.collapseSide*(.12*sway+1.15*settle*collapse),
      landed?1.62-1.53*settle:cargo.position.y+.92+.7*open,
      cargo.position.z+.64*settle*collapse);
    chute.rotation.set(.06*sway,0,-this.collapseSide*(.12*sway+.045*settle));
    chute.scale.set(.17+.83*open+.07*settle,.28+.56*open-.73*settle,.17+.83*open+.12*settle);
    updateParachuteLines(cords,cargo,chute,settle);
    this.clothResting=settle===1;
  }
}

export { AirdropEventView };
