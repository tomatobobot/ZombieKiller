const QUALITY_PROFILES = {
  low: { name:'低', pixelRatio:1, shadowSize:512, shadows:false, reflectionSize:256, waterDetail:1,particles:90, burstScale:0.45, weather:30, distance:105 },
  medium: { name:'中', pixelRatio:1.5, shadowSize:1024, shadows:true, reflectionSize:512, waterDetail:2,particles:160, burstScale:0.7, weather:56, distance:130 },
  high: { name:'高', pixelRatio:2, shadowSize:2048, shadows:true, reflectionSize:1024, waterDetail:2,particles:260, burstScale:1, weather:100, distance:150 }
};
const QUALITY_KEY = 'dly_quality_v1';
function initialQuality({width=globalThis.innerWidth || 800, memory=globalThis.navigator?.deviceMemory}={}) {
  return memory && memory<=2 ? 'low' : width<700 ? 'medium' : 'high';
}
export { QUALITY_PROFILES, QUALITY_KEY, initialQuality };
