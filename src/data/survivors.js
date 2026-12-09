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

const veterans = [
  ['combatSurgeon','战地外科医','#8FE9DA',75,'+4 队员 · +2 护盾 · 充能 +15',{units:4,shield:2,energy:15}],
  ['shieldGuardian','防暴卫士','#89B6E8',95,'+2 队员 · +5 护盾',{units:2,shield:5}],
  ['demolitionist','破阵专家','#FFAE6E',115,'+2 队员 · 破阵霰弹枪 · 狂暴 4 秒',{units:2,weapon:'BreachShotgun',overdrive:4}],
  ['railResearcher','磁轨研究员','#CCA9FF',145,'+1 队员 · 攻城磁轨枪 · 伤害 +15%',{units:1,weapon:'SiegeRailgun',damage:.15}],
  ['iceRanger','冰川猎手','#9CEAFF',185,'+2 队员 · 冰川连发器 · 冻结压制 4 秒',{units:2,weapon:'CryoRepeater',freeze:4}],
  ['fireCommando','烈焰突击手','#FF9B62',235,'+2 队员 · 熔火迫击炮',{units:2,weapon:'EmberMortar'}],
  ['arcTechnician','电弧技师','#BCA0FF',315,'+2 队员 · 风暴卡宾枪 · 充能 +25',{units:2,weapon:'StormCarbine',energy:25}],
  ['droneCommander','蜂群指挥官','#8CD4FF',355,'+1 队员 · 无人机 · 无人机伤害 +35% · +2 护盾',{units:1,drone:true,droneDamage:.35,shield:2}],
  ['scavenger','荒野拾荒者','#DEC18D',395,'+4 队员 · 磁吸 20 秒 · 金币 +180',{units:4,magnet:20,gold:180}],
  ['veteranCommander','远征老兵','#FFE59A',445,'+3 队员 · 晶簇裂甲炮 · 伤害 +15%',{units:3,weapon:'ShardCannon',damage:.15}]
];
veterans.forEach(([id,name,color,unlock,reward,effects],cell)=>{
  roles[id]={name,color,unlock,reward,effects,radio:'装备就绪，接应后立即支援。',
    atlas:'specialists_sheet_v2',row:Math.floor(cell/5),column:cell%5,atlasRows:2,aspect:1536/5/512};
});

// Sole position measured from the bottom of each source cell at full opacity.
const specialistGround=[.04,.037,.034,.034,.009,.05,.046,.043,.04,.034,.037,.031,.037,.034,.034];
const rescueGround=[.039,.033,.025];

function survivorArt(role) {
  const spec = roles[role];
  if(!spec.atlas) return {
    asset:'survivors_sheet_v1',columns:4,rows:3,column:0,row:spec.row,frames:4,groundMargin:rescueGround[spec.row]
  };
  return {
    asset:spec.atlas,columns:5,rows:spec.atlasRows || 3,column:spec.column,row:spec.row,frames:1,aspect:spec.aspect || 1,
    groundMargin:spec.atlasRows===2?.03:specialistGround[spec.row*5+spec.column]
  };
}

function chapterRoles(chapter) {
  if (chapter.id <= 8) return ['medic', 'engineer', 'scout'];
  const available = Object.keys(roles).filter(id => roles[id].unlock <= chapter.id);
  const count = chapter.id >= 101 ? 5 : chapter.id >= 25 ? 4 : 3;
  const offset = (chapter.id - 9) % available.length;
  // Contiguous rotation guarantees unique roles and a regular appearance for every specialist.
  const roster=Array.from({ length: count }, (_, index) => available[(offset + index) % available.length]);
  const debut=Object.keys(roles).find(id=>roles[id].atlasRows===2 && roles[id].unlock===chapter.id);
  if(debut && !roster.includes(debut)) roster[0]=debut;
  return roster;
}

export { roles, survivorArt, chapterRoles };
