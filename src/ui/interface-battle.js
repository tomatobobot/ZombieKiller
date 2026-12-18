import {CONFIG} from '../data/config.js';
import {Audio} from '../platform/audio.js';
import {panel,text,skillImage,frontierImage,portrait} from './canvas-paint.js';
import {wrapCanvasText} from './upgrade-layout.js';
import {FORMATION_COOLDOWN} from '../data/formations.js';
import {drawRouteIndicator} from './route-indicator.js';

function drawBattleInterface(view,interactive) {
  const {ctx,layout:l,game:g,ui}=view,p=g.player;if(!p) return;
  const diff=g.activeDiff || g._getDiff(),weapon=g.firepower.weapon;
  const stage=g.challenge?g.challenge.title+' · '+diff.name:g.endless?`∞ ${g.endless.distance(g)} m · ${diff.name}`:`第 ${g.currentChapter.id}/${CONFIG.TOTAL_CHAPTERS} · ${diff.name}`;
  const chips=[[stage,148,'#e1edf4'],[`× ${p.count}`,52,'#a8d9ff'],[`● ${g.runGold}`,60,'#f2d595'],[`救 ${g.rescuedRoles.length}/${g.survivors.length}`,64,'#9ae3c9'],[weapon.name,120,weapon.color]];
  if(p.shield>0) chips.push([`◇ ${p.shield}`,44,'#9bd6ff']);if(p.droneCount>0) chips.push([`机 ${p.droneCount}`,44,'#8de8e3']);
  if(l.narrow) {
    panel(ctx,l.stats,'#0c1d2bdb','#7c9fa844');
    text(ctx,stage,l.left+10,l.top+14,12,'#e4edf7','left',650);
    text(ctx,`× ${p.count}    ● ${g.runGold}    救 ${g.rescuedRoles.length}/${g.survivors.length}`,l.left+10,l.top+32,12,'#b7d6e8');
    text(ctx,`${weapon.name}${p.shield>0?` · ◇${p.shield}`:''}${p.droneCount>0?` · 机${p.droneCount}`:''}`,l.left+10,l.top+51,11,weapon.color);
  } else {
    let x=l.left;for(const [label,w,color] of chips) {panel(ctx,{x,y:l.top,w,h:36},'#0b2030d9','#6a94ad44',5);text(ctx,label,x+w/2,l.top+18,12,color,'center',600);x+=w+6;}
  }
  if(g.challenge?.id!=='rush') {
    const power=g.firepower;
    const bar=l.narrow?{x:l.stats.x+8,y:l.stats.y+62,w:l.stats.w-16}:{x:l.left+354,y:l.top+33,w:108};
    ctx.fillStyle='#355262';ctx.fillRect(bar.x,bar.y,bar.w,2);
    ctx.fillStyle=power.tier===2?'#ffcb62':'#78e6cc';
    const progress=power.tier===2?1:power.tier===1?(power.progress-25)/50:power.progress/25;
    ctx.fillRect(bar.x,bar.y,bar.w*progress,2);
  }
  const actions=[['btnFormation',p.formationMode==='circle'?'圆阵':'三角','切换阵形'],['btnMute',Audio.muted?'静音':'音效','音效开关'],['btnPause','Ⅱ','暂停'],['btnHome','⌂','返回大厅']];
  actions.forEach(([id,label,aria],i)=>{view.button(l.actions[i],id,label,{register:interactive,disabled:i===0 && p.formationCooldown>0});if(interactive) view.hits.at(-1).label=aria;});
  const formation=l.actions[0];
  text(ctx,p.formationMode==='circle'?'范围':'穿甲',formation.x+22,formation.y+35,9,'#93d4e7','center');
  if(p.formationCooldown>0) {const r=l.actions[0];ctx.fillStyle='#8dd6e8';ctx.fillRect(r.x+5,r.y+r.h-4,(r.w-10)*(1-p.formationCooldown/FORMATION_COOLDOWN),2);}
  const mission=ui.expeditionView;
  if(mission && ui.expeditionVisible) {
    if(mission.routeVisual) drawRouteIndicator(ctx,g.assets,l.objective,mission);
    else drawMissionCard(ctx,g.assets,l,mission);
  }
  const playing=ui.screen==='playing';
  const radio=ui.radioNotice;
  const toast=ui.toastNotice;
  const noticeReplacesRoster=l.narrow && (radio || toast);
  if(!noticeReplacesRoster && ui.rosterVisible) for(const [i,npc] of g.survivors.entries()) {
    const r={x:l.left+i*34,y:view.height-l.bottom-32,w:29,h:29},rescued=g.rescuedRoles.includes(npc.role);
    ctx.save();ctx.globalAlpha*=rescued?1:.45;panel(ctx,r,'#102a37c9',rescued?'#8fe1c0':'#6d879455',4);portrait(ctx,g.assets,npc.role,{x:r.x+2,y:r.y+2,w:25,h:25});
    if(rescued) text(ctx,'✓',r.x+24,r.y+24,12,'#a9f0c4','center',700);ctx.restore();
  }
  if(playing) {
    if(radio || toast) {
      const h=l.narrow?40:48,w=Math.min(l.narrow?210:240,l.dock[0].x-l.left-12);
      const r={x:l.left,y:view.height-l.bottom-(l.narrow?h:92),w,h};
      const art={x:r.x+5,y:r.y+5,w:h-10,h:h-10};
      const labelX=art.x+art.w+7,labelY=r.y+h/2;
      panel(ctx,r,'#102e3be8','#77bdba66');
      if(radio) {
        portrait(ctx,g.assets,radio.role,art);
        text(ctx,`${radio.name} ${radio.rescued?'✓':'＋'}`,labelX,labelY,12,'#c6f0df','left',600);
      } else {
        skillImage(ctx,g.assets,toast.art,art);
        ctx.font='11px sans-serif';const lines=wrapCanvasText(ctx,toast.title,r.x+w-labelX-6);
        lines.forEach((line,i)=>text(ctx,line,labelX,labelY+(i-(lines.length-1)/2)*13,11,'#dcf3ed'));
      }
    }
    const hazard=g.expedition.hazardHint;
    let hint=hazard || g.expedition.lastStand.hint;
    if(!hazard && mission?.routeVisual==='fork') {
      hint=!mission.selected?'向左补给 · 居中跳过 · 向右精英':
        mission.selected==='supply'?'补给  +6人  +2盾  +20充能':'清除精英与护卫 · 额外选卡';
    }
    if(hint) {
      const x=l.centerX,y=l.dock[0].y-20;
      const danger=hazard && (g.expedition.lastStand.danger || /^(高铁|熔岩)/.test(hazard));
      panel(ctx,{x:x-101,y:y-12,w:202,h:24},danger?'#611b1bf5':'#0c2437ed',danger?'#ff997a':'#8fb3bc');
      text(ctx,hint,x,y,12,'#fff0bb','center',600);
    }
    const dodgeDisabled=ui.dodgeDisabled,pct=Math.min(100,Math.max(0,Math.floor(g.skillEnergy)));
    view.button(l.dock[0],'btnDodge',g.subFsm.currentStateId==='FLYING'?'滑翔中':g.dodge.cooldown>0?`${g.dodge.cooldown.toFixed(1)}秒`:'闪避',{color:'#94deed',disabled:dodgeDisabled});
    if(g.dodge.counterTimer>0) {const r=l.dock[0];ctx.strokeStyle='#ffe29b';ctx.lineWidth=2;ctx.strokeRect(r.x+2,r.y+2,r.w-4,r.h-4);text(ctx,'反击 '+g.dodge.counterTimer.toFixed(1)+'s',r.x+r.w/2,r.y+39,10,'#ffe29b','center',700);}
    const bomb=l.dock[1];view.button(bomb,'btnSkill',pct>=100?'轰炸':`${pct}%`,{icon:'battery',color:'#f5d491',disabled:pct<100});
    ctx.fillStyle=pct>=100?'#f5d491':'#7aa4bb';ctx.fillRect(bomb.x+8,bomb.y+bomb.h-5,(bomb.w-16)*pct/100,2);
  }
}

function drawMissionCard(ctx,assets,layout,mission) {
  const compact=mission.upcoming && (layout.narrow || mission.title.startsWith('守桥'));
  const r={...layout.objective,h:compact?34:mission.routeEvent?64:50};panel(ctx,r,'#0d2330df','#75b6bf55');
  const picture=compact?{x:r.x+7,y:r.y+4,w:24,h:24}:{x:r.x+7,y:r.y+8,w:32,h:32};
  if(Number.isInteger(mission.artCell)) frontierImage(ctx,assets,mission.artCell,picture);
  else skillImage(ctx,assets,mission.kind==='hunt'?'elite':mission.kind,picture);
  text(ctx,mission.title,r.x+(compact?36:46),r.y+(compact?15:17),12,'#d9efe9','left',650);
  const status=compact?mission.detail:mission.routeEvent?(mission.time===null?'✓':`${mission.time}s`):`${mission.completed}/3`;
  text(ctx,status,r.x+r.w-8,r.y+(compact?15:17),10,'#a9c4d1','right');
  if(!compact) text(ctx,mission.detail,r.x+46,r.y+35,11,'#a9c4d1');
  if(mission.routeEvent) {
    const step=(r.w-48)/Math.max(1,mission.rewards.length);
    mission.rewards.forEach(([id,value],i)=>{const x=r.x+42+i*step;skillImage(ctx,assets,id,{x,y:r.y+41,w:17,h:17});text(ctx,value,x+19,r.y+50,10,'#b2d9ce');});
  }
  ctx.fillStyle='#2d4b5b';ctx.fillRect(r.x+7,r.y+r.h-5,r.w-14,2);
  ctx.fillStyle='#7cd6bd';ctx.fillRect(r.x+7,r.y+r.h-5,(r.w-14)*Math.min(1,Math.max(0,mission.routeEvent?mission.eventProgress:mission.progress/100)),2);
}
export {drawBattleInterface};
