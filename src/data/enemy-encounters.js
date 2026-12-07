import {ENEMIES} from './enemies.js';
import {isRangedAttack,isChannel} from './enemy-tactics.js';

/** Same-sized encounter waves with real flanking, ranged and support roles. */
function encounterMembers(chapter,wave,count,eliteIndex=-1) {
  const unlocked=Object.values(ENEMIES).filter(e=>e.variant && e.unlock<=chapter.id);
  const ranged=unlocked.filter(e=>isRangedAttack(e.ability));
  const support=unlocked.filter(e=>isChannel(e.ability));
  const attackers=unlocked.filter(e=>['runner','charge','weave','split','lunge','voltRush'].includes(e.ability));
  const pick=list=>list.length?list[(chapter.id+wave)%list.length].id:null;
  return Array.from({length:count},(_,i)=>{
    const elite=i===eliteIndex;
    let type=elite?'PanHuEnemy':'LittleEnemy',role=elite?'elite':'melee';
    if(!elite && i===(eliteIndex===0?1:0) && attackers.length) {type=pick(attackers);role='flank';}
    if(!elite && i===count-1 && ranged.length) {type=pick(ranged);role='ranged';}
    if(!elite && i===count-2 && support.length) {type=pick(support);role='support';}
    return {type,role,elite,index:i,distance:role==='ranged' || role==='support'?29+(i%2)*2:role==='flank'?24:21+(i%3)*2};
  });
}
export {encounterMembers};
