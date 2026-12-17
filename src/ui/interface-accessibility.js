import {controlIds} from './command-center.js';
// Canvas fallback content supplies real, named controls to keyboard and screen readers.
// It has no visible layout; the renderer owns every game panel and hit rectangle.
function mountInterfaceAccessibility() {
  if(document.getElementById('top-hud')) return;
  const canvas=document.getElementById('interface-canvas');
  const node=(tag,id,parent=canvas,text='')=>{
    const element=document.createElement(tag);element.id=id;element.textContent=text;
    if(tag==='button' || tag==='select') element.tabIndex=-1;
    parent.appendChild(element);return element;
  };
  const group=(id,label)=>{const g=node('section',id);g.className='hidden';g.ariaLabel=label;return g;};
  const spans=(parent,ids)=>ids.forEach(id=>node('span',id,parent));
  const buttons=(parent,items)=>items.forEach(([id,label])=>{const b=node('button',id,parent,label);b.type='button';});
  const quality=(parent,suffix)=>{
    const select=node('select',`quality-${suffix}`,parent);select.ariaLabel='画质';
    for(const [value,label] of [['auto','自动'],['low','低'],['medium','中'],['high','高']]) {
      const option=node('option','',select,label);option.value=value;
    }
    node('span',`quality-${suffix}-detail`,parent);
  };
  const progress=node('progress','scene-progress');
  progress.className='hidden';progress.max=100;progress.ariaLabel='场景资源加载进度';
  const top=group('top-hud','战斗状态');
  buttons(top,[['btn-formation','切换阵形'],['btn-mute','音效'],['btn-pause','暂停'],['btn-home','返回大厅']]);
  group('expedition-hud','任务进度');
  const radio=group('rescue-radio','救援通知');radio.role='status';radio.ariaLive='polite';
  group('support-roster','本局救援支援');
  const toast=group('weapon-toast','拾取通知');toast.role='status';toast.ariaLive='polite';
  const skill=group('skill-dock','战斗操作');buttons(skill,[['btn-dodge','横向闪避'],['btn-skill','轨道轰炸']]);
  const lobby=group('start-overlay','出发准备');node('h1','start-title',lobby,'桥梁突围');node('span','start-stage-badge',lobby);
  buttons(lobby,[['btn-start-selected','出发'],['btn-lobby-mute','音效'],['btn-campaign','战区回放'],['btn-base','基地与专家'],['btn-challenges','挑战与无尽']]);node('div','difficulty-pills',lobby);quality(lobby,'lobby');
  const center=group('center-panel','指挥部');
  buttons(center,controlIds.map(id=>['center-'+id,'指挥部']));
  const campaign=group('campaign-replay','战区回放');
  buttons(campaign,[['btn-campaign-back','返回'],...Array.from({length:10},(_,i)=>[`campaign-cell-${i}`,'关卡'])]);
  const pause=group('pause-modal','游戏暂停');pause.role='dialog';pause.ariaModal='true';node('h2','pause-title',pause,'游戏暂停');node('p','pause-level-info',pause);
  quality(pause,'pause');buttons(pause,[['btn-resume','继续战斗'],['btn-restart-paused','重新开始'],['btn-lobby-paused','返回大厅']]);
  const result=group('result-modal','战斗结算');result.role='dialog';result.ariaModal='true';const box=node('div','result-box',result);
  spans(box,['result-badge','result-title','result-subtitle','res-kills','res-max-squad','res-gold','res-time','res-rescues']);
  buttons(box,[['btn-next-level','下一关'],['btn-retry','再来一局'],['btn-result-lobby','返回大厅']]);
}
export { mountInterfaceAccessibility };
