import {PLAYER_LOADOUTS} from '../data/player-art.js';
import {ENEMY_MOTION} from '../data/enemy-motion.js';

// One plan per visit. Keys shared by several actors use the earliest deadline.
// Decorative effects and alternate poses have an existing visual fallback.
class SceneAssets {
  constructor(store) {
    this.store=store;
    this.keys=new Set();
    this.later=new Map();
    this.checkpoints=[];
    this.disposed=false;
  }
  schedule(key,at,optional=false) {
    if(!key || this.store.loadedKeys[key]) return;
    const prior=this.later.get(key);
    this.later.set(key,{key,at:Math.min(at,prior?.at ?? Infinity),optional:optional && (prior?.optional ?? true)});
  }
  build(game,target,prepare) {
    this.store.collect(this.keys,prepare);
    for(const key of game.sharedArt) this.schedule(key,1,true);
    if(target==='PLAYING') {
      const {boss,enemies,survivors,props,gates,expedition}=game;
      const crossing=expedition.crossing.plan;
      for(const key of this.keys) {
        if(crossing && key.startsWith('passage_')) this.schedule(key,crossing.z-128,key==='passage_fx_v1');
        if(key.startsWith('boss_')) this.schedule(key,boss.z-110,true);
      }
      this.schedule('zombie_boss',boss.z-110,true);
      this.schedule('boss_projectiles_v1',boss.z-110,true);
      this.schedule('player_supports_v1',2,true);
      for(const enemy of enemies) {
        this.schedule(enemy.sheetKey,enemy.z-110);
        if(!enemy.isBoss) {
          const motion=ENEMY_MOTION[enemy.typeId] || ENEMY_MOTION.LittleEnemy;
          this.schedule(motion.attack.key,enemy.z-110,true);
        }
      }
      for(const npc of survivors) {
        this.schedule(npc.art.asset,npc.z-80);
        const key=PLAYER_LOADOUTS[npc.spec.effects.weapon]?.key;
        if(!this.keys.has(key)) this.schedule(key,npc.z-80,true);
      }
      for(const item of [...props,...gates]) {
        const key=PLAYER_LOADOUTS[item.weaponId]?.key;
        if(!this.keys.has(key)) this.schedule(key,item.z-90,true);
      }
    }
    for(const {key,at,optional} of this.later.values()) {
      if(optional || at>0) this.keys.delete(key);
      else {this.keys.add(key);this.later.delete(key);}
    }
    for(const key of this.keys) this.store.load(key,true);
    return [...this.keys].filter(key=>!this.store.loadedKeys[key]);
  }
  startBackground() {
    for(const job of [...this.later.values()].sort((a,b)=>a.at-b.at || Number(a.optional)-Number(b.optional))) {
      if(!job.optional) this.checkpoints.push(job);
      this.store.load(job.key,false,this);
    }
    this.later.clear();
  }
  // On a slow connection stop before a required model becomes visible.
  // Never put optional effects or a previous chapter's jobs on this barrier.
  due(z) {
    if(!this.checkpoints.length || this.checkpoints[0].at>z) return;
    const keys=[];
    while(this.checkpoints.length && this.checkpoints[0].at<=z) {
      const {key}=this.checkpoints.shift();
      if(!this.store.loadedKeys[key]) keys.push(key);
    }
    if(keys.length) return keys;
  }
  dispose() {
    this.disposed=true;
    this.store.cancelQueued(this);
  }
}
export {SceneAssets};
