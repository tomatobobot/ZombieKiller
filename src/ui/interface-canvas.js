import {Audio} from '../platform/audio.js';
import {EventScope} from '../platform/event-scope.js';
import {interfaceLayout,interfaceHit,readSafeInsets} from './interface-layout.js';
import {panel,text,skillImage} from './canvas-paint.js';
import {drawBattleInterface} from './interface-battle.js';
import {drawInterfaceScreen} from './interface-screens.js';

class InterfaceCanvas {
  constructor(game,ui) {
    this.game=game;this.ui=ui;this.canvas=document.getElementById('interface-canvas');this.ctx=this.canvas.getContext('2d');
    this.events=new EventScope();this.hits=[];this.focused=null;this.hovered=null;this.pressed=null;this.generation=0;this.dirty=true;
    this.resize();this.bind();
  }
  resize() {
    this.width=this.canvas.clientWidth || globalThis.innerWidth;this.height=this.canvas.clientHeight || globalThis.innerHeight;
    this.bounds=null;
    this.dpr=Math.min(this.game.quality?.profile.uiPixelRatio || 2,globalThis.devicePixelRatio || 1);this.canvas.width=Math.round(this.width*this.dpr);this.canvas.height=Math.round(this.height*this.dpr);
    this.layout=interfaceLayout(this.width,this.height,readSafeInsets(this.canvas));this.hudInset=this.layout.hudBottom;
    this.resetInput();
  }
  resetInput() {
    if(this.hovered) this.canvas.style.cursor='default';
    this.pressed=null;this.focused=this.hovered=null;this.generation++;this.dirty=true;
  }
  point(e) {
    const r=this.bounds ??= this.canvas.getBoundingClientRect();
    return {x:(e.clientX-r.left)*this.width/Math.max(1,r.width),y:(e.clientY-r.top)*this.height/Math.max(1,r.height)};
  }
  bind() {
    this.events.listen(this.canvas,'pointerdown',e=>{
      this.bounds=null;
      this.render();const p=this.point(e),hit=interfaceHit(this.hits,p.x,p.y);
      if(!hit) {if(this.ui.screen!=='playing' && this.ui.screen!=='lobby') e.stopPropagation();return;}
      e.preventDefault();e.stopPropagation();
      if(this.pressed || e.button>0) return;
      Audio.unlock();this.canvas.focus?.({preventScroll:true});this.focused=null;
      this.pressed={id:hit.id,started:performance.now(),pointerId:e.pointerId,x:p.x,y:p.y,generation:this.generation,cancelled:false};
      if(Number.isFinite(e.pointerId)) this.canvas.setPointerCapture?.(e.pointerId);this.dirty=true;
    });
    this.events.listen(this.canvas,'pointermove',e=>{
      if(this.game.pointerActive && this.game.movePointerId===e.pointerId) return;
      const press=this.pressed?.pointerId===e.pointerId?this.pressed:null;
      const touch=e.pointerType==='touch';
      const p=press || !touch?this.point(e):null;
      if(press && !press.cancelled && Math.hypot(p.x-press.x,p.y-press.y)>12) {
        press.cancelled=true;this.dirty=true;
      }
      const hovered=touch?null:interfaceHit(this.hits,p.x,p.y)?.id ?? null;
      if(hovered!==this.hovered) {
        this.hovered=hovered;this.canvas.style.cursor=hovered?'pointer':'default';this.dirty=true;
      }
    });
    this.events.listen(this.canvas,'pointerup',e=>{
      const press=this.pressed;if(!press || press.pointerId!==e.pointerId) return;
      e.preventDefault();e.stopPropagation();const endless=this.holdProgress===1;this.pressed=null;this.dirty=true;
      const p=this.point(e),hit=interfaceHit(this.hits,p.x,p.y);
      if(!press.cancelled && press.generation===this.generation && Math.hypot(p.x-press.x,p.y-press.y)<=12 && hit?.id===press.id) {
        if(endless) this.game.startEndless();
        else this.activate(hit);
      }
    });
    const cancel=e=>{if(this.pressed?.pointerId===e.pointerId) {this.pressed=null;this.dirty=true;}};
    this.events.listen(this.canvas,'pointercancel',cancel);this.events.listen(this.canvas,'lostpointercapture',cancel);
    this.events.listen(this.canvas,'pointerleave',()=>{
      if(this.hovered) {this.hovered=null;this.canvas.style.cursor='default';this.dirty=true;}
    });
    this.events.listen(this.canvas,'focusin',e=>{const hit=this.hits.find(h=>h.node===e.target);if(hit) {this.focused=hit.id;this.dirty=true;}});
    this.events.listen(globalThis,'blur',()=>this.resetInput());
  }
  get holdProgress() {
    const p=this.pressed;
    if(this.ui.screen!=='lobby' || p?.id!=='btnStartSelected' || p.cancelled) return 0;
    return Math.min(1,Math.max(0,(performance.now()-p.started)/750));
  }
  activate(hit) {if(!hit || hit.disabled) return false;this.dirty=true;hit.run();return true;}
  handleKey(e) {
    if(this.ui.screen==='choosing') return false;
    this.render();const code=e.code || e.key;
    if(code==='Escape' && this.ui.screen==='center') {
      e.preventDefault();if(!e.repeat) this.ui.showScreen('lobby');return true;
    }
    if(code==='Escape' && this.ui.screen==='campaign') {
      e.preventDefault();if(!e.repeat) this.ui.campaignBack();return true;
    }
    const focusable=this.hits.filter(h=>!h.disabled);
    if(code==='Tab' || (this.ui.screen!=='playing' && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(code))) {
      if(!focusable.length) return false;e.preventDefault();
      const old=focusable.findIndex(h=>h.id===this.focused),back=e.shiftKey || code==='ArrowLeft' || code==='ArrowUp';
      const i=code==='Home'?0:code==='End'?focusable.length-1:old<0?(back?focusable.length-1:0):(old+(back?-1:1)+focusable.length)%focusable.length;
      const hit=focusable[i];this.focused=hit.id;
      if(hit.node?.focus) hit.node.focus({preventScroll:true});else {this.canvas.focus?.({preventScroll:true});this.canvas.ariaLabel=hit.label;}
      this.dirty=true;return true;
    }
    if((code==='Enter' || code==='Space') && this.focused) {
      e.preventDefault();if(!e.repeat) this.activate(focusable.find(h=>h.id===this.focused));return true;
    }
    return false;
  }
  button(r,id,label,{color='#9bdfe9',selected=false,disabled=false,icon,run,node,register=true}={}) {
    const ctx=this.ctx,dom=node || this.ui.dom[id],pressed=this.pressed?.id===id && !this.pressed.cancelled;
    const lit=this.focused===id || this.hovered===id || selected;
    ctx.save();if(disabled) ctx.globalAlpha*=.48;
    panel(ctx,r,pressed?'#2e5669f5':lit?'#244858f2':'#102735eb',lit?color:'#7292a655',6);
    if(icon) skillImage(ctx,this.game.assets,icon,{x:r.x+8,y:r.y+(r.h-30)/2,w:30,h:30});
    text(ctx,label,r.x+r.w/2+(icon?13:0),r.y+r.h/2,r.w<70?12:13,lit?color:'#e1eef5','center',600);
    if(this.focused===id) {ctx.strokeStyle=color;ctx.lineWidth=2;ctx.strokeRect(r.x+3,r.y+3,r.w-6,r.h-6);}
    ctx.restore();
    if(register) this.hits.push({...r,id,label,disabled,node:dom,run:run || (()=>dom?.click())});
  }
  difficulty(id) {
    this.game.selectedDifficulty=id;this.game.saveData.difficulty=id;this.game.saveProgress();this.ui.renderDifficultyPills();this.dirty=true;
  }
  key() {
    const {game:g,ui}=this,p=g.player,m=ui.expeditionVisible?ui.expeditionView:null;
    if(ui.screen==='loading') return `loading:${g.currentChapter.id}:${g.loading.target}:${ui.loadingPercent}`;
    const mission=m?.routeVisual
      ? [m.title,m.routeVisual,m.selected,Math.floor((m.remaining ?? 0)*24),Math.floor((m.eventProgress ?? 0)*30),m.escorting,m.landed,m.arrow,m.danger,m.rewards,m.time]
      : m && [m.title,m.detail,Math.floor(m.progress),m.completed,m.kind,m.artCell,m.upcoming,m.routeEvent,m.time,Math.floor(m.eventProgress*30)];
    return JSON.stringify([ui.screen,Math.floor(this.holdProgress*60),g.endless?.distance(g),g.selectedChapterId,g.selectedDifficulty,g.currentChapter.id,g.activeDiff?.id,Audio.muted,
      p?.count,p?.shield,p?.droneCount,p?.weaponId,p?.formationMode,Math.ceil((p?.formationCooldown || 0)*10),Math.ceil(g.dodge.counterTimer*10),g.firepower.tier,Math.min(75,g.kills),g.expedition.lastStand.hint,g.expedition.crossing.hint,g.runGold,Math.floor(g.skillEnergy),Math.ceil(g.dodge.cooldown*10),g.subFsm.currentStateId,ui.dodgeDisabled,
      mission,g.rescuedRoles,g.survivors.map(n=>n.role),ui.radioNotice,ui.toastNotice,ui.rosterVisible,ui.pauseVisible,
      g.quality.mode,g.quality.level,ui.screen==='result'?ui.resultView:null,ui.campaign?.title]);
  }
  render() {
    if(this.ui.expeditionVisible && this.game.player) this.game.expedition.syncHud();
    const key=this.key(),assetRevision=this.game.assets.revision;
    if(!this.dirty && this.lastKey===key && this.assetRevision===assetRevision) return;
    this.lastKey=key;this.assetRevision=assetRevision;this.dirty=false;this.hits=[];
    this.ui.syncAccessibility();
    const ctx=this.ctx;ctx.setTransform(this.dpr,0,0,this.dpr,0,0);ctx.clearRect(0,0,this.width,this.height);
    if(!this.ui.screen) return;
    const pausedPreview=this.ui.screen==='paused' && !this.ui.pauseVisible;
    if(this.ui.battleScreen) {
      ctx.save();if(this.ui.screen!=='playing' && !pausedPreview) ctx.globalAlpha=.25;
      drawBattleInterface(this,this.ui.screen==='playing');ctx.restore();
    }
    if(this.ui.screen!=='playing') {this.hits=[];drawInterfaceScreen(this);}
  }
  dispose() {this.events.dispose();this.resetInput();this.hits=[];this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);}
}
export {InterfaceCanvas};
