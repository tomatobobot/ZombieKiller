import {roles} from './survivors.js';

const facilities={
  barracks:['兵营','开局队员 +1'],
  arsenal:['武器库','能量步枪 / 冰枪 / 电弧枪'],
  lab:['研究所','武器进化提前 3 杀'],
  clinic:['医疗站','救援充能 +5'],
  hangar:['机库','无人机伤害 +10%'],
  command:['指挥部','开局充能 +15']
};
const costs=[300,900,1800];
const challenges={
  defense:['尸潮防守','原地坚守 20 波，每过 5 波自动强化'],
  rush:['首领车轮战','连战 3 名首领，战间自动补员和强化'],
  solo:['极限突围','单人开局，无永久支援'],
  vehicle:['载具狂潮','坦克开局，主炮双倍射速'],
  legion:['百人军团','百人开局，巡逻增援更密集'],
  daily:['每日挑战','当日地图与武器固定，技能充能加快']
};
const level=(save,key)=>save.base?.[key] || 0;
const spent=base=>Object.values(base || {}).reduce((sum,n)=>sum+costs.slice(0,n).reduce((a,b)=>a+b,0),0);
const balance=save=>save.totalGold-spent(save.base);
function normalizeBase(data,gold) {
  const clean={},base={},rescues={},records={};
  for(const key of Object.keys(facilities)) {
    const n=data.base?.[key];
    if(Number.isInteger(n) && n>0 && n<=costs.length) base[key]=n;
  }
  if(Object.keys(base).length && spent(base)<=gold) clean.base=base;
  for(const id of Object.keys(roles)) {
    const n=data.rescues?.[id];
    if(Number.isSafeInteger(n) && n>0) rescues[id]=Math.min(999,n);
  }
  if(Object.keys(rescues).length) clean.rescues=rescues;
  if(Array.isArray(data.crew)) {
    const crew=[...new Set(data.crew.filter(id=>typeof id==='string' && Object.hasOwn(rescues,id)))].slice(0,2);
    if(crew.length) clean.crew=crew;
  }
  for(const id of Object.keys(challenges)) for(const diff of ['normal','hard','nightmare']) {
    const k=id+':'+diff,v=data.records?.[k];
    if(Number.isSafeInteger(v) && v>0) records[k]=v;
  }
  if(Object.keys(records).length) clean.records=records;
  return clean;
}

function upgradeBase(game,key) {
  const save=game.saveData,n=level(save,key);
  if(!Object.hasOwn(facilities,key) || n>=costs.length || balance(save)<costs[n]) return false;
  save.base ||= {};save.base[key]=n+1;game.saveProgress();return true;
}

function crewBonus(id,count) {
  const effects=roles[id].effects,rank=count>=10?3:count>=3?2:1;
  if(effects.shield || effects.tank || effects.bulldozer) return {rank,label:'盾 +'+rank,effects:{shield:rank}};
  if(effects.fireRate) return {rank,label:'射速 +'+rank*5+'%',effects:{fireRate:rank*.05}};
  if(effects.energy || effects.airstrike || effects.freeze) return {rank,label:'充能 +'+rank*10,effects:{energy:rank*10}};
  if(effects.drone) return {rank,label:'机伤 +'+rank*10+'%',effects:{droneDamage:rank*.1}};
  return {rank,label:'伤害 +'+rank*5+'%',effects:{damage:rank*.05}};
}
function recordRescues(game) {
  const save=game.saveData;
  for(const role of game.rescuedRoles) {
    save.rescues ||= {};
    save.rescues[role]=Math.min(999,(save.rescues[role] || 0)+1);
  }
}
export {facilities,costs,level,balance,normalizeBase,upgradeBase,crewBonus,recordRescues,challenges};
