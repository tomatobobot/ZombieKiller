import {Audio} from '../platform/audio.js';
import {WEAPONS} from '../data/weapons.js';

const families = {
  Gatlin:['双管速射','六管弹幕'],
  RocketLauncher:['分裂火箭','集束火箭'],
  Flamethrower:['烈焰扇面','火焰旋风'],
  cold:['冰锥散射','极寒风暴'],
  electric:['连锁闪电','雷暴领域'],
  fire:['爆燃弹','密集轰炸'],
  kinetic:['穿甲连射','贯穿弹幕']
};

// Squad research carries across weapon swaps. Never mutate shared weapon data.
function evolve(weapon, tier) {
  if (!tier) return weapon;
  const family=families[weapon.id] || families[weapon.element] || families.kinetic;
  const w={...weapon,name:family[tier-1],dmg:weapon.dmg*(1+.14*tier)};
  if(weapon.element==='cold') {
    w.pellets=1+tier;w.spread=.055;w.splashRadius=.9*tier;w.slowFactor*=1-.12*tier;
  } else if(weapon.element==='electric') {
    w.chainCount+=tier;w.chainRadius+=.45*tier;w.color='#ccafff';
  } else if(weapon.element==='fire') {
    w.pellets+=tier;w.splashRadius+=.28*tier;w.spread=Math.max(.065,w.spread);
  } else if(weapon.id==='Gatlin') {
    w.pellets=2+tier*2;w.spread=.072;w.color='#c6ff75';
  } else {
    w.pierce+=tier;w.pellets=Math.min(6,w.pellets+tier);w.spread=Math.max(.045,w.spread);
  }
  return w;
}

class Firepower {
  constructor(game) {this.game=game;this.clear();}
  clear() {
    this.tier=0;this.cache=null;this.chain=0;this.best=0;this.until=0;
    this.fastUntil=0;this.powerUntil=0;this.damage=new Map();
    this.finale=0;this.tutorialCharge=false;this.slow=0;this.taught=false;this.teaching=false;this.volley=0;
  }
  get weapon() {
    const id=this.game.player.weaponId;
    if(this.cache?.id!==id) this.cache=evolve(WEAPONS[id] || WEAPONS.PuTongiNanAK,this.tier);
    return this.cache;
  }
  get progress() {
    const g=this.game;
    return g.kills+(g.challenge?0:3*(g.saveData.base?.lab || 0));
  }
  update(dt) {
    const g=this.game;
    this.slow=Math.max(0,this.slow-dt);
    if(g.runTime>=this.until) this.chain=0;
    if(g.tutorial && !this.tutorialCharge && g.runTime>=5) {
      this.tutorialCharge=true;g.skillEnergy=100;
      g.ui.showToast('轨道支援','点击轰炸或按空格清场','首次轰炸已充能');
    }
    if(!this.taught && g.tutorial && g.runTime<18 && g.dodge.cooldown===0 &&
      g.enemyAbilities.pending.some(c=>!c.source.dead && c.timer<.38 && Math.abs(c.x-g.player.x)<1.6)) {
      this.taught=true;this.slow=.45;this.teaching=true;
    }
    if(!this.slow || g.dodge.active) this.teaching=false;
  }
  kill(enemy) {
    const g=this.game,p=g.player;
    if(enemy.isMiniBoss) this.slow=Math.max(this.slow,.075);
    if(enemy.isBoss) return;
    this.chain++;this.best=Math.max(this.best,this.chain);this.until=g.runTime+2;
    let label;
    switch(this.chain) {
      case 10: this.fastUntil=g.runTime+5;label='射速提升';break;
      case 30: this.powerUntil=g.runTime+6;label='伤害提升';break;
      case 50: p.enableDrone();label='无人机支援';break;
      case 100: p.triggerOverdrive(8);label='狂暴火力';break;
    }
    const progress=this.progress;
    const tier=progress>=75?2:progress>=25?1:0;
    if(tier>this.tier) {
      this.tier=tier;this.cache=null;
      label=this.weapon.name;
      g.ui.showToast('武器进化',label,'换枪保留进化等级');
    }
    if(label) {
      p.triggerLevelUpRing('#ffe29b');Audio.playWeaponUp();
      g.hud.spawnFloater(p.x,3,p.z,label,'#ffe29b',22,1.2);
      g.vfx.shockwave(p.x,.15,p.z,'#ffe29b',3,.4);
    }
  }
  record(id,amount) {
    if(id && amount>0) this.damage.set(id,(this.damage.get(id)||0)+amount);
  }
  get leader() {
    const [id,n]=[...this.damage].sort((a,b)=>b[1]-a[1])[0] || [];
    return id ? (WEAPONS[id]?.name || id)+' '+Math.round(n) : '';
  }
}
export {Firepower,evolve};
