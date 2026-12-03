const SUPPORT_ITEMS = {
  energyCell: { name: '能源电池', color: '#BFA1FF', glyph: '⚡', unlock: 9, reward: '技能充能 +40', shape: 'battery', effects: { energy: 40 } },
  reinforcementRadio: { name: '增援电台', color: '#8BE0A4', glyph: '+8', unlock: 13, reward: '+8 名队员', shape: 'radio', effects: { units: 8 } },
  armorPlate: { name: '复合护甲', color: '#74CDFF', glyph: '盾', unlock: 17, reward: '+4 层护盾', shape: 'shield', effects: { shield: 4 } },
  damageChip: { name: '火力芯片', color: '#FFAA83', glyph: '+25%', unlock: 21, reward: '全队伤害 +25%', shape: 'chip', effects: { damage: 0.25 } },
  rapidFireModule: { name: '速射模组', color: '#FFE07C', glyph: '»', unlock: 25, reward: '射速 +25%', shape: 'ammo', effects: { fireRate: 0.25 } },
  droneBeacon: { name: '无人机信标', color: '#6CE7E7', glyph: '机', unlock: 29, reward: '部署无人机，满编时强化火力', shape: 'drone', effects: { drone: true } },
  cryoCapsule: { name: '冰冻胶囊', color: '#AEF2FF', glyph: '❄', unlock: 33, reward: '周围敌人减速 6 秒', shape: 'cryo', effects: { freeze: 6 } },
  supplyCache: { name: '战术补给舱', color: '#FFDB8A', glyph: '补', unlock: 37, reward: '+4 队员 · +2 护盾 · 狂暴 4 秒', shape: 'cache', effects: { units: 4, shield: 2, overdrive: 4 } }
};

export { SUPPORT_ITEMS };
