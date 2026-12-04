const QUALITY_PROFILES = {
  low: { name:'低', pixelRatio:1, shadowSize:512, shadows:false, reflectionSize:256, reflectionFPS:8,waterDetail:1,particles:90, burstScale:0.45, weather:30, distance:105 },
  medium: { name:'中', pixelRatio:1.5, shadowSize:1024, shadows:true, reflectionSize:512, reflectionFPS:15,waterDetail:2,particles:160, burstScale:0.7, weather:56, distance:130 },
  high: { name:'高', pixelRatio:2, shadowSize:2048, shadows:true, reflectionSize:1024, reflectionFPS:30,waterDetail:2,particles:260, burstScale:1, weather:100, distance:150 }
};
const QUALITY_KEY = 'dly_quality_v1';
function mobileDevice({width=globalThis.innerWidth || 800,height=globalThis.innerHeight || 600,
  coarse=globalThis.matchMedia?.('(pointer: coarse)').matches || false,touch=globalThis.navigator?.maxTouchPoints || 0}={}) {
  return coarse || touch>0 && Math.min(width,height)<1024 || width<700;
}
function initialQuality(options={}) {
  const memory=options.memory ?? globalThis.navigator?.deviceMemory;
  return memory && memory<=2 ? 'low' : 'high';
}
function effectiveQuality(level,mobile,scale=1) {
  const p={...QUALITY_PROFILES[level],fps:60,idleFPS:30,uiPixelRatio:2};
  p.pixelRatio*=scale;
  return p;
}
export { QUALITY_PROFILES, QUALITY_KEY, initialQuality, mobileDevice,effectiveQuality };
