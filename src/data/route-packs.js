import { ENEMIES,availableEnemyVariants } from './enemies.js';
import {FRONTIER_REGIONS} from './frontier-regions.js';
import {isRangedAttack} from './enemy-tactics.js';
import {endgameSector} from './endgame-sectors.js';
import {tourMapsByBiome} from './tour-maps.js';

const ROUTE_BUDGET = { maxAlive:36, targetAhead:16, lookAhead:64, arrivalDistance:44, minimumInterval:1.4, spacing:26 };
export function isMidRoute(game) {
  return !game.challenge && !game.endless && !game.bossEngaged && !!game.currentChapter &&
    game.player.z>=game.currentChapter.length*.4;
}
export function hasHeavyFire(game) {
  return isMidRoute(game) && game.firepower.tier>0 && game.player.count>=40;
}
// Early campaign enemies need time to close under evolved fire. Later
// sectors already get that time from their much larger health pools.
export function patrolAdjustment(game) {
  const ch=game.currentChapter;
  if(!ch || game.challenge || game.endless || game.bossEngaged || ch.id===1 && !isMidRoute(game)) return 0;
  return Math.max(0,Math.min(1,(20-(ch.hpScale || 1))/16));
}
function isStarterOpening(game) {
  return game.currentChapter.id>=9 && game.player.z<114 && game.activeDiff.id==='normal' &&
    !game.challenge && !game.endless && game.player.weaponId==='PuTongiNanAK' && game.firepower.tier===0;
}
const PACK_NAMES = ['交错尸群','两翼夹击','重装护卫','远近协同','疾行突袭'];
const specialists = {
  ...Object.fromEntries(FRONTIER_REGIONS.map(r=>[r.biome,r.monsters])),
  harbor:['ShieldEnemy','SpitterEnemy','SummonerEnemy'], sunset_canyon:['ChargerEnemy','StalkerEnemy','SpitterEnemy'],
  arctic_glacier:['FrostEnemy','ShieldEnemy','PlagueMedicEnemy'], desert_ruins:['StalkerEnemy','ChargerEnemy','SpitterEnemy'],
  neon_cyber:['ShieldEnemy','SummonerEnemy','RunnerEnemy'], lava_foundry:['ChargerEnemy','SpitterEnemy','ShieldEnemy'],
  toxic_swamp:['SpitterEnemy','PlagueMedicEnemy','SummonerEnemy'], orbital_deck:['FrostEnemy','ShieldEnemy','StalkerEnemy']
};
function routePack(chapter,index,difficulty,anchor=0) {
  const pattern=index%PACK_NAMES.length;
  const sector=endgameSector(chapter.id);
  const tour=tourMapsByBiome.get(chapter.biome);
  const roster=sector?[...(tour?.patrol || []),...sector.ranged,...sector.support]:tour?.patrol || specialists[chapter.biome] || specialists.harbor;
  const available=roster.filter(id=>ENEMIES[id].unlock<=chapter.id);
  const reinforcements=availableEnemyVariants(chapter.id).filter(spec=>spec.reinforcement);
  const ranged=available.filter(id=>isRangedAttack(ENEMIES[id].ability));
  const count=Math.min(14,Math.round((8+Math.min(2,Math.floor(chapter.id/70)))*(difficulty.countMult || 1)));
  // Front guards cover the later ranged patrol; alternate its lane across rotations.
  const ambush=anchor>=(chapter.patrol?.ambushStart ?? Infinity) && (pattern===1 || pattern===3);
  const ambushLane=Math.floor(index/PACK_NAMES.length)%chapter.lanes;
  return {name:PACK_NAMES[pattern],members:Array.from({length:count},(_,i)=>{
    let type='LittleEnemy';
    if(i===0) type='RunnerEnemy';
    if(pattern===2 && i===Math.floor(count/2) && chapter.id>=2) type='PanHuEnemy';
    if(pattern===4 && i<3) type='RunnerEnemy';
    if(available.length && (i===count-1 || pattern===3 && i===count-2)) type=available[(index+i)%available.length];
    if(chapter.id>=3 && i===count-1) type=ranged.length?ranged[index%ranged.length]:'SpitterEnemy';
    if(chapter.id>=3 && pattern===1 && i===count-2) type='BomberEnemy';
    // Replace one existing member; special monsters share the original live budget.
    if(i===count-3 && reinforcements.length && index%3!==1) {
      const rotation=Math.floor(index/3)*2+(index%3===2?1:0);
      type=reinforcements[(rotation+Math.floor(chapter.id/100))%reinforcements.length].id;
    }
    let lane=i%chapter.lanes;
    if(pattern===1) lane=i%2 ? 0 : chapter.lanes-1;
    if(pattern===4) lane=(i*2+index)%chapter.lanes;
    const flank=(pattern===1 || pattern===4) && i<2;
    if(flank) {
      type=sector ? sector.flank[(index+i)%sector.flank.length] : 'RunnerEnemy';
      lane=i===0?0:chapter.lanes-1;
    }
    if(ambush && i===count-1) {type='SpitterEnemy';lane=ambushLane;}
    if(ambush && i===1) {type='ShieldEnemy';lane=ambushLane;}
    if(ambush && i===0) lane=chapter.lanes-1-ambushLane;
    const depth=Math.floor(i/chapter.lanes)*3+(pattern===3 && i>=count-2 ? 7 : 0);
    return {type,lane,entry:flank && !(ambush && i===1)?'flank':'front',depth,
      elite:pattern===2 && type==='PanHuEnemy' && index%3===2,
      ...(ambush && i===1 && {screens:count-1})};
  })};
}
export { ROUTE_BUDGET, PACK_NAMES, routePack, isStarterOpening };
