import {WATERWAYS} from './waterways.js';

const SURFACE_MODES={water:'river',canyon:'river',ice:'river',desert:'river',acid:'river',
  lava:'lava',cyber:'grid',space:'space',forest:'ground',cavern:'ground',ground:'ground'};

// A new liquid theme must declare a channel, never silently become a scrolling floor.
function surfaceMode(biome) {
  const mode=SURFACE_MODES[biome.surface];
  if(!mode) throw new Error(`Unknown scene surface: ${biome.id}/${biome.surface}`);
  if(mode==='river' && !Object.hasOwn(WATERWAYS,biome.id)) throw new Error(`Missing waterway profile: ${biome.id}`);
  return mode;
}

export {surfaceMode};
