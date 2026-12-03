const roles = {
  medic: { row: 0, name: '医疗兵', color: '#62E7C5', reward: '+3 队员 · +2 护盾', radio: '这里还有伤员！靠近绿环接应我。', unlock: 1, effects: { units: 3, shield: 2 } },
  engineer: { row: 1, name: '工程师', color: '#FFB75B', reward: '+1 队员 · 无人机支援', radio: '设备还能用！带上我，给你空中火力。', unlock: 1, effects: { units: 1, drone: true } },
  scout: { row: 2, name: '侦察员', color: '#86C9FF', reward: '+2 队员 · 射速 +15% · 充能 +20', radio: '前方路线已确认，靠近蓝环接应。', unlock: 1, effects: { units: 2, fireRate: 0.15, energy: 20 } }
};

// Cell order matches specialists_sheet_v1.png, left to right, top to bottom.
const specialists = [
  ['sniper', '狙击手', '#9DD689', 9, '+2 队员 · 伤害 +25%', '高处目标已锁定，我来补强精准火力。', { units: 2, damage: 0.25 }],
  ['gunner', '重机枪手', '#FF8D8D', 13, '+2 队员 · 射速 +25%', '弹链准备好了，接应后立刻火力压制！', { units: 2, fireRate: 0.25 }],
  ['grenadier', '掷弹兵', '#FFAB6B', 17, '+1 队员 · 呼叫一轮空袭', '已标定轰炸坐标，带我离开这里！', { units: 1, airstrike: true }],
  ['quartermaster', '军需官', '#E7CF93', 21, '+4 队员 · 金币 +120', '补给与预备队都在，别丢下物资。', { units: 4, gold: 120 }],
  ['armorer', '装甲兵', '#8CB8FF', 25, '+2 队员 · +3 护盾', '护甲还有余量，靠近我就能装配。', { units: 2, shield: 3 }],
  ['dronePilot', '无人机飞手', '#6DE6EE', 29, '+1 队员 · 无人机 · 充能 +15', '备用无人机已就位，等你来接应。', { units: 1, drone: true, energy: 15 }],
  ['tankDriver', '坦克驾驶员', '#B6CD81', 33, '+1 队员 · 装甲坦克', '坦克还能开，让主炮为你清路！', { units: 1, tank: true }],
  ['sapper', '工兵', '#FFE07C', 37, '+2 队员 · 铲车支援', '前方障碍交给我，工程车可以推进。', { units: 2, bulldozer: true }],
  ['cryoSpecialist', '冰冻专家', '#ACF0FF', 41, '+2 队员 · 周围敌人减速 6 秒', '低温装置已激活，接应时压制附近尸潮。', { units: 2, freeze: 6 }],
  ['chemist', '生化专家', '#C3F68B', 45, '+3 队员 · +1 护盾 · 磁吸 8 秒', '防化补给已经封装，带上这套回收设备。', { units: 3, shield: 1, magnet: 8 }],
  ['signaler', '通讯员', '#C6A5FF', 49, '+1 队员 · 技能充能 +60', '轨道链路接通了，快来接收充能！', { units: 1, energy: 60 }],
  ['mechanic', '维修师', '#F49E88', 53, '+2 队员 · 无人机 · +1 护盾', '修好的无人机和护盾模块都给你。', { units: 2, drone: true, shield: 1 }],
  ['ranger', '游骑兵', '#9DDFB0', 57, '+3 队员 · 磁吸 15 秒 · 射速 +10%', '沿途物资我来搜集，保持火力推进！', { units: 3, magnet: 15, fireRate: 0.1 }],
  ['captain', '突击队长', '#FFE9A6', 61, '+5 队员 · 伤害 +15% · 狂暴 6 秒', '预备队跟我走，集中火力突围！', { units: 5, damage: 0.15, overdrive: 6 }],
  ['scientist', '能源科学家', '#DFBBFF', 65, '+2 队员 · 充能 +35 · 伤害 +20%', '能源电池稳定了，可以强化全队武器。', { units: 2, energy: 35, damage: 0.2 }]
];
specialists.forEach(([id, name, color, unlock, reward, radio, effects], cell) => {
  roles[id] = { name, color, unlock, reward, radio, effects, row: Math.floor(cell / 5), column: cell % 5, atlas: 'specialists_sheet_v1' };
});

function survivorArt(role) {
  const spec = roles[role];
  return spec.atlas
    ? { asset: spec.atlas, columns: 5, rows: 3, column: spec.column, row: spec.row, frames: 1 }
    : { asset: 'survivors_sheet_v1', columns: 4, rows: 3, column: 0, row: spec.row, frames: 4 };
}

function chapterRoles(chapter) {
  if (chapter.id <= 8) return ['medic', 'engineer', 'scout'];
  const available = Object.keys(roles).filter(id => roles[id].unlock <= chapter.id);
  const count = chapter.id >= 101 ? 5 : chapter.id >= 25 ? 4 : 3;
  const offset = (chapter.id - 9) % available.length;
  // Contiguous rotation guarantees unique roles and a regular appearance for every specialist.
  return Array.from({ length: count }, (_, index) => available[(offset + index) % available.length]);
}

export { roles, survivorArt, chapterRoles };
