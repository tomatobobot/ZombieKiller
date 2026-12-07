import {CONFIG} from '../data/config.js';
import {Audio} from '../platform/audio.js';
import {panel,text,skillImage,frontierImage,portrait} from './canvas-paint.js';
import {wrapCanvasText} from './upgrade-layout.js';
import {FORMATION_COOLDOWN} from '../data/formations.js';

function drawBattleInterface(view,interactive) {
  const {ctx,layout:l,game:g,ui}=view,p=g.player;if(!p) return;
  const diff=g.activeDiff || g._getDiff(),weapon=CONFIG.WEAPONS[p.weaponId] || CONFIG.WEAPONS.PuTongiNanAK;
  const stage=`第 ${g.currentChapter.id}/${CONFIG.TOTAL_CHAPTERS} · ${diff.name}`;
  const chips=[[stage,148,'#e1edf4'],[`× ${p.count}`,52,'#a8d9ff'],[`● ${g.runGold}`,60,'#f2d595'],[`救 ${g.rescuedRoles.length}/${g.survivors.length}`,64,'#9ae3c9'],[weapon.name,120,weapon.color]];
  if(p.shield>0) chips.push([`◇ ${p.shield}`,44,'#9bd6ff']);if(p.droneCount>0) chips.push([`机 ${p.droneCount}`,44,'#8de8e3']);
  if(l.narrow) {
    const w=l.right-l.left-104;panel(ctx,{x:l.left,y:l.top,w,h:100},'#0c1d2bdb','#7c9fa844');
    text(ctx,stage,l.left+10,l.top+17,12,'#e4edf7','left',650);
    text(ctx,`× ${p.count}    ● ${g.runGold}    救 ${g.rescuedRoles.length}/${g.survivors.length}`,l.left+10,l.top+46,12,'#b7d6e8');
    text(ctx,`${weapon.name}${p.shield>0?` · ◇${p.shield}`:''}${p.droneCount>0?` · 机${p.droneCount}`:''}`,l.left+10,l.top+77,11,weapon.color);
  } else {
    let x=l.left;for(const [label,w,color] of chips) {panel(ctx,{x,y:l.top,w,h:36},'#0b2030d9','#6a94ad44',5);text(ctx,label,x+w/2,l.top+18,12,color,'center',600);x+=w+6;}
  }
  const actions=[['btnFormation',p.formationMode==='circle'?'圆阵':'三角','切换阵形'],['btnMute',Audio.muted?'静音':'音效','音效开关'],['btnPause','Ⅱ','暂停'],['btnHome','⌂','返回大厅']];
  actions.forEach(([id,label,aria],i)=>{view.button(l.actions[i],id,label,{register:interactive,disabled:i===0 && p.formationCooldown>0});if(interactive) view.hits.at(-1).label=aria;});
  if(p.formationCooldown>0) {const r=l.actions[0];ctx.fillStyle='#8dd6e8';ctx.fillRect(r.x+5,r.y+r.h-4,(r.w-10)*(1-p.formationCooldown/FORMATION_COOLDOWN),2);}
  const mission=ui.expeditionView;
  if(mission && !g.bossEngaged && !ui.dom.expeditionHud.classList.contains('hidden')) {
    const r={...l.objective,h:mission.kind==='branch'?100:mission.routeEvent?66:56};panel(ctx,r,'#0d2330df','#75b6bf55');
    const picture={x:r.x+7,y:r.y+8,w:32,h:32};
    if(Number.isInteger(mission.artCell)) frontierImage(ctx,g.assets,mission.artCell,picture);
    else skillImage(ctx,g.assets,mission.kind==='hunt' || mission.kind==='branch'?'elite':mission.kind,picture);
    text(ctx,mission.title,r.x+46,r.y+17,12,'#d9efe9','left',650);text(ctx,mission.routeEvent?(mission.time===null?'✓':`${mission.time}s`):`${mission.completed}/3`,r.x+r.w-8,r.y+17,10,'#91aebc','right');
    text(ctx,mission.detail,r.x+46,r.y+36,11,'#a9c4d1');
    if(mission.routeEvent) {
      mission.rewards.forEach(([id,value],i)=>{const x=r.x+46+i*68;skillImage(ctx,g.assets,id,{x,y:r.y+43,w:18,h:18});text(ctx,value,x+22,r.y+52,10,'#b2d9ce');});
    }
    if(mission.kind==='branch') for(const [i,id,label] of [[0,'recovery','← 补给'],[1,'elite','精英 →']]) {
      const x=r.x+8+i*(r.w-16)/2,selected=mission.selected===(i?'elite':'supply');
      if(selected) panel(ctx,{x,y:r.y+52,w:(r.w-20)/2,h:34},'#2b4849','#a7d6c455',4);
      skillImage(ctx,g.assets,id,{x:x+3,y:r.y+55,w:26,h:26});text(ctx,label,x+34,r.y+68,10,selected?'#d5f5db':'#9bb5c2');
    }
    ctx.fillStyle='#2d4b5b';ctx.fillRect(r.x+7,r.y+r.h-5,r.w-14,2);ctx.fillStyle='#7cd6bd';ctx.fillRect(r.x+7,r.y+r.h-5,(r.w-14)*Math.min(1,Math.max(0,mission.routeEvent?mission.eventProgress:mission.progress/100)),2);
  }
  if(!ui.dom.supportRoster.classList.contains('hidden')) for(const [i,npc] of g.survivors.entries()) {
    const r={x:l.left+i*34,y:view.height-l.bottom-32,w:29,h:29},rescued=g.rescuedRoles.includes(npc.role);
    ctx.save();ctx.globalAlpha*=rescued?1:.45;panel(ctx,r,'#102a37c9',rescued?'#8fe1c0':'#6d879455',4);portrait(ctx,g.assets,npc.role,{x:r.x+2,y:r.y+2,w:25,h:25});
    if(rescued) text(ctx,'✓',r.x+24,r.y+24,12,'#a9f0c4','center',700);ctx.restore();
  }
  if(ui.screen==='playing') {
    const radio=ui.radioView,toast=ui.toastView,r={x:l.left,y:view.height-l.bottom-92,w:Math.min(240,l.right-l.left-126),h:48};
    if(radio && !ui.dom.radio.classList.contains('hidden')) {
      panel(ctx,r,'#102e3be8','#77bdba66');portrait(ctx,g.assets,radio.role,{x:r.x+5,y:r.y+4,w:38,h:38});
      text(ctx,`${radio.name} ${radio.rescued?'✓':'＋'}`,r.x+49,r.y+24,12,'#c6f0df','left',600);
    } else if(toast && !ui.dom.weaponToast.classList.contains('hidden')) {
      panel(ctx,r,'#102e3be8','#77bdba66');skillImage(ctx,g.assets,toast.art,{x:r.x+6,y:r.y+7,w:34,h:34});
      ctx.font='11px sans-serif';const lines=wrapCanvasText(ctx,toast.title,r.w-52);
      lines.forEach((line,i)=>text(ctx,line,r.x+46,r.y+24+(i-(lines.length-1)/2)*14,11,'#dcf3ed'));
    }
    const dodgeDisabled=ui.dom.btnDodge.disabled,pct=Math.min(100,Math.max(0,Math.floor(g.skillEnergy)));
    view.button(l.dock[0],'btnDodge',g.subFsm.currentStateId==='FLYING'?'滑翔中':g.dodge.cooldown>0?`${g.dodge.cooldown.toFixed(1)}秒`:'闪避',{color:'#94deed',disabled:dodgeDisabled});
    if(g.dodge.counterTimer>0) {const r=l.dock[0];ctx.strokeStyle='#ffe29b';ctx.lineWidth=2;ctx.strokeRect(r.x+2,r.y+2,r.w-4,r.h-4);text(ctx,'↗',r.x+r.w-12,r.y+11,14,'#ffe29b','center',700);}
    const bomb=l.dock[1];view.button(bomb,'btnSkill',pct>=100?'轰炸':`${pct}%`,{icon:'battery',color:'#f5d491',disabled:pct<100});
    ctx.fillStyle=pct>=100?'#f5d491':'#7aa4bb';ctx.fillRect(bomb.x+8,bomb.y+bomb.h-5,(bomb.w-16)*pct/100,2);
  }
}
export {drawBattleInterface};
