import { QUALITY_PROFILES, QUALITY_KEY, initialQuality } from '../data/quality.js';

/** Rendering preferences are independent of campaign progress and never alter combat. */
class QualityController {
  constructor(game, {storage, enabled=true, mode}={}) {
    this.game=game;this.storage=null;
    try { this.storage=enabled ? storage===undefined ? globalThis.localStorage : storage : null; } catch {}
    let saved;
    try { saved=this.storage?.getItem(QUALITY_KEY); } catch {}
    this.mode=this.valid(mode) ? mode : this.valid(saved) ? saved : 'auto';
    this.level=this.mode==='auto' ? initialQuality() : this.mode;
    this.deviceLevel=initialQuality();
    this.frames=[];this.slowWindows=0;this.cooldown=0;
    this.stats={fps:0,p95:0};
  }
  valid(mode) {return mode==='auto' || Object.hasOwn(QUALITY_PROFILES,mode);}
  get profile() {return QUALITY_PROFILES[this.level];}
  setMode(mode) {
    if(!this.valid(mode)) return false;
    this.mode=mode;this.level=mode==='auto' ? initialQuality() : mode;
    this.frames=[];this.slowWindows=0;this.cooldown=15;
    try {this.storage?.setItem(QUALITY_KEY,mode);} catch {}
    this.apply();return true;
  }
  apply() {
    const deviceLevel=initialQuality();
    if(this.mode==='auto' && deviceLevel!==this.deviceLevel) {this.level=deviceLevel;this.frames=[];this.slowWindows=0;}
    this.deviceLevel=deviceLevel;
    const game=this.game, p=this.profile;
    game.renderer.setPixelRatio(Math.min(p.pixelRatio,globalThis.devicePixelRatio || 1));
    game.renderer.shadowMap.enabled=p.shadows;
    const sun=game.sunLight;
    if(sun) {
      sun.castShadow=p.shadows;
      if(sun.shadow.mapSize.x!==p.shadowSize) {
        sun.shadow.map?.dispose();sun.shadow.map=null;
        sun.shadow.mapSize.set(p.shadowSize,p.shadowSize);
        sun.shadow.needsUpdate=true;
      }
    }
    game.world?.river?.water.getRenderTarget().setSize(p.reflectionSize,p.reflectionSize);
    if(game.world?.river) game.world.river.water.material.uniforms.detailLayers.value=p.waterDetail;
    if(game.scenery) {
      game.scenery.drawDistance=p.distance;
      game.scenery.particles.geometry.setDrawRange(0,Math.min(p.weather,game.scenery.particles.geometry.attributes.position.count));
    }
    if(game.vfx) game.vfx.quality=p;
    game.ui?.syncQuality?.();
  }
  sample(dt) {
    if(globalThis.document?.hidden || !Number.isFinite(dt) || dt<=0 || dt>0.25) {this.frames=[];return;}
    this.cooldown=Math.max(0,this.cooldown-dt);
    this.frames.push(dt);
    if(this.frames.length<120) return;
    const frames=this.frames;this.frames=[];
    const sorted=[...frames].sort((a,b)=>a-b);
    this.stats={fps:frames.length/frames.reduce((a,b)=>a+b,0),p95:sorted[Math.ceil(sorted.length*.95)-1]*1000};
    if(this.mode!=='auto' || this.cooldown>0) return;
    this.slowWindows=this.stats.fps<42 ? this.slowWindows+1 : 0;
    if(this.slowWindows<3 || this.level==='low') return;
    this.level=this.level==='high' ? 'medium' : 'low';
    this.slowWindows=0;this.cooldown=15;this.apply();
  }
}
export { QualityController };
