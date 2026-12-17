const gradeFor=score=>score>=90?'S':score>=75?'A':score>=55?'B':'C';

/** Only combat defeats earn progress; disappearing/passed monsters earn none. */
class RunPerformance {
  constructor(game) {this.game=game;this.clear();}
  clear() {
    this.observed=new WeakSet();this.rewarded=new WeakSet();this.encountered=0;this.defeated=0;
    this.hits=0;this.lost=0;this.blocks=0;this.elites=0;this.result=null;
    this.damageSources=new Map();
  }
  observe(enemy) {
    if(enemy.isBoss || this.observed.has(enemy)) return;
    this.observed.add(enemy);this.encountered++;
  }
  hurt(lost,source='障碍撞击') {
    if(lost<=0) return;
    this.hits++;this.lost+=lost;
    this.damageSources.set(source,(this.damageSources.get(source) || 0)+lost);
  }
  kill(enemy) {
    if(this.rewarded.has(enemy)) return;
    this.rewarded.add(enemy);this.observe(enemy);
    if(!enemy.isBoss) this.defeated++;
    if(!enemy.isMiniBoss) return;
    const g=this.game;this.elites++;
    g.runGold+=30;g.skillEnergy=Math.min(100,g.skillEnergy+12);g.player.addShield(1);
    g.vfx.spawnFlyingOrb(enemy.x,1,enemy.z,'#ffe29b',()=>({x:g.player.x,y:g.player.y+1,z:g.player.z}));
  }
  snapshot(victory) {
    const g=this.game,killRate=g.challenge?.id==='rush'?Math.min(1,g.kills/3):
      Math.min(1,this.defeated/Math.max(1,this.encountered));
    const rescueRate=g.challenge?.arena?1:g.rescuedRoles.length/Math.max(1,g.survivors.length);
    const missions=g.challenge?.arena?1:g.expedition.completed/Math.max(1,g.expedition.stages.length);
    const score=Math.min(100,Math.round(killRate*45+rescueRate*25+Math.max(0,1-this.hits/10)*20+missions*10));
    let mainLoss=null;
    for(const [source,units] of this.damageSources) if(!mainLoss || units>mainLoss.units) mainLoss={source,units};
    return {score,grade:victory?gradeFor(score):'D',hits:this.hits,lost:this.lost,killRate:Math.round(killRate*100),elites:this.elites,
      mainLoss,perfectDodges:(g.dodge?.perfectCount ?? 0)+(g.endless?.perfectDodges || g.challenge?.perfectDodges || 0)};
  }
  finish(victory) {
    this.result=this.snapshot(victory);
    if(victory && !this.game.challenge) {
      const g=this.game,key=`${g.currentChapter.id}:${g.selectedDifficulty}`;
      g.saveData.bestRatings ||= {};
      g.saveData.bestRatings[key]=Math.max(g.saveData.bestRatings[key] || 0,this.result.score);
    }
    return this.result;
  }
}
export {RunPerformance,gradeFor};
