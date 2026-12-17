import {drawCenter,progressLabel} from './command-center.js';
import {CONFIG} from '../data/config.js';
import {Audio} from '../platform/audio.js';
import {panel,text,dim} from './canvas-paint.js';
import {gradeFor} from '../systems/run-performance.js';

const qualityModes=[['auto','自动'],['low','低画质'],['medium','中画质'],['high','高画质']];
function drawQuality(view,rects) {
  for(const [i,[mode,label]] of qualityModes.entries()) view.button(rects[i],`quality-${mode}`,mode==='auto'?`自动·${view.game.quality.profile.name}`:label,{selected:view.game.quality.mode===mode,run:()=>view.game.quality.setMode(mode)});
}
function drawLoading({ctx,layout:l,width,height,game,ui}) {
  const w=Math.min(360,l.right-l.left),x=l.centerX-w/2,y=(l.top+height-l.bottom)/2+38;
  const percent=ui.loadingPercent;
  const sky=ctx.createLinearGradient(0,0,0,height);
  sky.addColorStop(0,'#081424');sky.addColorStop(.54,'#143546');sky.addColorStop(1,'#07131f');
  ctx.fillStyle=sky;ctx.fillRect(0,0,width,height);
  text(ctx,'桥梁突围',l.centerX,y-123,32,'#f0f8fc','center',750);
  text(ctx,game.currentChapter.name,l.centerX,y-87,14,'#b7d5e7','center');

  // The progress track forms the deck of a cable-stayed bridge.
  ctx.strokeStyle='#477689';ctx.lineWidth=1;ctx.beginPath();
  for(const tower of [x+w*.25,x+w*.75]) {
    for(let i=-4;i<=4;i++) {
      ctx.moveTo(tower,y-48);ctx.lineTo(tower+i*w*.055,y);
    }
  }
  ctx.stroke();
  for(const tower of [x+w*.25,x+w*.75]) {
    ctx.fillStyle='#79acba';ctx.fillRect(tower-2,y-51,4,51);
    ctx.fillStyle='#ffe29b';ctx.fillRect(tower-2,y-55,4,4);
  }
  ctx.fillStyle='#345969';ctx.fillRect(x,y,w,8);
  ctx.fillStyle='#85e6d1';ctx.fillRect(x,y,w*percent/100,8);
  const label=game.loading.target==='LOBBY'?'正在加载游戏资源':'正在加载关卡地图';
  text(ctx,percent===100?'加载完成':label,x,y+31,13,'#b7d5e7');
  text(ctx,`${percent}%`,x+w,y+31,16,'#9ae5d6','right',700);
}
function drawInterfaceScreen(view) {
  const {ctx,layout:l,game:g,ui}=view,w=view.width,h=view.height;
  const cx=l.centerX;
  if(ui.screen==='loading') return drawLoading(view);
  if(ui.screen==='choosing') return;
  if(ui.screen==='lobby') {
    dim(ctx,w,h,.55);const r=l.lobby,ch=CONFIG.CHAPTERS[g.selectedChapterId-1] || CONFIG.CHAPTERS[0];
    text(ctx,'桥梁突围',cx,r.titleY,l.short?28:38,'#f0f8fc','center',750);
    text(ctx,`第 ${ch.id} / ${CONFIG.TOTAL_CHAPTERS} 关 · ${ch.name.replace(/^第\s*\d+\s*关\s*·\s*/,'')}`,cx,r.titleY+40,13,'#b7d5e7','center');
    const best=g.saveData.bestRatings?.[`${ch.id}:${g.selectedDifficulty}`];
    if(best!==undefined) text(ctx,`最佳 ${gradeFor(best)}`,cx,r.titleY+61,10,'#ffe29b','center');
    const hold=view.holdProgress;
    view.button(r.start,'btnStartSelected',hold===1?'∞':'出发',{selected:true,color:'#9ae5d6'});
    // The same start target fills on hold. No additional hit region or menu.
    const x=r.start.x+r.start.w-26,y=r.start.y+r.start.h/2;
    ctx.save();
    ctx.lineWidth=2;ctx.strokeStyle='#507887';ctx.beginPath();ctx.arc(x,y,14,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle='#95f6d6';ctx.beginPath();ctx.arc(x,y,14,-Math.PI/2,(hold*2-.5)*Math.PI);ctx.stroke();
    text(ctx,'∞',x,y,18,hold===1?'#fff1ac':'#9ae5d6','center');
    for(let i=0;i<3;i++) {
      ctx.fillStyle=i<g.veterans?'#ffe29b':'#507887';
      ctx.fillRect(r.start.x+16+i*7,y-5,4,10);
    }
    ctx.restore();
    text(ctx,w<600?'左右拖动移动':'拖动 / A D 移动 · Shift 闪避',cx,r.start.y+r.start.h+18,11,'#a5bdcc','center');
    Object.values(CONFIG.DIFFICULTIES).forEach((diff,i)=>view.button(r.difficulty[i],`difficulty-${diff.id}`,diff.name,{color:diff.color,selected:g.selectedDifficulty===diff.id,run:()=>view.difficulty(diff.id)}));
    drawQuality(view,r.quality);view.button(r.mute,'btnLobbyMute',Audio.muted?'静音':'音效');
    view.button(r.replay,'btnCampaign','战区回放');
    view.button(r.base,'btnBase','基地');
    view.button(r.modes,'btnChallenges','挑战 / ∞',{color:'#ffe29b'});
    if(!l.short && r.start.y>r.titleY+107) text(ctx,progressLabel(g),cx,r.start.y-22,12,'#ffdf91','center');
    return;
  }
  if(ui.screen==='center') return drawCenter(view);
  if(ui.screen==='campaign') {
    const {panel:box,cells,back}=l.campaign,{title,entries,hasCleared}=ui.campaign;
    dim(ctx,w,h,.65);panel(ctx,box,'#102632f5','#739EAC88',10);
    text(ctx,title,cx,box.y+26,20,'#E6F6FA','center',700);
    entries.forEach((entry,i)=>{
      if(entry) view.button(cells[i],`campaign-cell-${i}`,entry.label,{
        disabled:!entry.available,node:ui.campaignControls[i],run:()=>ui.enterCampaignCell(i)
      });
    });
    view.button(back,'btnCampaignBack','返回');
    if(!hasCleared) text(ctx,'通过首关后可重玩',cx+30,back.y+back.h/2,11,'#A9C5D0','center');
    return;
  }
  if(ui.screen==='paused') {
    if(!ui.pauseVisible) return;
    dim(ctx,w,h,.67);const r=l.pause;panel(ctx,r.panel,'#0e2532f5','#79acba66',10);
    text(ctx,'游戏暂停',cx,r.panel.y+23,20,'#e8f5fa','center',700);
    const power=g.firepower;
    const next=power.tier===2?'终极形态':g.challenge?.id==='rush'?'击破首领后选卡':'再击杀 '+((power.tier?75:25)-power.progress)+' 个进化';
    text(ctx,power.weapon.name+' · '+next,cx,r.panel.y+44,11,'#a1becd','center');
    for(const [i,id,label] of [[0,'btnResume','继续战斗'],[1,'btnRestartPaused','重新开始'],[2,'btnLobbyPaused','返回大厅']]) view.button(r.buttons[i],id,label,{selected:i===0});
    drawQuality(view,r.quality);return;
  }
  if(ui.screen==='result') {
    const {victory,rating,kills,maxSquad,gold,time,rescues,nextLabel}=ui.resultView;
    dim(ctx,w,h,.72);const r=l.result,accent=victory?'#b3e6c1':'#f3b3a1';
    panel(ctx,r.panel,'#102632f5',accent+'88',10);text(ctx,`${victory?'突围成功':'重新集结'} · ${rating.grade}`,cx,r.panel.y+27,23,accent,'center',750);
    const best=g.saveData.bestRatings?.[`${g.currentChapter.id}:${g.selectedDifficulty}`];
    const report=ui.resultView;
    const subtitle=report.challenge?report.challenge+' · '+report.points+' 分':ui.resultView.distance || `${g.currentChapter.name}${best===undefined?'':` · 最佳 ${gradeFor(best)}`}`;
    text(ctx,subtitle+(victory || report.challenge || ui.resultView.distance?'':' · '+report.meters+' m'),cx,r.panel.y+50,11,'#9bbaca','center');
    const values=[['击杀',kills],['最大队伍',maxSquad],['金币',gold],['用时',time],g.challenge?.arena?['积分',report.points]:['救援',rescues],['受击 / 击倒率',`${rating.hits} / ${rating.killRate}%`]];
    values.forEach(([label,value],i)=>{const box=r.metrics[i];text(ctx,label,box.x+8,box.y+10,r.wide?9:11,'#91adbc');text(ctx,value,box.x+8,box.y+29,r.wide?13:15,'#e0f0f5','left',650);});
    const loss=rating.mainLoss;
    const summary=loss?`主要减员 ${loss.source} · ${loss.units} 人`:'本局无减员';
    const row=r.panel.y+(r.wide?120:187),gap=(r.buttons[0].y-row-10)/3;
    const feedback=[summary+'   精准闪避 '+rating.perfectDodges+' 次',
      report.path+' · '+report.streak+' 连杀'+(report.leader?' · '+report.leader:''),
      report.hint,progressLabel(g)];
    feedback.forEach((line,i)=>text(ctx,line,cx,row+i*gap,11,i===2?'#ffe39f':'#b9d6de','center'));
    const items=victory && !report.challenge?[['btnNextLevel',nextLabel],['btnRetry','再来一局'],['btnResultLobby','返回大厅']]:[['btnRetry','再来一局'],['btnResultLobby','返回大厅']];
    items.forEach(([id,label],i)=>view.button(r.buttons[i],id,label,{selected:i===0,color:accent}));
  }
}
export {drawInterfaceScreen};
