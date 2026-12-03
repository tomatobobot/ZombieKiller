(function (global) {
  'use strict';

  const DLY = (global.DLY = global.DLY || {});

  DLY.CONFIG = {
    COLORS: {
      BLUE: '#2D91FF',
      RED: '#FF4E4E',
      GREEN: '#6CFD0F',
      CYAN: '#0BF8FE',
      GOLD: '#FFD23F',
      PURPLE: '#B85CFF',
      ICE: '#6EE7FF',
      ORANGE: '#FF8A2B'
    },

    MAX_VISUAL_UNITS: 28,
    MAX_LOGICAL_UNITS: 180,
    TOTAL_CHAPTERS: 50,
    STORAGE_KEY: 'dly_minigame_1022_save_v1',

    DIFFICULTIES: {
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
    },

    WEAPONS: {
      PuTongiNanAK: {
        id: 'PuTongiNanAK',
        name: '突击步枪',
        desc: '均衡连发，稳定输出',
        roleType: 'CommonRole',
        bulletType: 'Bullet1',
        color: '#FFD23F',
        emissive: '#FF9E1B',
        dmg: 10,
        fireInterval: 0.19,
        bulletSpeed: 42,
        spread: 0.025,
        pellets: 1,
        pierce: 1,
        splashRadius: 0,
        slowFactor: 1,
        slowDuration: 0
      },
      NengLiangNanNengLiangQiang: {
        id: 'NengLiangNanNengLiangQiang',
        name: '能量步枪',
        desc: '高能脉冲弹，射速与伤害兼备',
        roleType: 'EnergyRole',
        bulletType: 'Bullet2',
        color: '#0BF8FE',
        emissive: '#00C8FF',
        dmg: 18,
        fireInterval: 0.17,
        bulletSpeed: 50,
        spread: 0.02,
        pellets: 1,
        pierce: 1,
        splashRadius: 0,
        slowFactor: 1,
        slowDuration: 0
      },
      BingNanBingQiang: {
        id: 'BingNanBingQiang',
        name: '极寒冰枪',
        desc: '命中减速敌人 45%，风筝尸潮利器',
        roleType: 'BingNan',
        bulletType: 'Bullet3',
        color: '#6EE7FF',
        emissive: '#2D91FF',
        dmg: 15,
        fireInterval: 0.18,
        bulletSpeed: 45,
        spread: 0.03,
        pellets: 1,
        pierce: 1,
        splashRadius: 0,
        slowFactor: 0.55,
        slowDuration: 2.2
      },
      NengLiangNanHongQiang: {
        id: 'NengLiangNanHongQiang',
        name: '赤炎重炮',
        desc: '高爆等离子弹，命中造成范围溅射',
        roleType: 'EnergyRole',
        bulletType: 'Bullet4',
        color: '#FF4E4E',
        emissive: '#FF2A2A',
        dmg: 30,
        fireInterval: 0.24,
        bulletSpeed: 44,
        spread: 0.02,
        pellets: 1,
        pierce: 1,
        splashRadius: 1.65,
        slowFactor: 1,
        slowDuration: 0
      },
      NengLiangNanZiQiang: {
        id: 'NengLiangNanZiQiang',
        name: '紫电穿刺枪',
        desc: '穿透最多 3 个目标的紫色激光束',
        roleType: 'EnergyRole',
        bulletType: 'Bullet5',
        color: '#C76DFF',
        emissive: '#9B30FF',
        dmg: 24,
        fireInterval: 0.2,
        bulletSpeed: 58,
        spread: 0.015,
        pellets: 1,
        pierce: 3,
        splashRadius: 0,
        slowFactor: 1,
        slowDuration: 0
      },
      Gatlin: {
        id: 'Gatlin',
        name: '加特林机枪',
        desc: '超高射速双发弹幕，火力倾泻',
        roleType: 'EnergyRole',
        bulletType: 'Bullet6',
        color: '#6CFD0F',
        emissive: '#35D600',
        dmg: 11,
        fireInterval: 0.078,
        bulletSpeed: 52,
        spread: 0.055,
        pellets: 2,
        pierce: 1,
        splashRadius: 0,
        slowFactor: 1,
        slowDuration: 0
      },
      RocketLauncher: {
        id: 'RocketLauncher',
        name: '烈焰火箭筒',
        desc: '超大范围高爆溅射，一键清场尸潮',
        roleType: 'EnergyRole',
        bulletType: 'Bullet7',
        color: '#FF7B00',
        emissive: '#FF3B00',
        dmg: 58,
        fireInterval: 0.34,
        bulletSpeed: 38,
        spread: 0.02,
        pellets: 1,
        pierce: 1,
        splashRadius: 2.65,
        slowFactor: 1,
        slowDuration: 0
      },
      PlasmaRailgun: {
        id: 'PlasmaRailgun',
        name: '量子脉冲炮',
        desc: '超高速穿透6目标的量子光束',
        roleType: 'EnergyRole',
        bulletType: 'Bullet8',
        color: '#00FFCC',
        emissive: '#00C8FF',
        dmg: 42,
        fireInterval: 0.21,
        bulletSpeed: 72,
        spread: 0.01,
        pellets: 1,
        pierce: 6,
        splashRadius: 0.9,
        slowFactor: 1,
        slowDuration: 0
      }
    },

    ENEMIES: {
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
    },

    CHAPTERS: [
      {
        id: 1,
        mode: 'GPFourRoad',
        modeLabel: 'GPFourRoad',
        name: '第 1 关 · 四路大桥',
        desc: '',
        tags: [],
        lanes: 4,
        roadWidth: 11.2,
        length: 440,
        moveSpeed: 10.2,
        startUnits: 2,
        bossHp: 9500,
        skyTop: '#163561',
        skyBottom: '#7BB6E8',
        fogColor: '#4E82B4'
      },
      {
        id: 2,
        mode: 'GP2000',
        modeLabel: 'GP2000',
        name: '第 2 关 · 双门肉鸽',
        desc: '',
        tags: [],
        lanes: 2,
        roadWidth: 8.6,
        length: 460,
        moveSpeed: 10.8,
        startUnits: 3,
        bossHp: 13500,
        skyTop: '#24184E',
        skyBottom: '#8C62B8',
        fogColor: '#5E428A'
      },
      {
        id: 3,
        mode: 'GP1004',
        modeLabel: 'GP1004',
        name: '第 3 关 · 破冰坦克',
        desc: '',
        tags: [],
        lanes: 4,
        roadWidth: 11.2,
        length: 480,
        moveSpeed: 10.4,
        startUnits: 3,
        bossHp: 18000,
        skyTop: '#103B4A',
        skyBottom: '#65C5D8',
        fogColor: '#3E8E9E'
      },
      {
        id: 4,
        mode: 'GP2003',
        modeLabel: 'GP2003',
        name: '第 4 关 · 滑翔突围',
        desc: '',
        tags: [],
        lanes: 3,
        roadWidth: 9.6,
        length: 520,
        moveSpeed: 11.6,
        startUnits: 4,
        bossHp: 24000,
        skyTop: '#3B1E1A',
        skyBottom: '#E0864B',
        fogColor: '#8E4D36'
      },
      {
        id: 5,
        mode: 'GPNeon',
        modeLabel: 'GPNeon',
        name: '第 5 关 · 霓虹夜桥',
        desc: '',
        tags: [],
        lanes: 4,
        roadWidth: 11.2,
        length: 540,
        moveSpeed: 10.6,
        startUnits: 4,
        bossHp: 30000,
        skyTop: '#0B102E',
        skyBottom: '#4C2885',
        fogColor: '#2E1C5B'
      },
      {
        id: 6,
        mode: 'GPLava',
        modeLabel: 'GPLava',
        name: '第 6 关 · 熔岩铁桥',
        desc: '',
        tags: [],
        lanes: 3,
        roadWidth: 9.8,
        length: 580,
        moveSpeed: 11.0,
        startUnits: 4,
        bossHp: 38000,
        skyTop: '#2E0B0E',
        skyBottom: '#D6552A',
        fogColor: '#7A281A'
      },
      {
        id: 7,
        mode: 'GPIce',
        modeLabel: 'GPIce',
        name: '第 7 关 · 极地冰桥',
        desc: '',
        tags: [],
        lanes: 4,
        roadWidth: 11.2,
        length: 620,
        moveSpeed: 10.8,
        startUnits: 5,
        bossHp: 48000,
        skyTop: '#071F33',
        skyBottom: '#7AD8F7',
        fogColor: '#367EA3'
      },
      {
        id: 8,
        mode: 'GPFinal',
        modeLabel: 'GPFinal',
        name: '第 8 关 · 末日终战',
        desc: '',
        tags: [],
        lanes: 4,
        roadWidth: 11.6,
        length: 680,
        moveSpeed: 11.6,
        startUnits: 5,
        bossHp: 62000,
        skyTop: '#1C0922',
        skyBottom: '#E65C32',
        fogColor: '#692233'
      }
    ]
  };

  // 自动拓展第 9~50 关递进战役地图
  const CHAPTER_THEMES = [
    { mode: 'GPFourRoad', title: '海港大桥', lanes: 4, roadWidth: 11.2, skyTop: '#163561', skyBottom: '#7BB6E8', fogColor: '#4E82B4' },
    { mode: 'GP2000', title: '双门肉鸽', lanes: 2, roadWidth: 8.6, skyTop: '#24184E', skyBottom: '#8C62B8', fogColor: '#5E428A' },
    { mode: 'GP1004', title: '破冰坦克', lanes: 4, roadWidth: 11.2, skyTop: '#103B4A', skyBottom: '#65C5D8', fogColor: '#3E8E9E' },
    { mode: 'GP2003', title: '滑翔突围', lanes: 3, roadWidth: 9.6, skyTop: '#3B1E1A', skyBottom: '#E0864B', fogColor: '#8E4D36' },
    { mode: 'GPNeon', title: '霓虹夜桥', lanes: 4, roadWidth: 11.2, skyTop: '#0B102E', skyBottom: '#4C2885', fogColor: '#2E1C5B' },
    { mode: 'GPLava', title: '熔岩铁桥', lanes: 3, roadWidth: 9.8, skyTop: '#2E0B0E', skyBottom: '#D6552A', fogColor: '#7A281A' },
    { mode: 'GPIce', title: '极地冰桥', lanes: 4, roadWidth: 11.2, skyTop: '#071F33', skyBottom: '#7AD8F7', fogColor: '#367EA3' },
    { mode: 'GPFinal', title: '末日终战', lanes: 4, roadWidth: 11.6, skyTop: '#1C0922', skyBottom: '#E65C32', fogColor: '#692233' }
  ];

  for (let id = 9; id <= DLY.CONFIG.TOTAL_CHAPTERS; id++) {
    const t = CHAPTER_THEMES[(id - 1) % CHAPTER_THEMES.length];
    const isMilestone = id % 10 === 0;
    const baseLen = Math.min(820, 440 + Math.floor((id - 1) * 7.8)) + (isMilestone ? 40 : 0);
    const moveSpeed = Number((9.8 + Math.min(3.6, (id - 1) * 0.075)).toFixed(2));
    const startUnits = id < 10 ? 4 : id < 20 ? 5 : id < 35 ? 6 : 7;
    const bossHp = Math.round((9500 + (id - 1) * 3200 + Math.pow(id - 1, 1.92) * 72) * (isMilestone ? 1.25 : 1.0));
    const hpScale = Number((1.15 + (id - 1) * 0.16).toFixed(2));

    DLY.CONFIG.CHAPTERS.push({
      id,
      mode: t.mode,
      modeLabel: t.mode,
      name: `第 ${id} 关 · ${t.title}${isMilestone ? '【首领要塞】' : ''}`,
      desc: '',
      tags: [],
      lanes: t.lanes,
      roadWidth: t.roadWidth,
      length: baseLen,
      moveSpeed,
      startUnits,
      bossHp,
      hpScale,
      skyTop: t.skyTop,
      skyBottom: t.skyBottom,
      fogColor: t.fogColor
    });
  }
})(window);
