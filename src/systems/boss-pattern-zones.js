import {THREE} from '../engine/three.js';

// Aimed skills lock the squad's position; patterned fields keep explicit safe
// lanes. Visible lane fields span the full lane so seams are not invisible gaps.
const aimed=new Set(['rockfall','meteor','crystalVolley','sporeburst','roots','eruption','sandquake','poison','drain']);
function bossLaneZone(chapter,lane,z,length) {
  const width=chapter.roadWidth/chapter.lanes;
  return {x:-chapter.roadWidth/2+width*(lane+.5),z,width,length};
}
function bossPatternZones(chapter,kind,attackIndex,playerX,playerZ,bossZ) {
  const laneW=chapter.roadWidth/chapter.lanes;
  const lane=THREE.MathUtils.clamp(Math.floor((playerX+chapter.roadWidth/2)/laneW),0,chapter.lanes-1);
  const depth=bossZ-playerZ+12,z=playerZ+depth/2-6;
  let lanes=[lane];
  if(['rockfall','meteor','crystalVolley','sporeburst'].includes(kind)) lanes=[lane,(lane+Math.max(1,Math.floor(chapter.lanes/2)))%chapter.lanes];
  if(kind==='laser' || kind==='gravity' || kind==='powerline') {
    lanes=[lane,(lane+Math.floor(chapter.lanes/2))%chapter.lanes];
  }
  // begin() has advanced attackIndex already. Each pulse is two attacks apart.
  if(kind==='pulse') lanes=Array.from({length:chapter.lanes},(_,i)=>i).filter(i=>i%2===Math.floor(attackIndex/2)%2);
  if(kind==='lavafield' || kind==='resonance') {
    const safe=(lane+1)%chapter.lanes;lanes=Array.from({length:chapter.lanes},(_,i)=>i).filter(i=>i!==safe);
  }
  lanes=[...new Set(lanes)].slice(0,Math.max(1,chapter.lanes-1));
  let zones=lanes.map(i=>bossLaneZone(chapter,i,z,depth));
  if(aimed.has(kind)) {
    const width=laneW*.82;
    zones[0]={x:THREE.MathUtils.clamp(playerX,-chapter.roadWidth/2+width/2,chapter.roadWidth/2-width/2),z:playerZ,width,length:8};
  }
  if(kind==='landslide' || kind==='stormfront') zones=[{x:(playerX>=0?1:-1)*chapter.roadWidth/4,z,width:chapter.roadWidth/2-.35,length:depth}];
  if(kind==='sandblast') zones=[{x:0,z,width:chapter.roadWidth,length:depth}];
  return zones;
}

export {bossLaneZone,bossPatternZones};
