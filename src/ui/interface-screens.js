import {CONFIG} from '../data/config.js';
import {Audio} from '../platform/audio.js';
import {panel,text,dim} from './canvas-paint.js';
import {gradeFor} from '../systems/run-performance.js';

const qualityModes=[['auto','自动'],['low','低画质'],['medium','中画质'],['high','高画质']];
function drawQuality(view,rects) {
  for(const [i,[mode,label]] of qualityModes.entries()) view.button(rects[i],`quality-${mode}`,mode==='auto'?`自动·${view.game.quality.profile.name}`:label,{selected:view.game.quality.mode===mode,run:()=>view.game.quality.setMode(mode)});
}
function drawInterfaceScreen(view) {
  const {ctx,layout:l,game:g,ui}=view,w=view.width,h=view.height;
  const cx=l.centerX;
  if(ui.screen==='choosing') return;
  if(ui.screen==='lobby') {
    dim(ctx,w,h,.55);const r=l.lobby,ch=CONFIG.CHAPTERS[g.selectedChapterId-1] || CONFIG.CHAPTERS[0];
    text(ctx,'桥梁突围',cx,r.titleY,l.short?28:38,'#f0f8fc','center',750);
    text(ctx,`第 ${ch.id} / ${CONFIG.TOTAL_CHAPTERS} 关 · ${ch.name.replace(/^第\s*\d+\s*关\s*·\s*/,'')}`,cx,r.titleY+40,13,'#b7d5e7','center');
    const best=g.saveData.bestRatings?.[`${ch.id}:${g.selectedDifficulty}`];
    if(best!==undefined) text(ctx,`最佳 ${gradeFor(best)}`,cx,r.titleY+61,10,'#ffe29b','center');
    view.button(r.start,'btnStartSelected','出发',{selected:true,color:'#9ae5d6'});
    text(ctx,w<600?'左右拖动移动':'拖动 / A D 移动 · Shift 闪避',cx,r.start.y+r.start.h+18,11,'#a5bdcc','center');
    Object.values(CONFIG.DIFFICULTIES).forEach((diff,i)=>view.button(r.difficulty[i],`difficulty-${diff.id}`,diff.name,{color:diff.color,selected:g.selectedDifficulty===diff.id,run:()=>view.difficulty(diff.id)}));
    drawQuality(view,r.quality);view.button(r.mute,'btnLobbyMute',Audio.muted?'静音':'音效');
    view.button(r.replay,'btnCampaign','战区回放');return;
  }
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
    text(ctx,g.currentChapter.name,cx,r.panel.y+44,11,'#a1becd','center');
    for(const [i,id,label] of [[0,'btnResume','继续战斗'],[1,'btnRestartPaused','重新开始'],[2,'btnLobbyPaused','返回大厅']]) view.button(r.buttons[i],id,label,{selected:i===0});
    drawQuality(view,r.quality);return;
  }
  if(ui.screen==='result') {
    const {victory,rating,kills,maxSquad,gold,time,rescues,nextLabel}=ui.resultView;
    dim(ctx,w,h,.72);const r=l.result,accent=victory?'#b3e6c1':'#f3b3a1';
    panel(ctx,r.panel,'#102632f5',accent+'88',10);text(ctx,`${victory?'突围成功':'重新集结'} · ${rating.grade}`,cx,r.panel.y+27,23,accent,'center',750);
    const best=g.saveData.bestRatings?.[`${g.currentChapter.id}:${g.selectedDifficulty}`];
    text(ctx,`${g.currentChapter.name}${best===undefined?'':` · 最佳 ${gradeFor(best)}`}`,cx,r.panel.y+50,11,'#9bbaca','center');
    const values=[['击杀',kills],['最大队伍',maxSquad],['金币',gold],['用时',time],['救援',rescues],['受击 / 击倒率',`${rating.hits} / ${rating.killRate}%`]];
    values.forEach(([label,value],i)=>{const box=r.metrics[i];text(ctx,label,box.x+8,box.y+10,r.wide?9:11,'#91adbc');text(ctx,value,box.x+8,box.y+29,r.wide?13:15,'#e0f0f5','left',650);});
    const loss=rating.mainLoss;
    const summary=loss?`主要减员 ${loss.source} · ${loss.units} 人`:'本局无减员';
    text(ctx,`${summary}   精准闪避 ${rating.perfectDodges} 次`,cx,r.panel.y+(r.wide?159:215),11,'#B9D6DE','center');
    const items=victory?[['btnNextLevel',nextLabel],['btnRetry','再来一局'],['btnResultLobby','返回大厅']]:[['btnRetry','再来一局'],['btnResultLobby','返回大厅']];
    items.forEach(([id,label],i)=>view.button(r.buttons[i],id,label,{selected:i===0,color:accent}));
  }
}
export {drawInterfaceScreen};
