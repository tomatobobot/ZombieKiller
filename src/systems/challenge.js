import {challenges} from '../data/base.js';
import {UPGRADES} from '../data/expeditions.js';
import {grantSupport} from './support-rewards.js';
import {Audio} from '../platform/audio.js';

const bosses=[1,3,7];
function dailyPlan(date=new Date()) {
  const day=Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000;
  const weapons=['BingNanBingQiang','Gatlin','RocketLauncher','TeslaArc','PlasmaRailgun'];
  return {chapter:1+day%8,weapon:weapons[(day*7)%weapons.length]};
}

class Challenge {
  constructor(id,chapter) {
    this.id=id;this.name=challenges[id][0];this.wave=0;this.round=0;
    this.arena=id==='rush' || id==='defense';
    this.daily=dailyPlan();
    if(this.arena) this.seed=Math.floor(Math.random()*6);
    this.chapter=id==='daily'?this.daily.chapter:this.arena?1:chapter;
    this.perfectDodges=0;this.maxSquad=0;
    this.picks=[];this.wait=0;this.elapsed=0;this.time=0;this.gold=0;this.kills=0;
  }
  get title() {
    if(this.id==='defense') return '守桥 '+this.wave+'/20';
    if(this.id==='rush') return '首领 '+(this.round+1)+'/3';
    return this.name;
  }
  build(g) {
    const p=g.player;
    if(this.id==='daily') p.setWeapon(this.daily.weapon);
    if(this.id==='vehicle') p.enableTank();
    if(this.id==='legion') p.addUnits(100-p.count);
    if(!this.arena) return;
    g.expedition.seed=this.seed;
    p.addUnits((this.id==='defense'?12:18)-p.count);
    p.setWeapon('Gatlin');p.addShield(3);g.skillEnergy=55;
    if(this.id==='defense') {
      this.spawn(g);
    } else {
      g.levels.spawnBoss({...g.currentChapter,length:32});
      for(const pick of this.picks) {
        const {gold,...effects}=UPGRADES[pick].effects;
        grantSupport(g,effects);
      }
      g.runGold=this.gold;g.kills=this.kills;g.runTime=this.time;
    }
  }
  spawn(g) {
    this.wave++;this.elapsed=0;
    const count=7+this.wave;
    for(let i=0;i<count;i++) {
      const x=((i%6+.5)/6-.5)*g.currentChapter.roadWidth*.86,z=27+Math.floor(i/6)*3;
      const hp=(.82+this.wave*.075)*g.activeDiff.hpMult;
      const type=i%7===6?'PanHuEnemy':this.wave>=4 && i%8===4?'BomberEnemy':'LittleEnemy';
      const enemy=g.levels.spawnEnemy(type,x,z,hp,g.activeDiff.speedMult);
      enemy.spawnFade=0;g.performance.observe(enemy);
    }
    Audio.playCrossing();
  }
  update(g,dt) {
    if(this.id!=='defense') return;
    if(this.wait>0) {
      this.wait=Math.max(0,this.wait-dt);
      if(!this.wait) this.spawn(g);
      return;
    }
    this.elapsed+=dt;
    for(let i=g.enemies.length-1;i>=0;i--) {
      const e=g.enemies[i];
      if(!e.dead && this.elapsed<16 && e.z>=g.player.z-4) continue;
      if(!e.dead) {
        e.kill();g.interactions.damagePlayer(1,'防线失守');
      }
      e.dispose();g.enemies.splice(i,1);
    }
    if(!g.player.count || g.enemies.length) return;
    if(this.wave===20) {g.fsm.changeState('VICTORY');return;}
    this.wait=1.4;
    grantSupport(g,{units:2,energy:15,shield:this.wave%2===0?1:0});
    if(this.wave%5===0) g.expedition.grantUpgrade();
  }
  next(g) {
    this.perfectDodges+=g.dodge.perfectCount;
    this.maxSquad=Math.max(this.maxSquad,g.player.maxReachedCount);
    this.picks.push(g.expedition.nextUpgrade());this.round++;
    this.time=g.runTime;this.gold=g.runGold;this.kills=g.kills;
    g.startChapter(bosses[this.round],{challenge:this});
  }
  record(g,victory) {
    const key=this.id+':'+g.selectedDifficulty;
    const score=g.kills+1000*Number(victory)+this.round*250+this.wave*10;
    if(score>0) {
      const records=g.saveData.records ||= {};
      records[key]=Math.max(records[key] || 0,score);
    }
    this.score=score;
  }
}
export {Challenge,dailyPlan};
