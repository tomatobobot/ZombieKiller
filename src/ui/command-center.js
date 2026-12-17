import {balance,challenges,costs,crewBonus,facilities,level,upgradeBase} from '../data/base.js';
import {roles} from '../data/survivors.js';
import {dim,panel,text} from './canvas-paint.js';
import {Audio} from '../platform/audio.js';

const tabs=['基地','专家','挑战'];
const ids=['base','crew','modes'];
const controlIds=['base','crew','modes','back','prev','next','action',...Array.from({length:6},(_,i)=>'slot'+i)];
const veterans=[250,1500,6000];
function progressLabel(g) {
  const left=veterans[g.veterans]-g.saveData.totalGold;
  return left>0?'再获 '+left+' 金币，开局 +1 人':'永久增援已满 · +3 人';
}
function openCenter(ui,tab=0) {
  ui.center={tab,page:0,index:0};
  ui.showScreen('center');
}
function centerAction(ui,id) {
  const state=ui.center,g=ui.game,save=g.saveData;
  if(ui.screen!=='center') return;
  if(ids.includes(id)) return openCenter(ui,ids.indexOf(id));
  if(id==='back') return ui.showScreen('lobby');
  if(id==='prev' || id==='next') {
    const next=state.page+(id==='prev'?-1:1);
    if(next<0 || next*6>=entries(g,state.tab).length) return;
    state.page=next;state.index=0;
  } else if(id.startsWith('slot')) {
    const i=Number(id.slice(4));
    if(entries(g,state.tab)[state.page*6+i]) state.index=i;
  }
  else if(id==='action') {
    const item=entries(g,state.tab)[state.page*6+state.index];
    if(!item || item.disabled) return;
    if(state.tab===0) {
      if(upgradeBase(g,item.id)) Audio.playWeaponUp();
    } else if(state.tab===1) {
      const crew=save.crew ||= [];
      if(crew.includes(item.id)) crew.splice(crew.indexOf(item.id),1);
      else if(crew.length<2) crew.push(item.id);
      g.saveProgress();
    } else {
      Audio.unlock();
      if(item.id==='endless') g.startEndless();else g.startChallenge(item.id);
      return;
    }
  }
  ui.interface.dirty=true;
}
function entries(g,tab) {
  const save=g.saveData;
  if(tab===0) return Object.entries(facilities).map(([id,[name,detail]])=>{
    const n=level(save,id),cost=costs[n];
    return {id,label:name+'  '+n+'/3',detail:(id==='arsenal'?'开局武器依次为':'每级 ')+detail,
      action:!cost?'已满级':(balance(save)<cost?'还差 '+(cost-balance(save)):'升级 · '+cost)+' 金币',
      disabled:!cost || balance(save)<cost};
  });
  if(tab===1) return Object.keys(roles).sort((a,b)=>(save.rescues?.[b]||0)-(save.rescues?.[a]||0)).map(id=>{
    const role=roles[id],n=save.rescues?.[id] || 0,active=save.crew?.includes(id);
    const bonus=crewBonus(id,n);
    return {id,label:(active?'✓ ':'')+role.name+(n?'  '+bonus.rank+'级':''),
      detail:n?'救援 '+n+' 次 · '+bonus.label+(n<10?' · '+(n<3?3:10)+' 次升级':' · 满级'):'第 '+role.unlock+' 关起救援后解锁',
      action:!n?'尚未救援':active?'取消随队':save.crew?.length===2?'随队已满':'安排随队',
      disabled:!n || !active && save.crew?.length===2,active};
  });
  return Object.entries({...challenges,endless:['无尽模式','跨关保留兵力、武器、护盾与充能']}).map(([id,[name,detail]])=>{
    const best=id==='endless'?save.endlessBest?.[g.selectedDifficulty]:save.records?.[id+':'+g.selectedDifficulty];
    return {id,label:name,detail,action:'出发 · '+name,best:best?best+(id==='endless'?' 米':' 分'):'暂无记录'};
  });
}
function drawCenter(view) {
  const {ctx,ui,layout:l,game:g,height:h,width:w}=view;
  const {tab,page,index}=ui.center,items=entries(g,tab),item=items[page*6+index];
  const width=Math.min(l.right-l.left,470),height=Math.min(414,h-l.top-l.bottom);
  const x=l.centerX-width/2,y=(h+l.top-l.bottom-height)/2;
  const compact=height<355,gap=compact?4:7,pad=compact?7:12;
  const left=x+pad,inner=width-2*pad;
  dim(ctx,w,h,.72);panel(ctx,{x,y,w:width,h:height},'#0d2032fa','#5f99ad');
  const visible=new Set();
  function button(id,label,bx,by,bw,bh,selected=false,disabled=false,color='#92e6d4') {
    const node=ui.centerControls[id];
    visible.add(id);ui.publishAccessibility(node,'ariaLabel',label);
    ui.publishAccessibility(node,'disabled',!!disabled);
    view.button({x:bx,y:by,w:bw,h:bh},'center-'+id,label,{node,selected,disabled,color,run:()=>centerAction(ui,id)});
  }
  const tw=(inner-3*gap)/4;
  [...tabs,'返回'].forEach((label,i)=>button(ids[i] || 'back',label,left+i*(tw+gap),y+pad,tw,44,i===tab));
  const head=tab===0?'可用 '+balance(g.saveData)+' 金币 · 累计增援不受消费影响':tab===1?
    '随队 '+(g.saveData.crew || []).map(k=>roles[k].name).join('、')+'  '+(g.saveData.crew?.length || 0)+'/2':
    g._getDiff().name+' · 最佳 '+item.best;
  const top=y+pad+44+(compact?22:36),bottom=y+height-pad-44;
  text(ctx,head+(items.length>6?'   '+(page+1)+'/'+Math.ceil(items.length/6):''),l.centerX,(y+pad+44+top)/2,11,'#a1c7d9','center');
  const cw=(inner-gap)/2,rh=(bottom-top-(compact?24:44)-2*gap)/3;
  items.slice(page*6,page*6+6).forEach((slot,i)=>{
    button('slot'+i,slot.label,left+(i%2)*(cw+gap),top+Math.floor(i/2)*(rh+gap),cw,rh,i===index || slot.active,false,i===index?'#ffe290':'#7bfbc1');
  });
  text(ctx,item.detail,l.centerX,bottom-(compact?12:22),12,'#ffde9b','center');
  const pages=Math.ceil(items.length/6),side=pages>1?46+gap:0;
  if(pages>1) {
    button('prev','‹',left,bottom,46,44,false,page===0);
    button('next',tab===2 && page===0?'无尽':'›',left+inner-46,bottom,46,44,false,page+1===pages);

  }
  button('action',item.action,left+side,bottom,inner-2*side,44,true,item.disabled);
  for(const [id,node] of Object.entries(ui.centerControls)) ui.publishAccessibility(node,'visible',visible.has(id));
  ui.publishAccessibility(ui.dom.centerPanel,'ariaLabel',tabs[tab]+'，'+head+'，'+item.label+'，'+item.detail);
}
export {drawCenter,openCenter,controlIds,centerAction,progressLabel};
