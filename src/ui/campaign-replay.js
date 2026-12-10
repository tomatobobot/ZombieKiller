import {CONFIG} from '../data/config.js';
import {gradeFor} from '../systems/run-performance.js';

function replayPage(game,sector=null,group=null) {
  const cleared=new Set(game.saveData.cleared),limit=CONFIG.TOTAL_CHAPTERS;
  const size=sector===null?100:group===null?10:1;
  const offset=group ?? sector ?? 0;
  const entries=Array.from({length:10},(_,i)=>{
    const first=offset+i*size+1,last=Math.min(limit,first+size-1);
    if(first>last) return null;
    let available=false;
    for(let id=first;id<=last && !available;id++) available=cleared.has(id);
    const score=size===1?game.saveData.bestRatings?.[`${first}:${game.selectedDifficulty}`]:undefined;
    const label=size===1?`${first}${score===undefined?'':` · ${gradeFor(score)}`}`:sector===null?`战区 ${i+1}`:`${first}–${last}`;
    return {first,label,available,aria:size===1?`${CONFIG.CHAPTERS[first-1].name}${score===undefined?'':`，最佳 ${gradeFor(score)}`}`:`${label}，第 ${first} 至 ${last} 关`};
  });
  const title=sector===null?'战区回放':group===null?`第 ${sector/100+1} 战区`:`第 ${group+1}–${Math.min(group+10,limit)} 关`;
  return {sector,group,title,entries,hasCleared:cleared.size>0};
}

export {replayPage};
