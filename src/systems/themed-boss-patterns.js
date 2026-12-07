import {THREE} from '../engine/three.js';
import {BOSS_THEMES} from '../data/bosses.js';

function ensureCovers(system) {
  if(system.covers.length) return;
  const g=system.game,p=g.player,width=g.currentChapter.roadWidth;
  for(const side of [-1,1]) {
    const x=side*width/4,z=p.z+3;
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(width*.16,.85,.7),g.world.surfaces.structure(0,'#c0ab86'));
    mesh.name='可破坏沙海掩体';mesh.position.set(x,.425,z);mesh.receiveShadow=true;system.root.add(mesh);
    const marker=system.marker({x,z:p.z-1,width:width*.18,length:5},'#85DCDE');
    system.covers.push({x,z,hp:2,mesh,marker,width:width*.18});
  }
}
function isCovered(system) {
  const p=system.game.player;
  return system.covers.some(c=>c.hp>0 && Math.abs(p.x-c.x)<c.width/2 && p.z<c.z && p.z>c.z-8);
}
function breakCovers(system,zones) {
  for(let i=system.covers.length-1;i>=0;i--) {
    const c=system.covers[i];
    if(!zones.some(z=>Math.abs(c.x-z.x)<z.width/2+c.width/2)) continue;
    c.hp--;system.game.vfx.burst(c.x,.65,c.z,'#CDBB99',8,4,.7);
    if(c.hp<=0) {system.remove(c.mesh);system.remove(c.marker);system.covers.splice(i,1);}
    else c.mesh.scale.y=.75;
  }
}
function themedPhase(system,boss,attack) {
  const g=system.game,p=g.player,ch=g.currentChapter,theme=BOSS_THEMES[boss.theme];
  if(!theme.patterns) return null;
  const kind=theme.patterns[attack],laneW=ch.roadWidth/ch.lanes;
  const lane=Math.max(0,Math.min(ch.lanes-1,Math.floor((p.x+ch.roadWidth/2)/laneW)));
  const depth=boss.z-p.z+12,z=p.z+depth/2-6;
  const zone=i=>({x:-ch.roadWidth/2+laneW*(i+.5),z,width:laneW*.82,length:depth});
  let lanes=[lane],zones;
  if(['rockfall','meteor','crystalVolley','sporeburst'].includes(kind)) lanes=[lane,(lane+Math.max(1,Math.floor(ch.lanes/2)))%ch.lanes];
  if(kind==='laser' || kind==='gravity' || kind==='powerline') lanes=[0,ch.lanes-1];
  if(kind==='pulse') lanes=Array.from({length:ch.lanes},(_,i)=>i).filter(i=>i%2===system.attackIndex%2);
  if(kind==='lavafield' || kind==='resonance') {
    const safe=(lane+1)%ch.lanes;lanes=Array.from({length:ch.lanes},(_,i)=>i).filter(i=>i!==safe);
  }
  lanes=[...new Set(lanes)].slice(0,Math.max(1,ch.lanes-1));zones=lanes.map(zone);
  if(kind==='landslide' || kind==='stormfront') zones=[{x:(p.x>=0?1:-1)*ch.roadWidth/4,z,width:ch.roadWidth/2-.35,length:depth}];
  if(kind==='sandblast') {ensureCovers(system);zones=[{x:0,z,width:ch.roadWidth,length:depth}];}
  const phase={kind,zones,elapsed:0,duration:1.4,impactZ:p.z,markers:zones.map(z=>system.marker(z,theme.color)),balls:[]};
  if(kind==='rockfall' || kind==='meteor' || kind==='crystalVolley') {
    phase.launch={x:boss.x,y:8,z:boss.z};
    for(const _ of zones) {
      const ball=new THREE.Mesh(new THREE.IcosahedronGeometry(kind==='meteor'?.4:.32,1),new THREE.MeshBasicMaterial({color:theme.color}));
      system.root.add(ball);phase.balls.push(ball);
    }
  }
  return phase;
}
const fieldKinds=new Set(['laser','pulse','eruption','lavafield','poison','drain','gravity','powerline','roots','resonance']);
function impactThemed(system,boss,phase) {
  const theme=BOSS_THEMES[boss.theme];if(!theme.patterns) return false;
  const g=system.game,covered=phase.kind==='sandblast' && isCovered(system);
  for(const [i,zone] of phase.zones.entries()) {
    g.vfx.shockwave(zone.x,.12,g.player.z,theme.color,zone.width,.4);
    if(fieldKinds.has(phase.kind)) {
      if(system.hazards.length>=4) {system.remove(system.hazards[0].marker);system.hazards.shift();}
      system.hazards.push({kind:phase.kind,zone,marker:phase.markers[i],life:phase.kind==='poison' || phase.kind==='drain'?2.4:1.8,tick:0});
      phase.markers[i].children[0].material.opacity=.4;
    } else {
      if(!covered && system.contains(zone)) g.interactions.damagePlayer(phase.kind==='rockfall'?3:2,theme.attacks[(system.attackIndex-1)%2]);
      system.remove(phase.markers[i]);
    }
  }
  if(phase.kind==='sandblast' || phase.kind==='sandquake') breakCovers(system,phase.zones);
  phase.balls.forEach(ball=>system.remove(ball));system.recover(boss);return true;
}
function updateField(system,hazard,dt) {
  const g=system.game,p=g.player;
  if(hazard.kind==='gravity' && system.contains(hazard.zone) && !g.dodge.active) p.targetX+=Math.sign(hazard.zone.x-p.x)*dt*.6;
  if(hazard.tick>0 || !system.contains(hazard.zone)) return;
  hazard.tick=.9;
  const hit=g.interactions.damagePlayer(['eruption','lavafield'].includes(hazard.kind)?2:1,'首领领域');
  if(hit===true && hazard.kind==='drain') g.boss.hp=Math.min(g.boss.maxHp,g.boss.hp+g.boss.maxHp*.02);
  if(hit===true && hazard.kind==='roots') p.chillTimer=Math.max(p.chillTimer,1.5);
  if(hit===true && (!hazard.kind || hazard.kind==='fissure')) {system.chill=2;p.chillTimer=Math.max(p.chillTimer,2);}
}
export {themedPhase,impactThemed,updateField,isCovered};
