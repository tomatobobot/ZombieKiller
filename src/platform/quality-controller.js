import { QUALITY_PROFILES, QUALITY_KEY, initialQuality,mobileDevice,effectiveQuality } from '../data/quality.js';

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
    this.mobile=mobileDevice();this.resolutionScale=1;this.renderFPS=60;this._profile=null;
    this.frames=[];this.slowWindows=0;this.cooldown=0;
    this.stats={fps:0,p95:0};
  }
  valid(mode) {return mode==='auto' || Object.hasOwn(QUALITY_PROFILES,mode);}
  get profile() {return this._profile ||= {...effectiveQuality(this.level,this.mobile,this.resolutionScale),fps:this.renderFPS};}
  setMode(mode) {
    if(!this.valid(mode)) return false;
    this.mode=mode;this.level=mode==='auto' ? initialQuality() : mode;
    this.resolutionScale=1;this.renderFPS=60;
    this.frames=[];this.slowWindows=0;this.cooldown=15;
    try {this.storage?.setItem(QUALITY_KEY,mode);} catch {}
    this.apply();return true;
  }
  apply() {
    const deviceLevel=initialQuality();
    if(this.mode==='auto' && deviceLevel!==this.deviceLevel) {this.level=deviceLevel;this.renderFPS=60;this.resolutionScale=1;this.frames=[];this.slowWindows=0;}
    this.deviceLevel=deviceLevel;
    this.mobile=mobileDevice();this._profile=null;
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
    game.world?.river?.setQuality(p);
    if(game.scene?.fog) {game.scene.fog.far=p.distance-8;game.scene.fog.near=Math.min(46,(p.distance-8)*.45);}
    if(game.scenery) {
      game.scenery.drawDistance=p.distance;
      game.scenery.particles.geometry.setDrawRange(0,Math.min(p.weather,game.scenery.particles.geometry.attributes.position.count));
    }
    if(game.vfx) game.vfx.quality=p;
    if(game.hud && game.hud.dpr!==Math.min(p.uiPixelRatio,globalThis.devicePixelRatio || 1)) game.hud.resize(p.uiPixelRatio);
    for(const view of [game.ui?.interface,game.ui?.upgradePicker]) if(view && view.dpr!==Math.min(p.uiPixelRatio,globalThis.devicePixelRatio || 1)) view.resize();
    game.requestRender?.();
    game.ui?.syncQuality?.();
  }
  sample(dt,work=0) {
    if(globalThis.document?.hidden || !Number.isFinite(dt) || dt<=0 || dt>0.25) {this.frames=[];return;}
    if(this.game.fsm && this.game.fsm.currentStateId!=='PLAYING') {this.frames=[];return;}
    this.cooldown=Math.max(0,this.cooldown-dt);
    this.frames.push(dt);
    if(this.frames.length<this.profile.fps*2) return;
    const frames=this.frames;this.frames=[];
    const sorted=[...frames].sort((a,b)=>a-b);
    this.stats={fps:frames.length/frames.reduce((a,b)=>a+b,0),p95:sorted[Math.ceil(sorted.length*.95)-1]*1000,work:work*1000};
    if(this.mode!=='auto' || this.cooldown>0 || this.game.fsm && this.game.fsm.currentStateId!=='PLAYING') return;
    this.slowWindows=this.stats.fps<this.profile.fps*.7 ? this.slowWindows+1 : 0;
    if(this.slowWindows<3) return;
    // Start at full fidelity on phones too. Only measured, sustained overload
    // changes cadence first; visual quality is a later fallback.
    if(this.renderFPS===60) {
      this.renderFPS=30;
    } else if(this.level==='low') {
      if(!this.mobile || this.resolutionScale<=.75) return;
      this.resolutionScale=Math.max(.75,this.resolutionScale-.1);
    } else this.level=this.level==='high' ? 'medium' : 'low';
    this.slowWindows=0;this.cooldown=15;this.apply();
  }
}
export { QualityController };
