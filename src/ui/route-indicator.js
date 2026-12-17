import {ROUTE_COLORS,drawRouteSymbol} from '../rendering/route-symbols.js';
import {panel,skillImage} from './canvas-paint.js';

function meter(ctx,x,y,w,progress,color) {
  ctx.fillStyle='#375363';ctx.fillRect(x,y,w,3);
  ctx.fillStyle=color;ctx.fillRect(x,y,w*Math.min(1,Math.max(0,progress)),3);
}

function drawRouteIndicator(ctx,assets,area,mission) {
  const {routeVisual:kind}=mission;
  const r={...area,w:Math.min(area.w,144),h:38},mid=r.y+r.h/2;
  const {supply,elite,escort}=ROUTE_COLORS;
  panel(ctx,r,'#0D2634E8','#87B5BA69',6);
  if(kind==='fork') {
    const selectedSupply=mission.selected==='supply',half=r.w/2;
    const selectedX=r.x+(selectedSupply?3:half);
    if(mission.selected) panel(ctx,{x:selectedX,y:r.y+3,w:half-3,h:28},selectedSupply?'#24483F':'#524133',
      selectedSupply?'#8ADABC99':'#EEB27499',4);
    drawRouteSymbol(ctx,'left',r.x+13,mid-2,19,supply);
    drawRouteSymbol(ctx,'crate',r.x+half*.59,mid-2,24,supply);
    drawRouteSymbol(ctx,'elite',r.x+half*1.42,mid-2,24,elite);
    drawRouteSymbol(ctx,'right',r.x+r.w-13,mid-2,19,elite);
    meter(ctx,r.x+9,r.y+32,r.w-18,mission.eventProgress,!mission.selected?'#b8d5dc':selectedSupply?supply:elite);
    return;
  }
  if(kind==='reward') {
    drawRouteSymbol(ctx,'check',r.x+19,mid,26,supply);
    const step=Math.min(29,(r.w-37)/Math.max(1,mission.rewards.length));
    mission.rewards.forEach(([id],i)=>skillImage(ctx,assets,id,{x:r.x+35+i*step,y:mid-11,w:22,h:22}));
    return;
  }
  if(kind==='stolen') {
    drawRouteSymbol(ctx,'elite',r.x+21,mid,23,elite);
    drawRouteSymbol(ctx,'crate',r.x+52,mid,23,elite);
    skillImage(ctx,assets,'recovery',{x:r.x+73,y:mid-10,w:20,h:20});
    skillImage(ctx,assets,'rapid',{x:r.x+99,y:mid-10,w:20,h:20});
    return;
  }
  if(kind==='airdrop') {
    drawRouteSymbol(ctx,mission.landed?'crate':'drop',r.x+18,mid-2,22,supply);
    if(mission.arrow) drawRouteSymbol(ctx,mission.arrow>0?'left':'right',r.x+41,mid-2,15,mission.danger?elite:supply);
    mission.rewards.forEach(([id],i)=>skillImage(ctx,assets,id,{x:r.x+54+i*22,y:mid-12,w:20,h:20}));
    drawRouteSymbol(ctx,'elite',r.x+r.w-19,mid-2,19,elite);
    meter(ctx,r.x+9,r.y+31,r.w-18,mission.eventProgress,elite);
    return;
  }
  const color=kind==='escort' && !mission.escorting?escort:supply;
  drawRouteSymbol(ctx,kind==='escort'?'escort':'target',r.x+20,mid,25,color);
  meter(ctx,r.x+39,mid-1,r.w-74,mission.eventProgress,color);
  const clockX=r.x+r.w-18,remaining=mission.remaining;
  ctx.save();ctx.lineWidth=1.8;
  ctx.beginPath();ctx.arc(clockX,mid,9,0,Math.PI*2);ctx.strokeStyle='#45616E';ctx.stroke();
  ctx.beginPath();ctx.arc(clockX,mid,9,-Math.PI/2,Math.PI*(2*remaining-.5));
  ctx.strokeStyle=remaining<.3?elite:color;ctx.stroke();ctx.restore();
  drawRouteSymbol(ctx,'clock',clockX,mid,17,'#C4DAD9');
}

export {drawRouteIndicator};
