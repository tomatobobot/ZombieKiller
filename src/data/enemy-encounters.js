import {availableEnemyVariants} from './enemies.js';
import {isRangedAttack,isChannel} from './enemy-tactics.js';
import {endgameSector} from './endgame-sectors.js';

/** Same-sized encounter waves with real flanking, ranged and support roles. */
function encounterMembers(chapter,wave,count,eliteIndex=-1) {
  const unlocked=availableEnemyVariants(chapter.id);
  const sector=endgameSector(chapter.id);
  const ranged=unlocked.filter(e=>isRangedAttack(e.ability) && (!sector || sector.ranged.includes(e.id)));
  const support=unlocked.filter(e=>isChannel(e.ability) && (!sector || sector.support.includes(e.id)));
  const attackers=unlocked.filter(e=>['runner','charge','weave','split','lunge','voltRush','iceRam'].includes(e.ability)
    && (!sector || sector.flank.includes(e.id)));
  const pick=list=>list.length?list[(chapter.id+wave)%list.length].id:null;
  return Array.from({length:count},(_,i)=>{
    const elite=i===eliteIndex;
    let type=elite?'PanHuEnemy':'LittleEnemy',role=elite?'elite':'melee';
    if(!elite && i===(eliteIndex===0?1:0) && attackers.length) {type=pick(attackers);role='flank';}
    if(!elite && i===count-1 && ranged.length) {type=pick(ranged);role='ranged';}
    if(!elite && i===count-2 && support.length) {type=pick(support);role='support';}
    // Give the main wave a running approach even when rounds are already in flight.
    const distance=role==='ranged' || role==='support'?40+(i%2)*2:role==='flank'?24:34+(i%3)*2;
    return {type,role,elite,index:i,distance};
  });
}
export {encounterMembers};
