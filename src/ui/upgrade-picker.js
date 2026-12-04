import { UPGRADES } from '../data/expeditions.js';
import { SKILL_VISUALS } from '../data/skill-visuals.js';
import { setSkillArt } from './skill-art.js';

// One shared disclosure keeps complete rules available without repeating them on every card.
function renderUpgradePicker(game,dom,events,ids,encounterName) {
  events.dispose();
  dom.upgradeChoices.innerHTML='';
  dom.upgradeSubtitle.textContent=`${encounterName}，选择一项强化后继续战斗。`;
  const equipped=document.getElementById('build-summary');equipped.innerHTML='';
  equipped.ariaLabel=`已装备：${game.builds.summary() || '无'}`;
  for(const id of game.builds.modules) {
    const art=document.createElement('span');setSkillArt(art,id);art.title=UPGRADES[id].name;
    equipped.appendChild(art);
  }
  equipped.classList.toggle('hidden',game.builds.modules.size===0);

  const detail=document.getElementById('upgrade-detail');
  const detailName=document.getElementById('upgrade-detail-name');
  const description=document.getElementById('upgrade-detail-description');
  const combo=document.getElementById('upgrade-detail-combo');
  detail.classList.add('hidden');detailName.textContent=description.textContent=combo.textContent='';
  const focusTargets=[],infoButtons=[];
  let expanded=null;
  const closeDetail=()=>{
    expanded=null;detail.classList.add('hidden');
    for(const info of infoButtons) info.ariaExpanded='false';
  };

  for(const [index,id] of ids.entries()) {
    const spec=UPGRADES[id],visual=SKILL_VISUALS[id],hint=game.builds.cardHint(id);
    const option=document.createElement('div');option.className='upgrade-option';
    option.style.setProperty('--skill-color',visual.color);
    const button=document.createElement('button');button.type='button';button.className='upgrade-card';
    button.ariaLabel=`选择${spec.name}。${spec.description}。${hint || ''}`;
    const badge=document.createElement('span');badge.className='upgrade-tag';badge.textContent=String(index+1);badge.ariaHidden='true';
    const art=document.createElement('span');art.className='upgrade-art';setSkillArt(art,id);
    const copy=document.createElement('span');copy.className='upgrade-copy';
    const name=document.createElement('strong');name.textContent=spec.name;
    const summary=document.createElement('span');summary.className='upgrade-stat';summary.textContent=visual.summary;
    copy.appendChild(name);copy.appendChild(summary);
    if(visual.cost) {
      const cost=document.createElement('span');cost.className='upgrade-cost';cost.textContent=`↓ ${visual.cost}`;copy.appendChild(cost);
    }
    for(const node of [badge,art,copy]) button.appendChild(node);
    events.listen(button,'click',()=>game.expedition.choose(id));

    const info=document.createElement('button');info.type='button';info.className='upgrade-info';info.textContent='i';
    info.ariaLabel=`查看${spec.name}详情`;info.ariaControls='upgrade-detail';info.ariaExpanded='false';
    events.listen(info,'click',()=>{
      const wasOpen=expanded===id;closeDetail();
      if(wasOpen) return;
      expanded=id;info.ariaExpanded='true';
      detailName.textContent=spec.name;description.textContent=spec.description;combo.textContent=hint || '';
      combo.classList.toggle('hidden',!hint);detail.ariaLabel=`${spec.name}详情`;detail.classList.remove('hidden');
    });
    option.appendChild(button);option.appendChild(info);dom.upgradeChoices.appendChild(option);
    focusTargets.push(button,info);infoButtons.push(info);
  }
  events.listen(dom.upgradeModal,'keydown',event=>{
    if(event.key==='Escape' && expanded) {
      const trigger=infoButtons.find(info=>info.ariaExpanded==='true');
      event.preventDefault();closeDetail();trigger?.focus?.();return;
    }
    if(event.key!=='Tab' || !focusTargets.length) return;
    const index=focusTargets.indexOf(document.activeElement);
    event.preventDefault();
    const next=index<0?(event.shiftKey?focusTargets.length-1:0):(index+(event.shiftKey?-1:1)+focusTargets.length)%focusTargets.length;
    focusTargets[next].focus?.();
  });
  // Focus the dialog without visually favoring the first skill. Tab enters the cards.
  dom.upgradeModal.tabIndex=-1;
  dom.upgradeModal.focus?.({preventScroll:true});
}

export { renderUpgradePicker };
