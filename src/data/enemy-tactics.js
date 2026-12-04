const ENEMY_PRESSURE = {
  normal:{slots:2,stagger:.32,windup:1,cooldown:1},
  hard:{slots:3,stagger:.28,windup:.88,cooldown:.86},
  nightmare:{slots:4,stagger:.24,windup:.8,cooldown:.74}
};
const ENEMY_ATTACKS = {
  swipe:{range:4.6,windup:.78,radius:1.35,cooldown:2,squadFraction:.035},
  pounce:{range:22,windup:.9,radius:1.05,cooldown:4.2,dash:.38,squadFraction:.065},
  rush:{range:27,windup:1.05,radius:1.35,cooldown:4.8,dash:.5,squadFraction:.11},
  slam:{range:8.5,windup:1,radius:2.15,cooldown:3.8,squadFraction:.11},
  detonate:{range:7,windup:.95,radius:2.8,cooldown:5,squadFraction:.12},
  spit:{range:48,windup:1.1,radius:1.65,cooldown:3.8,squadFraction:.075},
  frost:{range:48,windup:1.1,radius:1.65,cooldown:3.8,squadFraction:.04},
  heal:{range:46,windup:1.25,radius:10,cooldown:6},
  summon:{range:46,windup:1.25,radius:3,cooldown:7}
};
function attackKind(enemy) {
  if(enemy.isBoss) return null;
  const kind=enemy.spec.ability;
  if(['spit','frost','heal','summon'].includes(kind)) return kind;
  if(enemy.isBomber) return 'detonate';
  if(kind==='charge') return 'rush';
  if(kind==='runner' || kind==='weave') return 'pounce';
  if(enemy.isMiniBoss || enemy.typeId==='PanHuEnemy') return 'slam';
  return 'swipe';
}
const isChannel=kind=>kind==='heal' || kind==='summon';
export { ENEMY_PRESSURE, ENEMY_ATTACKS, attackKind, isChannel };
