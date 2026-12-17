import {ROUTE_EVENTS} from './route-events.js';

const DECK_LENGTH=6.4;
const routes={
  harbor:['rail','runway','tunnel'],sunset_canyon:['press','rail'],arctic_glacier:['tunnel','rail'],
  desert_ruins:['runway','press'],mirror_reservoir:['tunnel','rail'],blacksand_shipyard:['press','rail'],
  storm_coast:['tunnel','rail'],neon_cyber:['rail','runway'],glacier_bastion:['tunnel','runway']
};

function crossingKind({biome,id},seed=0,endless=false) {
  const pool=routes[biome] ?? ['rail','press'];
  return pool[(Math.floor((id-1)/8)+(endless?seed:0))%pool.length];
}
const crossingAtlas={rail:'rail',press:'factory',runway:'airport'};

function obstacleAt({x,z,kind},playerZ) {
  if(kind==='rail') return {x,z:z+10+(z-playerZ)*2.55,width:2.48,length:20};
  if(kind==='runway') {
    // Brake through the crossing so even the last row of a full triangle can
    // clear the opposite edge. Resume normal speed outside the contact zone.
    const d=z-playerZ,near=Math.max(-5,Math.min(5,d));
    return {x:x+Math.sign(x)*(near*.2+(d-near)*.94),z,width:4,length:2.18};
  }
  return {x,z,width:2.65,length:kind==='press'?4.85:2.8};
}

// Reserve a short section in the authored approach. Never move a gate, rescue,
// fork or pickup to fit a hazard. The nominal pace sets distances, not a timer.
function crossingPlan(chapter,events,objects,seed=0,endless=false) {
  const {id,moveSpeed:speed,lanes,roadWidth,baseLength}=chapter;
  const kind=crossingKind(chapter,seed,endless);
  const width=roadWidth/lanes;
  const side=(id+seed)%2?1:-1;
  const inner=lanes%2?0:side*width/2;
  const lane=lanes===3?side*width:inner;
  const padGap=Math.max(12,speed*1.12);
  const free=(lo,hi)=>!(id===4 && lo<385 && hi>296) && !objects.some(o=>o.z>=lo && o.z<=hi);
  const windows=[];
  let start=chapter.mode==='GP2003'?178:150;
  for(const e of events) {
    if(e.z>=baseLength) break;
    windows.push([start,e.z]);
    start=Math.max(start,e.z+speed*ROUTE_EVENTS[e.kind].duration);
  }
  windows.push([start,baseLength]);
  let best=null;
  for(const [from,to] of windows) {
    const min=Math.ceil(from+2.05*speed);
    for(let deck=Math.floor(to-10);deck>min;deck-=2) {
      if(!free(deck-padGap-5,deck+9)) continue;
      const first=Math.floor(deck-Math.max(2.65*speed,padGap+13));
      for(let z=first;z>=Math.max(min,deck-5.8*speed);z-=2) {
        if(!free(z-10,z+10)) continue;
        const score=deck-z+Math.abs(z-216)*.03+(free(z-10,deck+9)?0:100);
        if(!best || score<best.score) best={score,z,deck};
        break;
      }
    }
  }
  if(!best) return null;
  const {z,deck}=best;
  return {kind,width,x:lane,z,deckX:lanes===3?0:-lane,deckZ:deck,padZ:deck-padGap,lead:speed*2.05};
}

export {crossingPlan,crossingKind,crossingAtlas,obstacleAt,DECK_LENGTH};
