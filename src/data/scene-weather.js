import {tourMapsByBiome} from './tour-maps.js';

const RAIN_INTERVALS={harbor:3,overgrown_city:3,mirror_reservoir:2,blacksand_shipyard:2,toxic_swamp:4};

function sceneWeather(chapter) {
  const {biome,id}=chapter;
  if(biome==='arctic_glacier' || biome==='glacier_bastion') return 'snow';
  if(biome==='orbital_blockade' || biome==='orbital_deck') return 'clear';
  if(biome==='storm_coast' || biome==='neon_cyber' || tourMapsByBiome.get(biome)?.rain) return 'rain';
  const interval=RAIN_INTERVALS[biome];
  // Advance the weather phase between ten-chapter rotations so a detour's
  // repeated slot does not pin the entire map to one condition.
  return interval && id && (id+Math.floor(id/10))%interval===0?'rain':'particles';
}

function weatherVelocity(biome,weather) {
  if(weather==='rain') return biome==='storm_coast'?[6.1,-17,3.8]:[2.6,-16,-1.25];
  if(weather==='snow') return biome==='glacier_bastion'?[2.4,-1.7,1.3]:[1.45,-1.3,-.72];
  if(biome==='lava_foundry') return [1.1,1.3,.45];
  if(biome==='toxic_swamp') return [.46,.36,.22];
  if(biome==='desert_ruins' || biome==='redrock_quarry') return [2.5,-.32,.76];
  return [.38,-.24,.49];
}

export {sceneWeather,weatherVelocity};
