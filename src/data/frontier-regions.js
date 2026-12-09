import {ENDGAME_MAPS} from './endgame-maps.js';
import {TOUR_MAPS} from './tour-maps.js';

// New regions start beyond the original campaign; each keeps a recognizable
// landscape while interleaving two established environments for shorter tours.
const FRONTIER_REGIONS=[
  {from:501,to:600,biome:'storm_coast',name:'风暴海岸',mode:'GPStorm',lanes:4,roadWidth:11.2,event:'convoy',sceneryCell:0,
    horizon:'storm_coast_horizon_v1',visits:['harbor','arctic_glacier'],monsters:['ArcSentinelEnemy','MortarEnemy','ShieldEnemy']},
  {from:601,to:700,biome:'overgrown_city',name:'蔓生遗城',mode:'GPOvergrown',lanes:3,roadWidth:10.6,event:'nest',sceneryCell:1,
    horizon:'overgrown_city_horizon_v1',horizonY:31,ground:{tile:'riverbank_gravel_v1',color:'#75856C'},
    visits:['toxic_swamp','sunset_canyon'],monsters:['VenomEnemy','SplitterEnemy','ReaperEnemy']},
  {from:701,to:800,biome:'crystal_cavern',name:'晶脉深窟',mode:'GPCrystal',lanes:4,roadWidth:11.6,event:'crystals',sceneryCell:2,
    horizon:'crystal_cavern_horizon_v1',horizonOpacity:.22,
    visits:['neon_cyber','orbital_deck'],monsters:['GravityTrapperEnemy','HailEnemy','LancerEnemy']}
];
const frontierRegion=id=>FRONTIER_REGIONS.find(r=>id>=r.from && id<=r.to);
function frontierTheme(id,themes) {
  const region=frontierRegion(id);if(!region)return null;
  const offset=(id-region.from)%10;
  if(id%10===0 || offset<6) return {...region,title:region.name};
  return themes.find(t=>t.biome===region.visits[offset%2]);
}
const FRONTIER_BIOMES={
  storm_coast:{id:'storm_coast',name:'风暴海岸',surface:'water',roadBase:'#182B32',roadMid:'#35434A',roadEdgeA:'#DFA743',roadEdgeB:'#DCE3D9',roadStripe:'#E9C86A',laneColor:'rgba(220,235,235,.72)',chevronColor:'rgba(128,197,211,.2)',railColor:'#8A9F9D',guideColor:'#68C5DA',lampColor:'#D6EBDE',postColor:'#526565',sunColor:'#C8D7DE',skyTop:'#253A48',skyBottom:'#96ADB2',fogColor:'#526F78',scrollSpeed:.12},
  overgrown_city:{id:'overgrown_city',name:'蔓生遗城',surface:'forest',roadBase:'#27342C',roadMid:'#435348',roadEdgeA:'#819B64',roadEdgeB:'#CECCB4',roadStripe:'#C2CF9B',laneColor:'rgba(227,239,205,.7)',chevronColor:'rgba(150,197,151,.18)',railColor:'#788973',guideColor:'#A8D7A0',lampColor:'#E1EAC1',postColor:'#596B53',sunColor:'#E9E8C1',skyTop:'#2E5047',skyBottom:'#ACCCB5',fogColor:'#688D78',scrollSpeed:.035},
  crystal_cavern:{id:'crystal_cavern',name:'晶脉深窟',surface:'cavern',roadBase:'#182731',roadMid:'#304653',roadEdgeA:'#74CDDA',roadEdgeB:'#574C7B',roadStripe:'#A3DFE2',laneColor:'rgba(174,228,231,.72)',chevronColor:'rgba(158,149,224,.2)',railColor:'#657A8E',guideColor:'#85DEE6',lampColor:'#C2B6EE',postColor:'#45566F',sunColor:'#91CAD6',skyTop:'#081923',skyBottom:'#355B67',fogColor:'#173B48',scrollSpeed:.025}
};
const FRONTIER_MAPS=[...FRONTIER_REGIONS,...ENDGAME_MAPS,...TOUR_MAPS];
const frontierMap=biome=>FRONTIER_MAPS.find(map=>map.biome===biome);
export {FRONTIER_REGIONS,FRONTIER_BIOMES,FRONTIER_MAPS,frontierRegion,frontierTheme,frontierMap};
