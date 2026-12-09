import { WEAPONS } from '../data/weapons.js';

const expansionWeapons=Object.values(WEAPONS).filter(weapon=>weapon.unlock);

function unlockedArsenal(chapterId) {
  return expansionWeapons.filter(weapon=>weapon.unlock<=chapterId);
}

/** One early, reachable cache; expanding the arsenal never increases enemy budgets. */
function populateWeaponCache(builder,chapter) {
  const available=unlockedArsenal(chapter.id);
  if(!available.length) return;
  const latest=available.at(-1);
  const weapon=latest.unlock===chapter.id?latest:available[(chapter.id-expansionWeapons[0].unlock)%available.length];
  const blockers=[...builder.game.gates,...builder.game.doors,...builder.game.props];
  for(let offset=0;offset<=90;offset+=3) {
    const z=64+offset;
    if(chapter.mode==='GP2003' && z>96 && z<178) continue;
    for(let lane=0;lane<chapter.lanes;lane++) {
      const x=builder.laneX(chapter,(lane+chapter.id)%chapter.lanes);
      if(blockers.some(b=>Math.abs(b.z-z)<9 && Math.abs(b.x-x)<(b.width?b.width/2+1:(b.radius || .8)+1))) continue;
      const crate=builder.addProp({
        kind:'weaponCrate',x,z,hp:builder.propHp(120+Math.min(chapter.id,300)*.7),
        rewardType:'weapon',weaponId:weapon.id
      });
      crate.arsenalCache=true;
      return crate;
    }
  }
}

export {unlockedArsenal,populateWeaponCache};
