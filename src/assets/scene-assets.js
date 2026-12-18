import {PLAYER_LOADOUTS} from '../data/player-art.js';
import {ENEMY_MOTION} from '../data/enemy-motion.js';
import {enemySheetKey} from '../data/enemies.js';
import {chapterRoles,survivorArt} from '../data/survivors.js';
import {BOSS_THEMES} from '../data/bosses.js';
import {crossingKind,crossingAtlas} from '../data/crossings.js';
import {authoredEnemyTypes} from '../levels/authored-chapters.js';
import {enemyVarietyWaves} from '../levels/enemy-variety.js';
import {SUPPORT_ITEMS} from '../data/support-items.js';

// These surfaces already have a base material or shader fallback. A slow
// wake or foam texture should never hold the lobby or a chapter transition.
const DETAIL_ART=new Set([
  'water_ripple_height_v1','riverbank_gravel_v1','shore_foam_mask_v1','vessel_wake_v1',
  'marine_teak_deck_v1','marine_painted_metal_v1','marine_cabin_windows_v1'
]);

// The lobby already builds the selected map. Include its actors and crossing
// in that same progress bar without creating combat entities or rolling RNG.
function chapterArt(chapter) {
  const keys=new Set(['passage_deck_v1']);
  const kind=crossingKind(chapter);
  if(kind==='tunnel') {
    keys.add('passage_ocean_v1');
    keys.add('passage_marine_v1');
  } else keys.add('passage_'+crossingAtlas[kind]+'_v1');

  const types=authoredEnemyTypes(chapter.id) ?? new Set(['LittleEnemy','PanHuEnemy','BomberEnemy']);
  for(const {type} of enemyVarietyWaves(chapter)) types.add(type);
  for(const type of types) keys.add(enemySheetKey(type));
  keys.add(BOSS_THEMES[chapter.biome]?.art || enemySheetKey('BOSSEnemy'));
  for(const role of chapterRoles(chapter)) keys.add(survivorArt(role).asset);
  if(chapter.startingWeapon) keys.add(PLAYER_LOADOUTS[chapter.startingWeapon].key);
  return keys;
}

class SceneAssets {
  constructor(store) {
    this.store=store;
    this.keys=new Set();
    this.later=new Map();
    this.disposed=false;
  }
  schedule(key,at) {
    if(!key || this.store.loadedKeys[key]) return;
    this.later.set(key,Math.min(at,this.later.get(key) ?? Infinity));
  }
  build(game,target,prepare) {
    this.store.collect(this.keys,prepare);
    // Props are built after leaving the lobby. Reserve their art in the same load.
    for(const key of ['road_props_v1','loot_props_v1','prop_crate','barrier_props_v1']) {
      if(!this.store.loadedKeys[key]) this.keys.add(key);
    }
    const supports=Object.values(SUPPORT_ITEMS).some(item=>item.unlock<=game.currentChapter.id);
    if(supports && !this.store.loadedKeys.support_props_v1) this.keys.add('support_props_v1');
    for(const key of game.sharedArt) this.schedule(key,1);
    if(target==='LOBBY') {
      for(const key of chapterArt(game.currentChapter)) {
        if(!this.store.loadedKeys[key]) this.keys.add(key);
      }
    } else {
      // The real scene subscriptions are authoritative for direct chapter
      // changes and endless routes. Only textures with a fallback may be late.
      const {boss,enemies,survivors,props,gates,expedition}=game;
      const crossing=expedition.crossing.plan;
      // Before support pickups unlock, only a distant optional charge event uses this sheet.
      const charge=expedition.events.events.find(event=>event.kind==='charge');
      if(!supports && charge) this.schedule('support_props_v1',charge.z-128);
      if(crossing) this.schedule('passage_fx_v1',crossing.z-128);
      for(const clip of Object.values(boss?.art?.spec ?? {})) this.schedule(clip.key,boss.z-110);
      if(boss) {
        this.schedule('zombie_boss',boss.z-110);
        this.schedule('boss_projectiles_v1',boss.z-110);
      }
      this.schedule('player_supports_v1',2);
      for(const enemy of enemies) {
        if(enemy.isBoss) continue;
        const motion=ENEMY_MOTION[enemy.typeId] || ENEMY_MOTION.LittleEnemy;
        this.schedule(motion.attack.key,enemy.z-110);
      }
      for(const npc of survivors) {
        const key=PLAYER_LOADOUTS[npc.spec.effects.weapon]?.key;
        if(!this.keys.has(key)) this.schedule(key,npc.z-80);
      }
      for(const item of [...props,...gates]) {
        const key=PLAYER_LOADOUTS[item.weaponId]?.key;
        if(!this.keys.has(key)) this.schedule(key,item.z-90);
      }
    }
    for(const key of this.keys) if(DETAIL_ART.has(key)) this.schedule(key,3);
    for(const key of this.later.keys()) this.keys.delete(key);
    for(const key of this.keys) this.store.requestForScene(key);
    return [...this.keys].filter(key=>!this.store.loadedKeys[key]);
  }
  startBackground() {
    for(const [key] of [...this.later].sort((a,b)=>a[1]-b[1])) this.store.requestForScene(key,this);
    this.later.clear();
  }
  dispose() {
    this.disposed=true;
    this.store.cancelQueued(this);
  }
}
export {SceneAssets,chapterArt};
