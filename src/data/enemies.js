const ENEMIES = {
  LittleEnemy: {
    id: 'LittleEnemy',
    name: '疾行丧尸',
    hp: 58,
    speed: 6.2,
    radius: 0.45,
    scale: 1.0,
    gold: 5,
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
    bodyColor: '#3A1F3D',
    accentColor: '#FF2A55'
  }
};

export { ENEMIES };
