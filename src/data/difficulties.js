const DIFFICULTIES = {
  normal: {
    id: 'normal',
    name: '普通',
    color: '#6CFD0F',
    hpMult: 1.0,
    speedMult: 1.0,
    countMult: 1.0,
    bossHpMult: 1.0,
    propHpMult: 1.0,
    goldMult: 1.0,
    summonInterval: 3.8
  },
  hard: {
    id: 'hard',
    name: '困难',
    color: '#FF9E1B',
    hpMult: 1.45,
    speedMult: 1.12,
    countMult: 1.25,
    bossHpMult: 1.5,
    propHpMult: 1.25,
    goldMult: 1.5,
    summonInterval: 3.0
  },
  nightmare: {
    id: 'nightmare',
    name: '噩梦',
    color: '#FF2A55',
    hpMult: 2.0,
    speedMult: 1.24,
    countMult: 1.5,
    bossHpMult: 2.15,
    propHpMult: 1.5,
    goldMult: 2.2,
    summonInterval: 2.3
  }
};

export { DIFFICULTIES };
