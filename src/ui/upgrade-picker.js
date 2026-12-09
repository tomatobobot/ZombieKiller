import { UPGRADES } from '../data/expeditions.js';
import { SKILL_VISUALS } from '../data/skill-visuals.js';
import { upgradeLayout,upgradeHit,wrapCanvasText } from './upgrade-layout.js';
import { readSafeInsets } from './interface-layout.js';
import {drawSkillPreview,synergyLinks} from './skill-preview.js';

const font=(size,weight=500)=>`${weight} ${size}px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif`;
function plate(ctx,r,cut=7) {
  ctx.beginPath();ctx.moveTo(r.x+cut,r.y);ctx.lineTo(r.x+r.w-cut,r.y);
  ctx.lineTo(r.x+r.w,r.y+cut);ctx.lineTo(r.x+r.w,r.y+r.h-cut);
  ctx.lineTo(r.x+r.w-cut,r.y+r.h);ctx.lineTo(r.x+cut,r.y+r.h);
  ctx.lineTo(r.x,r.y+r.h-cut);ctx.lineTo(r.x,r.y+cut);ctx.closePath();
}

class UpgradeCanvas {
  constructor(game,dom,events) {
    this.game=game;this.dom=dom;this.canvas=dom.upgradeModal;this.ctx=this.canvas.getContext('2d');this.events=events;
    this.active=false;this.ids=[];this.controls=[];this.detailIndex=-1;this.focused=-1;this.hovered=-1;this.pressed=null;
    this.resize();
  }
  resize() {
    this.width=this.canvas.clientWidth || globalThis.innerWidth;
    this.height=this.canvas.clientHeight || globalThis.innerHeight;
    this.bounds=null;
    this.dpr=Math.min(this.game.quality?.profile.uiPixelRatio || 2,globalThis.devicePixelRatio || 1);
    this.canvas.width=Math.round(this.width*this.dpr);this.canvas.height=Math.round(this.height*this.dpr);
    this.safe=readSafeInsets(this.canvas);
    this.pressed=null;this.hovered=-1;this.dirty=true;this.updateLayout();
  }
  updateLayout() {
    const spec=UPGRADES[this.ids[this.detailIndex]];
    this.layout=upgradeLayout(this.width,this.height,this.ids.length,0,this.safe);
    const width=this.layout.header.w-28;
    this.ctx.font=font(12);
    this.descriptionLines=wrapCanvasText(this.ctx,spec?.description,width);
    this.comboLines=wrapCanvasText(this.ctx,spec?this.game.builds.cardHint(this.ids[this.detailIndex]):'',width);
    if(spec) {
      const detailHeight=44+(this.descriptionLines.length+this.comboLines.length)*18;
      this.layout=upgradeLayout(this.width,this.height,this.ids.length,detailHeight,this.safe);
    }
  }
  show(ids,encounterName) {
    this.events.dispose();this.ids=ids.slice();this.active=true;this.age=0;this.offsetY=0;
    this.previewAge=0;this.previewFrame=-1;
    this.detailIndex=this.focused=this.hovered=-1;this.pressed=null;this.controls=[];
    this.dom.upgradeChoices.innerHTML='';
    this.dom.upgradeSubtitle.textContent=`${encounterName}，战斗已暂停，选择一项强化后继续。`;
    // Fallback canvas content exposes rules/actions to assistive technology, with no visible DOM panel.
    for(const [index,id] of this.ids.entries()) {
      const spec=UPGRADES[id],hint=this.game.builds.cardHint(id);
      for(const info of [false,true]) {
        const button=document.createElement('button');button.type='button';button.tabIndex=-1;
        button.textContent=info?`查看${spec.name}详情`:`选择${spec.name}。${spec.description}。${hint || ''}`;
        button.ariaLabel=button.textContent;button.id=`upgrade-action-${index}-${info?'info':'choose'}`;
        if(info) {button.ariaControls='upgrade-detail';button.ariaExpanded='false';}
        const target=index*2+(info?1:0);
        this.events.listen(button,'click',()=>this.activate(target));
        this.events.listen(button,'focus',()=>{this.focused=target;this.dirty=true;});
        this.dom.upgradeChoices.appendChild(button);this.controls.push(button);
      }
    }
    document.getElementById('upgrade-detail').textContent='';
    this.events.listen(this.canvas,'pointerdown',event=>{
      if(this.pressed || event.isPrimary===false || event.button>0) return;
      this.canvas.focus?.({preventScroll:true});
      event.preventDefault();
      this.bounds=null;
      const p=this.point(event),target=upgradeHit(this.layout,p.x,p.y-this.offsetY);
      this.pressed={target,pointerId:event.pointerId,x:p.x,y:p.y,cancelled:false};this.dirty=true;
      if(Number.isFinite(event.pointerId)) this.canvas.setPointerCapture?.(event.pointerId);
    });
    this.events.listen(this.canvas,'pointermove',event=>{
      if(this.pressed && this.pressed.pointerId!==event.pointerId) return;
      const touch=event.pointerType==='touch';
      const p=this.pressed || !touch?this.point(event):null;
      if(this.pressed && !this.pressed.cancelled && Math.hypot(p.x-this.pressed.x,p.y-this.pressed.y)>12) {
        this.pressed.cancelled=true;this.dirty=true;
      }
      const hovered=touch?-1:upgradeHit(this.layout,p.x,p.y-this.offsetY);
      if(hovered!==this.hovered) {
        this.hovered=hovered;this.canvas.style.cursor=hovered>=0?'pointer':'default';this.dirty=true;
      }
    });
    this.events.listen(this.canvas,'pointerup',event=>{
      const press=this.pressed;if(!press || press.pointerId!==event.pointerId) return;
      event.preventDefault();const p=this.point(event);this.pressed=null;this.dirty=true;
      const target=upgradeHit(this.layout,p.x,p.y-this.offsetY);
      if(!press.cancelled && Math.hypot(p.x-press.x,p.y-press.y)<=12 && target===press.target) this.activate(target);
    });
    this.events.listen(this.canvas,'pointercancel',event=>{
      if(this.pressed?.pointerId===event.pointerId) {this.pressed=null;this.dirty=true;}
    });
    this.events.listen(this.canvas,'lostpointercapture',()=>{this.pressed=null;this.dirty=true;});
    this.events.listen(this.canvas,'pointerleave',()=>{this.hovered=-1;this.canvas.style.cursor='default';this.dirty=true;});
    this.resize();this.canvas.focus?.({preventScroll:true});this.render(0);
  }
  point(event) {
    const rect=this.bounds ??= this.canvas.getBoundingClientRect();
    return {x:(event.clientX-rect.left)*this.width/Math.max(1,rect.width),y:(event.clientY-rect.top)*this.height/Math.max(1,rect.height)};
  }
  activate(target) {
    if(!this.active || this.game.fsm.currentStateId!=='CHOOSING' || target<0 || target>=this.ids.length*2) return false;
    const index=Math.floor(target/2);
    if(target%2===0) return this.game.expedition.choose(this.ids[index]);
    this.detailIndex=this.detailIndex===index?-1:index;
    for(let i=0;i<this.ids.length;i++) this.controls[i*2+1].ariaExpanded=String(this.detailIndex===i);
    const id=this.ids[this.detailIndex];
    document.getElementById('upgrade-detail').textContent=id?`${UPGRADES[id].name}。${UPGRADES[id].description}。${this.game.builds.cardHint(id) || ''}`:'';
    this.focused=target;this.hovered=-1;this.updateLayout();this.dirty=true;return true;
  }
  handleKey(event) {
    if(!this.active) return;
    const code=event.code || event.key;
    if(/^Digit[123]$/.test(code)) {event.preventDefault();if(!event.repeat) this.activate((Number(code.slice(-1))-1)*2);return;}
    if(!['Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','Enter','Space','Escape','KeyI'].includes(code)) return;
    event.preventDefault();if(event.repeat && ['Enter','Space','KeyI'].includes(code)) return;
    const count=this.ids.length*2;
    if(code==='Escape') {
      if(this.detailIndex>=0) this.activate(this.detailIndex*2+1);
      return;
    }
    if(code==='KeyI' && this.focused>=0) {this.activate(Math.floor(this.focused/2)*2+1);return;}
    if(code==='Enter' || code==='Space') {if(this.focused>=0) this.activate(this.focused);return;}
    if(!count) return;
    if(code==='Tab') this.focused=this.focused<0?(event.shiftKey?count-1:0):(this.focused+(event.shiftKey?-1:1)+count)%count;
    else if(code==='Home') this.focused=0;
    else if(code==='End') this.focused=count-2;
    else if(this.focused<0) this.focused=0;
    else this.focused=((Math.floor(this.focused/2)+(code==='ArrowLeft' || code==='ArrowUp'?-1:1)+this.ids.length)%this.ids.length)*2;
    this.controls[this.focused]?.focus?.({preventScroll:true});this.dirty=true;
  }
  hide() {
    this.events.dispose();this.active=false;this.pressed=null;this.ids=[];this.controls=[];
    this.detailIndex=this.focused=this.hovered=-1;this.canvas.style.cursor='default';
    this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);
    this.dom.upgradeChoices.innerHTML='';document.getElementById('upgrade-detail').textContent='';
  }
  drawArt(id,rect) {
    const image=this.game.assets.textures.skill_icons_v1?.image,spec=SKILL_VISUALS[id];
    if(!image?.width || !image?.height || !spec) return;
    this.ctx.drawImage(image,spec.cell%6*image.width/6,Math.floor(spec.cell/6)*image.height/4,image.width/6,image.height/4,rect.x,rect.y,rect.w,rect.h);
  }
  render(dt) {
    if(!this.active) return;
    if(this.assetRevision!==this.game.assets.revision) {this.assetRevision=this.game.assets.revision;this.dirty=true;}
    const image=this.game.assets.textures.skill_icons_v1?.image;
    if(image!==this.image) {this.image=image;this.dirty=true;}
    const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.previewAge=reduced?1.2:Math.min(1.2,this.previewAge+Math.max(0,dt));
    const previewFrame=Math.floor(this.previewAge*12);
    if(previewFrame!==this.previewFrame) {this.previewFrame=previewFrame;this.dirty=true;}
    if(this.age<.18) this.dirty=true;
    this.age=Math.min(.18,this.age+Math.max(0,dt));
    if(!this.dirty) return;this.dirty=false;
    const ctx=this.ctx,w=this.width,h=this.height;
    ctx.setTransform(this.dpr,0,0,this.dpr,0,0);ctx.clearRect(0,0,w,h);
    const fade=reduced?1:1-Math.pow(1-this.age/.18,3);this.offsetY=(1-fade)*10;
    ctx.save();ctx.globalAlpha=fade;
    const shade=ctx.createLinearGradient(0,h*.2,0,h);shade.addColorStop(0,'#06111b22');shade.addColorStop(1,'#06111beb');
    ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);ctx.translate(0,this.offsetY);
    const header=this.layout.header;
    ctx.font=font(w<600?18:20,700);ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#e9f7ff';
    ctx.fillText('选择强化',header.x+4,header.y+12);
    ctx.strokeStyle='#789aa166';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(header.x+94,header.y+12);ctx.lineTo(header.x+header.w-20,header.y+12);ctx.stroke();
    ctx.fillStyle='#b3c8d0';ctx.font=font(12);ctx.textAlign='right';ctx.fillText('Ⅱ',header.x+header.w-2,header.y+12);
    let equippedX=header.x+108;
    for(const id of this.game.builds.modules) {
      if(equippedX+20>header.x+header.w-24) break;
      this.drawArt(id,{x:equippedX,y:header.y+2,w:20,h:20});equippedX+=24;
    }
    for(let i=0;i<this.ids.length;i++) this.drawCard(i);
    if(this.detailIndex>=0) this.drawDetail();
    ctx.restore();
  }
  drawCard(index) {
    const ctx=this.ctx,r=this.layout.cards[index],id=this.ids[index],spec=UPGRADES[id],visual=SKILL_VISUALS[id];
    const lit=Math.floor(this.focused/2)===index || Math.floor(this.hovered/2)===index;
    const pressed=this.pressed && !this.pressed.cancelled && Math.floor(this.pressed.target/2)===index;
    ctx.save();if(pressed) {ctx.translate(r.x+r.w/2,r.y+r.h/2);ctx.scale(.98,.98);ctx.translate(-r.x-r.w/2,-r.y-r.h/2);}
    const fill=ctx.createLinearGradient(r.x,r.y,r.x+r.w,r.y+r.h);fill.addColorStop(0,lit?'#254958':'#1a3342');fill.addColorStop(1,'#091923');
    plate(ctx,r);ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=lit?visual.color:'#526c78';ctx.lineWidth=lit?2:1;ctx.stroke();
    // Beveled shoulders and a colored rail frame the painted skill image like game equipment.
    ctx.strokeStyle='#e4f4ff44';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(r.x+9,r.y+3);ctx.lineTo(r.x+r.w-9,r.y+3);ctx.stroke();
    ctx.fillStyle=visual.color;ctx.fillRect(r.x+1,r.y+20,2,Math.min(26,r.h-40));
    ctx.save();plate(ctx,r.art,4);ctx.clip();this.drawArt(id,{x:r.art.x+r.art.w*.27,y:r.art.y+r.art.h*.02,w:r.art.w*.46,h:r.art.h*.46});ctx.restore();
    drawSkillPreview(ctx,this.game,id,r.art,this.previewAge>=1.2?1.2:this.previewFrame/12);
    ctx.textAlign='center';ctx.textBaseline='middle';const cx=r.x+r.w/2,top=r.art.y+r.art.h;
    ctx.font=font(r.w<140?13:16,700);ctx.fillStyle='#eef8fc';ctx.fillText(spec.name,cx,top+21);
    ctx.font=font(r.w<140?11:12);ctx.fillStyle=visual.color;ctx.fillText(visual.summary,cx,top+43);
    if(visual.cost) {
      ctx.font=font(10);ctx.fillStyle='#f0b59c';const lines=wrapCanvasText(ctx,`↓ ${visual.cost}`,r.w-14);
      lines.forEach((line,i)=>ctx.fillText(line,cx,top+61+i*13));
    }
    const links=synergyLinks(this.game,id);
    if(links.length) {
      const y=r.y+r.h-24;this.drawArt(links[0],{x:cx-29,y,w:20,h:20});
      ctx.fillStyle='#9ee1cc';ctx.font=font(13);ctx.fillText('→',cx,y+10);this.drawArt(id,{x:cx+10,y,w:20,h:20});
    }
    const info=r.info,ix=info.x+info.w/2,iy=info.y+info.h/2;
    ctx.beginPath();ctx.arc(ix,iy,10,0,Math.PI*2);ctx.fillStyle='#07131edb';ctx.fill();ctx.strokeStyle=this.detailIndex===index?visual.color:'#9ab2be';ctx.stroke();
    ctx.font=font(13,600);ctx.fillStyle='#d3e5ed';ctx.fillText('i',ix,iy+1);
    if(this.width>=600) {ctx.textAlign='left';ctx.font=font(10,700);ctx.fillText(String(index+1),r.x+10,r.y+17);}
    if(this.focused===index*2+1) {ctx.beginPath();ctx.arc(ix,iy,15,0,Math.PI*2);ctx.strokeStyle=visual.color;ctx.stroke();}
    ctx.restore();
  }
  drawDetail() {
    const ctx=this.ctx,r=this.layout.detail,id=this.ids[this.detailIndex];
    plate(ctx,r,6);ctx.fillStyle='#071723ee';ctx.fill();ctx.lineWidth=1;ctx.strokeStyle=SKILL_VISUALS[id].color;ctx.stroke();
    ctx.textAlign='left';ctx.textBaseline='top';ctx.font=font(12,700);ctx.fillStyle='#edf6fb';ctx.fillText(UPGRADES[id].name,r.x+14,r.y+12);
    ctx.font=font(12);let y=r.y+34;ctx.fillStyle='#c2d4df';
    for(const line of this.descriptionLines) {ctx.fillText(line,r.x+14,y);y+=18;}
    ctx.fillStyle='#89cfc6';for(const line of this.comboLines) {ctx.fillText(line,r.x+14,y);y+=18;}
  }
}
export { UpgradeCanvas };
