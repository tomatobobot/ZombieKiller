const TOUR_MAP_START=301;

const TOUR_MAPS=[
  {
    biome:'mirror_reservoir',title:'镜湖水库',mode:'GPReservoir',lanes:4,roadWidth:11.6,event:'convoy',
    horizon:'mirror_reservoir_horizon_v1',horizonY:36,horizonOpacity:.48,landmarkHeight:14,landmarkOffset:9,
    foundation:{bankOffset:8,halfWidth:4,halfDepth:4},
    gateway:{height:9.6,width:1.18,depth:1.9,cap:1.05,material:'concrete',color:'#9EAAA4'},
    surface:'water',
    palette:{roadBase:'#26383D',roadMid:'#455B5D',roadEdgeA:'#E5AB5C',roadEdgeB:'#CDDAD0',roadStripe:'#EAC57F',
      railColor:'#869A97',guideColor:'#8FCAC4',lampColor:'#FFD397',postColor:'#566C6E',
      skyTop:'#536B7C',skyBottom:'#C6D3CE',fogColor:'#7D9697',sunColor:'#F4DAC0'},
    light:{sky:'#BDD5D7',ground:'#394C48',sun:.78,ambient:.81,rim:.22,exposure:1.02,wet:.5,overcast:true},
    patrol:['ShieldEnemy','MortarEnemy','PlagueMedicEnemy']
  },
  {
    biome:'redrock_quarry',title:'赤岩矿场',mode:'GPQuarry',lanes:3,roadWidth:10.8,event:'crystals',
    horizon:'redrock_quarry_horizon_v1',horizonY:-6,landmarkHeight:12,landmarkOffset:8,
    gateway:{height:8.4,width:.92,depth:1.55,cap:1.55,material:'steel',color:'#9D7755'},
    ground:{tile:'riverbank_gravel_v1',color:'#B08369'},surface:'ground',
    palette:{roadBase:'#362A2A',roadMid:'#524039',roadEdgeA:'#D98D46',roadEdgeB:'#D7C2A7',roadStripe:'#E9B36A',
      railColor:'#876F66',guideColor:'#E8B375',lampColor:'#FFDFA9',postColor:'#66554D',
      skyTop:'#735666',skyBottom:'#DAB095',fogColor:'#A28077',sunColor:'#F4C79A'},
    light:{sky:'#EBCAB3',ground:'#5E413D',sun:.91,ambient:.72,rim:.21,exposure:1,wet:.04},
    patrol:['BastionEnemy','CleaverEnemy','MortarEnemy']
  },
  {
    biome:'blacksand_shipyard',title:'黑砂船坞',mode:'GPShipyard',lanes:4,roadWidth:12.2,event:'convoy',
    horizon:'blacksand_shipyard_horizon_v1',horizonY:38,landmarkHeight:19,landmarkOffset:10,
    foundation:{bankOffset:8,halfWidth:4.5,halfDepth:3.5},
    gateway:{height:11.3,width:1.24,depth:1.55,cap:1.7,material:'steel',color:'#5E7285'},
    surface:'water',
    palette:{roadBase:'#263041',roadMid:'#46535D',roadEdgeA:'#CE8F52',roadEdgeB:'#CBD3D7',roadStripe:'#EBBB80',
      railColor:'#8496A5',guideColor:'#8FC8E3',lampColor:'#FFE2AA',postColor:'#526378',
      skyTop:'#4D5D6D',skyBottom:'#B2C6C9',fogColor:'#748995',sunColor:'#D5E1DF'},
    light:{sky:'#BCD4DB',ground:'#34414A',sun:.52,ambient:.94,rim:.2,exposure:1.04,wet:.84,overcast:true},
    patrol:['MortarEnemy','ArcSentinelEnemy','LancerEnemy']
  },
  {
    biome:'rainforest_citadel',title:'雨林石城',mode:'GPRainforest',lanes:3,roadWidth:10.4,event:'nest',
    horizon:'rainforest_citadel_horizon_v1',horizonY:24,landmarkHeight:13,landmarkOffset:8,
    gateway:{height:8.7,width:1.64,depth:2.4,cap:1.15,material:'moss',color:'#9EAA83'},
    ground:{tile:'riverbank_gravel_v1',color:'#7F8767'},surface:'forest',rain:true,
    palette:{roadBase:'#28352B',roadMid:'#495749',roadEdgeA:'#A9AA6B',roadEdgeB:'#DFD6C1',roadStripe:'#C9C392',
      railColor:'#879479',guideColor:'#B0CF8C',lampColor:'#EBEDB6',postColor:'#5D6D54',
      skyTop:'#405C51',skyBottom:'#C9D4B3',fogColor:'#7C9681',sunColor:'#D8E3B6'},
    light:{sky:'#CEDCBA',ground:'#394D31',sun:.57,ambient:.87,rim:.19,exposure:1.03,wet:.75,overcast:true},
    patrol:['VenomEnemy','StalkerEnemy','ReaperEnemy']
  }
];

const TOUR_BIOMES=Object.fromEntries(TOUR_MAPS.map(({biome,title,surface,palette})=>[biome,{
  id:biome,name:title,surface,...palette,
  laneColor:'rgba(236,238,225,.73)',chevronColor:'rgba(223,228,210,.18)',scrollSpeed:.04
}]));
const tourMapsByBiome=new Map(TOUR_MAPS.map(map=>[map.biome,map]));

function tourMapForChapter(id) {
  if(id<TOUR_MAP_START) return null;
  const ordinal=id-TOUR_MAP_START,slot=ordinal%10;
  const decade=Math.floor(ordinal/10),originalSlot=6+(decade+1)%3;
  if(slot<6 || slot>8 || slot===originalSlot) return null;
  // Rotate the pairing every two decades. All four maps appear once per pair.
  const pair=Math.floor(decade/2),position=slot-6-(slot>originalSlot?1:0);
  return TOUR_MAPS[(decade*2+pair+position)%TOUR_MAPS.length];
}

export {TOUR_MAPS,TOUR_BIOMES,tourMapsByBiome,tourMapForChapter};
