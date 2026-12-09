// Optional moving objectives share the existing route; they never extend or stop travel.
const ROUTE_EVENTS = {
  convoy:{name:'护送维修车',icon:'supplyWing',artCell:3,color:'#E7BD78',duration:8,reward:{units:6,shield:3,gold:50},rewardKeys:['units','shield']},
  nest:{name:'摧毁孢巢',icon:'pyroCore',artCell:4,color:'#BDD58B',duration:8,reward:{energy:30,overdrive:8},rewardKeys:['energy','overdrive']},
  crystals:{name:'晶核连破',icon:'stormLink',artCell:5,color:'#ADDFF0',duration:8,reward:{energy:40,shield:2,overdrive:5},rewardKeys:['energy','shield']},
  iceCrossing:{name:'冰原穿行',icon:'frostCore',color:'#B8F4FF',duration:8,reward:{units:5,shield:3},rewardKeys:['units','shield']},
  relayBreach:{name:'中继破锁',icon:'stormLink',color:'#FFD093',duration:8,reward:{energy:45,overdrive:7},rewardKeys:['energy','overdrive']},
  supply: {name:'补给追击',icon:'supplyWing',color:'#8fe2b0',duration:8,reward:{units:4,shield:2,gold:30},rewardKeys:['units','shield']},
  charge: {name:'夺取充能',icon:'battery',color:'#8de7ff',duration:8,reward:{energy:60,shield:2,freeze:2},rewardKeys:['energy','shield']},
  bounty: {name:'限时歼灭',icon:'elite',color:'#ffb36b',duration:8,reward:{gold:75,overdrive:6},rewardKeys:['gold','overdrive']}
};
const rewardArt={units:'recovery',shield:'armor',energy:'battery',gold:'salvage',overdrive:'assault'};
function rewardBadges(reward,keys) {
  return keys.map(key=>[rewardArt[key],key==='overdrive'?`${reward[key]}s`:`+${reward[key]}`]);
}
function routeEventReward(kind) {
  const spec=ROUTE_EVENTS[kind];
  return rewardBadges(spec.reward,spec.rewardKeys);
}

function routeEventPlan(chapter,stages=[],choices=[],seed=0) {
  const speed=chapter.moveSpeed,buffer=speed*1.5;
  const boundaries=[...stages,...choices].map(s=>s.z).sort((a,b)=>a-b);
  const segments=[];let start=65;
  for(const z of [...boundaries,chapter.length-75]) {
    segments.push([start,z-buffer]);start=z+buffer;
  }
  const kinds=['supply','charge','bounty'],events=[];
  for(const [from,to] of segments) {
    for(let z=from;z+speed*8<=to;z+=speed*15) {
      const index=events.length;
      let kind=kinds[(index+seed%3)%3];
      // Authored openings contain negative gates and obstacles in changing lanes.
      // Reserve lane occupation for the clear extension so a marker cannot lead into a trap.
      if(kind==='charge' && z<chapter.baseLength) kind=index%2?'bounty':'supply';
      const lane=(chapter.id+index+seed)%chapter.lanes;
      events.push({index,kind,z,lane,state:'pending'});
    }
  }
  // Replace an existing optional slot in the clear extension: no longer route,
  // no overlap with missions/forks and no extra active-event budget.
  if(chapter.frontierEvent) {
    const slot=events.find(e=>e.z>=chapter.baseLength);
    if(slot) slot.kind=chapter.frontierEvent;
  }
  return events;
}

export { ROUTE_EVENTS, routeEventPlan, routeEventReward, rewardBadges };
