const ENEMY_PRESSURE = {
  normal:{slots:2,stagger:.32,windup:1,cooldown:1},
  hard:{slots:3,stagger:.28,windup:.88,cooldown:.86},
  nightmare:{slots:4,stagger:.24,windup:.8,cooldown:.74}
};
const ENEMY_ENGAGEMENT={near:78,far:84,visibleAhead:85,longShotFrom:48,longShotSpeed:80,longShotExtraMax:.45};
const ENEMY_ATTACKS = {
  swipe:{range:4.6,windup:.78,radius:1.35,cooldown:2,squadFraction:.035},
  intercept:{range:5,windup:.78,dash:.26,radius:1.05,cooldown:2.6,squadFraction:.035},
  stone:{range:42,windup:1.3,radius:1.15,cooldown:4.6,squadFraction:.035,projectile:true,arcHeight:3,label:'丧尸投石'},
  pounce:{range:22,windup:.9,radius:1.05,cooldown:4.2,dash:.38,squadFraction:.065},
  rush:{range:27,windup:1.05,radius:1.35,cooldown:4.8,dash:.5,squadFraction:.11},
  slam:{range:8.5,windup:1,radius:2.15,cooldown:3.8,squadFraction:.11},
  detonate:{range:7,windup:.95,radius:2.8,cooldown:5,squadFraction:.12},
  spit:{range:64,windup:1.1,radius:1.65,cooldown:3.8,squadFraction:.075},
  frost:{range:66,windup:1.1,radius:1.65,cooldown:3.8,squadFraction:.04},
  heal:{range:46,windup:1.25,radius:10,cooldown:6},
  summon:{range:46,windup:1.25,radius:3,cooldown:7},
  ember:{range:62,windup:1.2,radius:1.65,cooldown:4.5,squadFraction:.06,projectile:true,damage:2,label:'燃烧弹'},
  mortar:{range:82,windup:1.6,radius:2.15,cooldown:5.6,squadFraction:.09,projectile:true,damage:3,label:'攻城炮击'},
  leech:{range:50,windup:1.15,radius:1.2,cooldown:4.8,squadFraction:.045,projectile:true,damage:1,label:'寄生弹'},
  disrupt:{range:72,windup:1.3,radius:1.4,cooldown:5.5,squadFraction:.035,projectile:true,damage:1,label:'电磁干扰'},
  ward:{range:46,windup:1.4,radius:8,cooldown:7,channel:true},
  cleave:{range:6,windup:.95,radius:1.75,cooldown:3,squadFraction:.055},
  bastion:{range:7.5,windup:1.2,radius:2,cooldown:4.5,squadFraction:.09},
  lunge:{range:26,windup:1.05,radius:.85,cooldown:4.6,dash:.32,squadFraction:.075},
  hail:{range:72,windup:1.3,radius:1.7,cooldown:5,squadFraction:.04,projectile:true,damage:1,label:'冰雹'},
  venom:{range:60,windup:1.2,radius:1.35,cooldown:5.4,squadFraction:.05,projectile:true,damage:2,label:'剧毒'},
  arc:{range:72,windup:1.25,radius:1.25,cooldown:5.5,squadFraction:.04,projectile:true,damage:1,label:'电弧'},
  reap:{range:8,windup:1.35,radius:2.25,cooldown:4.8,squadFraction:.1},
  sabotage:{range:60,windup:1.1,radius:1.35,cooldown:5.3,squadFraction:.04,projectile:true,damage:1,label:'磁爆'},
  rally:{range:46,windup:1.35,radius:8,cooldown:7,channel:true},
  purify:{range:46,windup:1.5,radius:8,cooldown:8,channel:true},
  voltRush:{range:23,windup:1.25,radius:.8,cooldown:5.2,dash:.2,squadFraction:.065},
  gravityTrap:{range:70,windup:1.45,radius:1.7,cooldown:6,squadFraction:.035,projectile:true,damage:1,label:'引力场'},
  icePin:{range:82,windup:1.24,radius:1.05,cooldown:4.8,squadFraction:.055,projectile:true,damage:2,arcHeight:.2,label:'冰棱狙击'},
  iceRam:{range:26,windup:1.2,radius:1.05,cooldown:5.4,dash:.4,squadFraction:.085,label:'裂冰冲撞'},
  relayJam:{range:72,windup:1.45,radius:1.35,cooldown:6,squadFraction:.045,projectile:true,damage:1,arcHeight:1.3,label:'轨道干扰'},
  siegeShell:{range:82,windup:1.75,radius:1.8,cooldown:6.2,squadFraction:.075,projectile:true,damage:3,arcHeight:6,label:'轨道炮击'}
};
function attackKind(enemy,player) {
  if(enemy.isBoss) return null;
  const kind=enemy.spec.ability;
  if(Object.hasOwn(ENEMY_ATTACKS,kind)) return kind;
  if(enemy.isBomber) return 'detonate';
  if(kind==='charge') return 'rush';
  if(kind==='runner' || kind==='weave' || kind==='split') return 'pounce';
  if(enemy.isMiniBoss || enemy.typeId==='PanHuEnemy') return 'slam';
  if(enemy.typeId==='LittleEnemy' && player?.forwardSpeed>0 && enemy.z-player.z>ENEMY_ATTACKS.swipe.range) return 'intercept';
  return 'swipe';
}
const isChannel=kind=>kind==='heal' || kind==='summon' || !!ENEMY_ATTACKS[kind]?.channel;
const isRangedAttack=kind=>kind==='spit' || kind==='frost' || !!ENEMY_ATTACKS[kind]?.projectile;
function enemyAwakeDistance(enemy) {
  const kind=attackKind(enemy);
  const {near,far}=ENEMY_ENGAGEMENT;
  // Short-range casters also start closing the gap as soon as the squad is visible.
  return isRangedAttack(kind)?Math.max(near,Math.min(far,ENEMY_ATTACKS[kind].range+2)):near;
}
function attackWarning(kind,distance,pressure) {
  const spec=ENEMY_ATTACKS[kind];
  if(isChannel(kind)) return spec.windup;
  const extra=isRangedAttack(kind)?Math.min(ENEMY_ENGAGEMENT.longShotExtraMax,Math.max(0,distance-ENEMY_ENGAGEMENT.longShotFrom)/ENEMY_ENGAGEMENT.longShotSpeed):0;
  return Math.max(.62,spec.windup*pressure.windup)+extra;
}
export { ENEMY_PRESSURE, ENEMY_ATTACKS, ENEMY_ENGAGEMENT, attackKind, isChannel, isRangedAttack, enemyAwakeDistance, attackWarning };
