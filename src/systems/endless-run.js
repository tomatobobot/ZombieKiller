// A run spans ordinary chapter scenes. Keep only values across scene disposal.
class EndlessRun {
  constructor() {
    this.legs=0;
    this.meters=0;
    this.seconds=0;
    this.kills=0;
    this.gold=0;
    this.maxSquad=0;
    this.rescues=0;
    this.survivors=0;
    this.perfectDodges=0;
  }

  distance(game) {
    return Math.floor(this.meters+(game.player?.z || 0));
  }

  record(game) {
    const meters=this.distance(game);
    const {saveData,selectedDifficulty}=game;
    if(meters<=(saveData.endlessBest?.[selectedDifficulty] || 0)) return false;
    saveData.endlessBest ||= {};
    saveData.endlessBest[selectedDifficulty]=meters;
    return true;
  }

  difficulty(base) {
    const pressure=1+this.legs*.12;
    return {...base,hpMult:base.hpMult*pressure,bossHpMult:base.bossHpMult*pressure};
  }

  advance(game) {
    const {player,currentChapter,config}=game;
    this.legs++;
    this.seconds+=game.runTime;
    this.kills+=game.kills;
    this.gold+=game.runGold;
    this.maxSquad=Math.max(this.maxSquad,player.maxReachedCount);
    this.rescues+=game.rescuedRoles.length;
    this.survivors+=game.survivors.length;
    this.perfectDodges+=game.dodge.perfectCount;
    this.squad={count:player.count,shield:player.shield,weapon:player.weaponId,energy:game.skillEnergy};
    game.saveData.totalGold+=game.runGold;
    this.record(game);
    game.saveProgress();
    this.meters+=player.z;
    return game.startChapter(currentChapter.id%config.TOTAL_CHAPTERS+1,{endless:this});
  }
}

export {EndlessRun};
