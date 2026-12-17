import {THREE} from '../engine/three.js';
import {disposeBranch} from './dispose.js';
import {obstacleAt,DECK_LENGTH,crossingAtlas} from '../data/crossings.js';
import {assembly,skin,box,trainParts,railParts,railTrack,pressParts,factoryParts,tunnelParts,tractorParts,jetParts,runwayParts} from './crossing-models.js';
import {CrossingArt} from './crossing-art.js';
import {WorldSurfaceLibrary} from './world-surface-library.js';
import {mergeColoredParts} from './landmark-geometry.js';

const smooth=THREE.MathUtils.smoothstep;
const red='#FF543C',mint='#44FFD0';
function light(parts,color,opacity=1) {
  return new THREE.Mesh(mergeColoredParts(parts),new THREE.MeshBasicMaterial({
    color,toneMapped:false,transparent:opacity<1,opacity,depthWrite:opacity===1
  }));
}
function field(width,length,color) {
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,length),
    new THREE.MeshBasicMaterial({color,transparent:true,opacity:.18,depthWrite:false,toneMapped:false}));
  mesh.rotation.x=-Math.PI/2;
  return mesh;
}
function stripes(width,z,length,arrows=false) {
  const parts=[];
  for(const side of [-1,1]) {
    parts.push(box([.085,.045,length],[side*(width*.5-.065),.015,z],'#FFFFFF'));
    for(let i=0;i<3;i++) {
      const part=box([width*.34,.036,.17],[side*width*.149,.03,z+(i-1)*length*.25],'#FFFFFF');
      part.geometry.rotateY(side*(arrows?.52:-.52));parts.push(part);
    }
  }
  return parts;
}
function pitParts(width) {
  const parts=[];
  for(const side of [-1,1]) {
    parts.push(skin(box([.18,1.15,DECK_LENGTH],[side*(width/2+.09),-.57,0]),1,'uv',3),
      skin(box([width,1.15,.18],[0,-.57,side*(DECK_LENGTH/2+.09)]),1),
      skin(box([width+.36,.035,1.2],[0,.024,side*(DECK_LENGTH/2+.6)]),0),
      skin(box([.2,.08,DECK_LENGTH],[side*(width/2+.09),.025,0]),3,'uv',1,5));
  }
  return parts;
}
function deckParts(width) {
  const parts=[box([width,.39,DECK_LENGTH],[0,-.195,DECK_LENGTH/2],'#405162')];
  parts.push(skin(box([width-.36,.045,DECK_LENGTH-.16],[0,0,DECK_LENGTH/2]),2,'uv',2,5));
  for(let i=1;i<5;i++) parts.push(box([width-.36,.055,.055],[0,0,i*DECK_LENGTH/5],'#405162'));
  for(const side of [-1,1]) {
    parts.push(box([.17,.09,DECK_LENGTH],[side*(width/2-.09),0,DECK_LENGTH/2],'#FFC04C'));
  }
  return parts;
}

// A small set of water arcs and one batch of ballistic droplets. The GPU
// advances the droplets from the game clock, including during slow motion.
function createSurge() {
  const root=new THREE.Group();
  const streams=[];
  for(let i=0;i<12;i++) {
    const angle=i*2.4,r=.66+.48*(i%4)/3,height=1.03+(i%5)*.36;
    const points=[];
    for(let j=0;j<=10;j++) {
      const t=j/10;
      points.push(new THREE.Vector3(Math.cos(angle)*r*t,4*t*(1-t)*height,Math.sin(angle)*r*t));
    }
    streams.push({geometry:new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),14,.085,5,false),
      position:[0,.02,0],color:'#FFFFFF'});
  }
  root.add(light(streams,'#81DBFF',.52));
  const geometry=new THREE.BufferGeometry(),positions=new Float32Array(96*3);
  for(let i=0;i<96;i++) positions.set([Math.cos(i*2.4),Math.sin(i*2.4),(i*.617)%1],i*3);
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  const material=new THREE.PointsMaterial({color:'#EEFFFF',size:.13,transparent:true,opacity:.85,depthWrite:false});
  const clock=root.userData.clock={value:0};
  material.onBeforeCompile=shader=>{
    shader.uniforms.sprayTime=clock;
    shader.vertexShader='uniform float sprayTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      float t=fract(sprayTime*(.96+position.z*.28)+position.z);
      float h=4.0*t*(1.0-t)*(1.2+1.65*position.z);
      vec3 transformed=vec3(position.x*1.34*t,h,position.y*1.34*t);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.a*=1.0-smoothstep(.14,.5,length(gl_PointCoord-.5));');
  };
  const spray=new THREE.Points(geometry,material);
  spray.frustumCulled=false;
  root.add(spray);
  return root;
}

class CrossingView {
  constructor(game,plan) {
    this.plan=plan;
    const {width,x,z,deckX,deckZ,padZ,kind}=plan;
    // Keep reusable rigid geometry across retries, but release cropped tiles
    // and their materials as soon as the player leaves this short encounter.
    const world=game.world.surfaces;
    const surfaces=new WorldSurfaceLibrary({assets:world.assets,geometryOwner:world});
    this.root=new THREE.Group();
    this.root.userData.dispose=()=>surfaces.dispose();
    this.root.name='passage:'+kind;
    this.root.visible=false;
    game.worldGroup.add(this.root);
    this.opening=game.world.roadOpening;
    this.deck=assembly(surfaces,'deck:'+width,()=>deckParts(width*.94),'deck');
    this.deck.position.set(deckX,.026,deckZ-DECK_LENGTH/2);
    const pit=assembly(surfaces,'pit:'+width,()=>pitParts(width*.94),'deck');
    pit.position.set(deckX,0,deckZ);this.root.add(pit);
    this.pad=light(stripes(width*.8,0,2.7,true),mint);
    this.pad.position.set(x,.15,padZ);
    this.padField=field(width*.8,2.7,mint);
    this.padField.position.set(x,.143,padZ);
    this.rim=light(stripes(width,0,DECK_LENGTH),red,.8);
    this.rim.position.set(deckX,.118,deckZ);
    this.root.add(this.deck,this.rim,this.pad,this.padField);
    const markWidth=kind==='rail'?obstacleAt(plan,z).width:kind==='runway'?4:Math.min(width,2.68);
    this.warning=light(stripes(markWidth,0,8),red,.88);
    this.warning.position.set(x,.15,z);
    this.field=field(markWidth,8,red);
    this.field.position.set(x,.142,z);
    this.root.add(this.warning,this.field);
    const atlas=crossingAtlas[kind];
    const scenery={rail:railParts,press:factoryParts,tunnel:tunnelParts,runway:runwayParts}[kind];
    const frame=assembly(surfaces,kind+':frame',scenery,atlas);
    frame.position.set(0,0,z);
    this.root.add(frame);
    if(kind==='rail') {
      this.obstacle=assembly(surfaces,'express',trainParts,atlas);
      const railLength=plan.lead+15;
      this.railGlow=field(markWidth,railLength,red);
      this.railGlow.position.set(x,.121,z+railLength/2-plan.lead-3);
      this.root.add(this.railGlow);
      const lamps=light([-1,1].map(side=>box([.34,.115,.08],[side*.5,1.08,-9.61],'#FFFFFF')),'#FFF4BC');
      this.obstacle.add(lamps);
      const edge=game.currentChapter.roadWidth/2+.62;
      const posts=assembly(surfaces,'rail:signal:'+edge,()=>[-1,1].flatMap(side=>[
        box([.16,3.6,.16],[side*edge,1.56,0],'#445466'),
        box([.78,.91,.31],[side*edge,3.5,0],'#182333')]));
      posts.position.z=z;
      this.lights=light([-1,1].map(side=>({geometry:new THREE.CircleGeometry(.26,14).rotateY(Math.PI),
        position:[side*edge,3.5,-.17],color:'#FFFFFF'})),red);
      this.lights.position.z=z;
      this.root.add(posts,this.lights);
      // Move only the rails and sleepers; the gantries span the entire roadway.
      const track=assembly(surfaces,'express:track',railTrack,atlas);
      track.position.set(x,0,z);
      this.root.add(track);
    } else if(kind==='press') {
      this.obstacle=assembly(surfaces,'press:ram',pressParts,atlas);
      this.obstacle.scale.x=Math.min(1,width/2.68);
    } else if(kind==='runway') {
      this.obstacle=assembly(surfaces,'runway:tractor',tractorParts,atlas);
      this.airliner=assembly(surfaces,'runway:jet',jetParts,atlas);
      this.root.add(this.airliner);
    } else {
      this.obstacle=createSurge();
      const glass=new THREE.Mesh(new THREE.CylinderGeometry(7.59,7.59,72,32,1,true,-Math.PI/2,Math.PI).rotateX(-Math.PI/2),
        new THREE.MeshBasicMaterial({color:'#147997',transparent:true,opacity:.29,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false}));
      glass.position.set(0,2.65,z+9);
      this.root.add(glass);
    }
    this.obstacle.castShadow=true;
    this.root.add(this.obstacle);
    this.art=new CrossingArt(surfaces,this.root,plan);
  }

  sync(playerZ,time,locked,onRail=false) {
    const {kind,z,lead,deckZ,deckX,width,padZ}=this.plan;
    const d=z-playerZ,remaining=deckZ-playerZ;
    this.root.visible=true;
    const pulse=.5+.5*Math.sin(time*12);
    this.warning.visible=this.field.visible=d<lead && d>(kind==='rail'?-5.65:-3);
    this.field.material.opacity=.11+pulse*.2;
    this.warning.material.opacity=.66+pulse*.33;
    const moving=this.obstacle,pose=obstacleAt(this.plan,playerZ);
    moving.position.set(pose.x,0,pose.z);
    if(kind==='rail') {
      moving.visible=d<lead+6 && d>-10;
      moving.position.y=.08;
      this.railGlow.visible=onRail || d<=lead && d> -6;
      this.railGlow.material.opacity=(onRail?.42:.16)+.31*pulse;
      this.lights.material.color.set(this.railGlow.visible?red:mint).multiplyScalar(.45+.8*pulse);
    } else if(kind==='press') {
      moving.position.y=4.4*smooth(Math.abs(d),3,10);
      moving.visible=d>-5.5;
    } else if(kind==='runway') {
      moving.visible=Math.abs(d)<23;
      moving.rotation.y=this.plan.x>0 ? Math.PI:0;
      const flight=playerZ-z;
      this.airliner.position.set(flight*1.52,7.1+flight*.11,z+46-flight*.21);
      this.airliner.rotation.z=.12;
    } else {
      moving.scale.y=(.82+.18*pulse)*(1-smooth(Math.abs(d),2,13));
      moving.visible=Math.abs(d)<13;
      moving.rotation.y=Math.sin(time*2.3)*.18;
      moving.userData.clock.value=time;
    }
    this.pad.visible=this.padField.visible=!locked && playerZ<padZ+2 && remaining<lead+7;
    this.padField.material.opacity=.18+pulse*.19;
    this.rim.visible=remaining<lead+7;
    this.rim.material.color.set(locked?mint:red);
    this.rim.material.opacity=locked?.77:.53+pulse*.4;
    const drop=locked?0:1-smooth(remaining,4.8,10);
    this.deck.rotation.x=drop*.66;
    this.art.sync(d,time,drop,moving);
    this.opening.set(deckX,deckZ,width*.47,DECK_LENGTH*.5);
  }

  dispose() {
    this.opening.set(0,0,0,0);
    this.root.removeFromParent();
    disposeBranch(this.root);
  }
}

export {CrossingView};
