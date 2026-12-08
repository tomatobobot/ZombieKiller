import {tourMapsByBiome} from './tour-maps.js';

const RAIN_INTERVALS={harbor:3,overgrown_city:3,mirror_reservoir:2,blacksand_shipyard:2,toxic_swamp:4};

function sceneWeather(chapter) {
  const {biome,id}=chapter;
  if(biome==='arctic_glacier' || biome==='glacier_bastion') return 'snow';
  if(biome==='orbital_blockade') return 'clear';
  if(biome==='storm_coast' || biome==='neon_cyber' || tourMapsByBiome.get(biome)?.rain) return 'rain';
  const interval=RAIN_INTERVALS[biome];
  // Advance the weather phase between ten-chapter rotations so a detour's
  // repeated slot does not pin the entire map to one condition.
  return interval && id && (id+Math.floor(id/10))%interval===0?'rain':'particles';
}

export {sceneWeather};
