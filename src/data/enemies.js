import {EXPANDED_ENEMIES} from './enemy-expansion.js';
import {ENDGAME_ENEMIES} from './endgame-enemies.js';

const ENEMIES = {
  LittleEnemy: {
    id: 'LittleEnemy',
    name: '疾行丧尸',
    hp: 58,
    speed: 6.2,
    radius: 0.45,
    scale: 1.0,
    gold: 5,
    contactDamage: 1,
    bodyColor: '#4B8B6B',
    accentColor: '#FF4E4E'
  },
  BomberEnemy: {
    id: 'BomberEnemy',
    name: '自爆毒尸',
    hp: 92,
    speed: 7.3,
    radius: 0.52,
    scale: 1.08,
    gold: 12,
    contactDamage: 2,
    volatile: true,
    bodyColor: '#FF7B00',
    accentColor: '#A6FF00'
  },
  PanHuEnemy: {
    id: 'PanHuEnemy',
    name: '重甲狂尸',
    hp: 290,
    speed: 3.9,
    radius: 0.72,
    scale: 1.38,
    gold: 16,
    contactDamage: 3,
    bodyColor: '#5B4E7A',
    accentColor: '#FF9E2C'
  },
  BOSSEnemy: {
    id: 'BOSSEnemy',
    name: '大桥巨擘 BOSS',
    hp: 9500,
    speed: 2.05,
    radius: 1.65,
    scale: 2.65,
    gold: 200,
    contactDamage: 3,
    bodyColor: '#3A1F3D',
    accentColor: '#FF2A55'
  }
};

const variants = [
  ['RunnerEnemy', '狂奔感染者', 52, 8.5, 0.42, 8, 1, '#EC6C69', 'runner', '近距离加速扑击，优先清理快怪', 1.8],
  ['ShieldEnemy', '盾卫丧尸', 240, 3.5, 0.68, 20, 2, '#6FADDF', 'shield', '护甲吸收部分伤害，持续射击可破甲', 2.2],
  ['SpitterEnemy', '腐蚀喷吐者', 112, 3.8, 0.56, 16, 3, '#A4DB55', 'spit', '远程抛射毒液，观察弹道横移躲避', 2.05],
  ['ChargerEnemy', '攻城蛮尸', 250, 4.6, 0.72, 24, 4, '#FFA259', 'charge', '蓄力后沿固定方向冲锋，横移躲开', 2.45],
  ['PlagueMedicEnemy', '疫病巫医', 160, 3.4, 0.53, 22, 6, '#CB87EA', 'heal', '周期治疗附近同伴，优先击杀', 2.05],
  ['SummonerEnemy', '尸群唤者', 180, 3.2, 0.55, 25, 8, '#D57C8B', 'summon', '引导召唤感染者，击杀可打断', 2.2],
  ['FrostEnemy', '霜蚀行者', 150, 4.1, 0.58, 19, 11, '#95E7FF', 'frost', '冰弹命中会短暂降低射速，横移避开飞弹', 2.1],
  ['StalkerEnemy', '潜行猎手', 96, 6.8, 0.44, 15, 14, '#79C5BF', 'weave', '蛇形接近，范围武器更有效', 1.85]
];
variants.forEach(([id, name, hp, speed, radius, gold, unlock, accentColor, ability, description, spriteH], cell) => {
  ENEMIES[id] = {
    id, name, hp, speed, radius, gold, unlock, accentColor, ability, description, spriteH,
    variant: true, bodyColor: accentColor, scale: 1,
    atlas: { key: 'zombie_variants_v1', columns: 8, rows: 4, column: cell % 2 * 4, row: Math.floor(cell / 2), frames: 4, aspect: 1 },
    contactDamage: ability === 'charge' || ability === 'shield' ? 3 : 1
  };
});

const reinforcements = [
  ['EmberEnemy','燃烬喷射者',168,3.9,.6,23,21,'#FF9A4E','ember','火弹锁定落点，命中后留下短暂燃烧区',2.15,2],
  ['MortarEnemy','攻城炮尸',310,3.1,.76,32,45,'#E9B375','mortar','延迟炮击范围更大，观察抛物线横移躲避',2.5,3],
  ['LeechEnemy','嗜血寄生者',195,5.2,.56,28,85,'#ED7794','leech','寄生弹实际造成减员后恢复自身生命',2.15,2],
  ['DisruptorEnemy','电磁干扰者',205,4,.58,29,145,'#A79DFF','disrupt','干扰弹命中会削减技能充能，护盾可阻挡',2.2,2],
  ['AegisEnemy','护盾祭司',265,3.5,.63,36,245,'#8CCEFF','ward','引导后为附近同伴补充护甲，击杀可打断',2.4,2],
  ['SplitterEnemy','裂殖母体',285,4.8,.7,34,345,'#BBD96C','split','扑击接近，遭武器击杀后裂出两只小型快怪',2.25,3]
];
reinforcements.forEach(([id,name,hp,speed,radius,gold,unlock,accentColor,ability,description,spriteH,contactDamage],row)=>{
  // Register complete source silhouettes; the generated poses cross a few nominal row boundaries.
  const y=[0,252,509,755,1008,1278][row],height=[252,258,246,253,270,258][row];
  ENEMIES[id]={id,name,hp,speed,radius,gold,unlock,accentColor,ability,description,spriteH,contactDamage,
    variant:true,reinforcement:true,bodyColor:accentColor,scale:1,
    atlas:{key:'zombie_variants_v2',columns:4,rows:6,column:0,row,frames:4,aspect:256/height,
      sourceSize:[1024,1536],frameRects:Array.from({length:4},(_,column)=>[column*256,y,256,height])}};
});

Object.assign(ENEMIES,EXPANDED_ENEMIES,ENDGAME_ENEMIES);

function availableEnemyVariants(chapterId) {
  return Object.values(ENEMIES).filter(spec=>spec.variant && spec.unlock<=chapterId && (!spec.through || chapterId<=spec.through));
}

function enemySheetKey(typeId) {
  return ENEMIES[typeId]?.atlas?.key || (typeId==='BOSSEnemy'?'zombie_boss_sheet':
    typeId==='BomberEnemy'?'zombie_bomber_sheet_v1':typeId==='PanHuEnemy'?'zombie_brute_sheet':'zombie_normal_sheet');
}

export { ENEMIES,availableEnemyVariants,enemySheetKey };
