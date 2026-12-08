const ENDGAME_MAPS = [
  {biome:'glacier_bastion',mode:'GPGlacierBastion',lanes:4,roadWidth:11.8,
    horizon:'glacier_bastion_horizon_v1',horizonY:-22,landmarkHeight:10},
  {biome:'orbital_blockade',mode:'GPOrbitalBlockade',lanes:4,roadWidth:12.4,
    horizon:'orbital_blockade_horizon_v1',horizonY:-24,landmarkHeight:16,landmarkOffset:12}
];

const ENDGAME_BIOMES = {
  glacier_bastion:{
    id:'glacier_bastion',name:'冰原防线',surface:'ice',
    roadBase:'#313E48',roadMid:'#52616B',roadEdgeA:'#CA974F',roadEdgeB:'#D9E8EA',roadStripe:'#D9CB9A',
    laneColor:'rgba(214,240,245,.7)',chevronColor:'rgba(157,219,232,.16)',
    railColor:'#90A7AB',guideColor:'#ADE5E9',lampColor:'#FFE0A0',postColor:'#637982',sunColor:'#BBE2EC',
    skyTop:'#537B93',skyBottom:'#CDDEE2',fogColor:'#A4BCC4',scrollSpeed:.04
  },
  orbital_blockade:{
    id:'orbital_blockade',name:'轨道封锁',surface:'space',
    roadBase:'#211F2D',roadMid:'#3E394D',roadEdgeA:'#DC9A55',roadEdgeB:'#82689A',roadStripe:'#E7AB6B',
    laneColor:'rgba(213,197,233,.7)',chevronColor:'rgba(174,139,211,.2)',
    railColor:'#77728C',guideColor:'#BE9FD5',lampColor:'#FFD09A',postColor:'#4E425D',sunColor:'#C9BCE4',
    skyTop:'#090819',skyBottom:'#291C34',fogColor:'#21172C',scrollSpeed:.02
  }
};

export {ENDGAME_MAPS,ENDGAME_BIOMES};
