const weapon = (id, name, desc, color, emissive, dmg, fireInterval, bulletSpeed, range, spread, extra = {}) => ({
  id, name, desc, color, emissive, dmg, fireInterval, bulletSpeed, range, spread,
  pellets: 1, pierce: 1, splashRadius: 0, slowFactor: 1, slowDuration: 0, ...extra
});

const WEAPONS = Object.fromEntries([
  weapon('PuTongiNanAK', '突击步枪', '均衡连发，稳定输出', '#FFD23F', '#FF9E1B', 10, 0.19, 42, 42, 0.025),
  weapon('NengLiangNanNengLiangQiang', '能量步枪', '高能脉冲弹，射速与伤害兼备', '#0BF8FE', '#00C8FF', 18, 0.17, 50, 50, 0.02),
  weapon('BingNanBingQiang', '极寒冰枪', '命中减速敌人 45%，风筝尸潮利器', '#6EE7FF', '#2D91FF', 15, 0.18, 45, 43, 0.03, { element: 'cold', slowFactor: 0.55, slowDuration: 2.2 }),
  weapon('NengLiangNanHongQiang', '赤炎重炮', '高爆等离子弹，命中造成范围溅射', '#FF4E4E', '#FF2A2A', 30, 0.24, 44, 46, 0.02, { element: 'fire', splashRadius: 1.65 }),
  weapon('NengLiangNanZiQiang', '紫电穿刺枪', '穿透最多 3 个目标的紫色激光束', '#C76DFF', '#9B30FF', 24, 0.2, 58, 58, 0.015, { pierce: 3 }),
  weapon('Gatlin', '加特林机枪', '超高射速双发弹幕，火力倾泻', '#6CFD0F', '#35D600', 11, 0.078, 52, 43, 0.055, { pellets: 2 }),
  weapon('RocketLauncher', '烈焰火箭筒', '超大范围高爆溅射，一键清场尸潮', '#FF7B00', '#FF3B00', 58, 0.34, 38, 42, 0.02, { element: 'fire', splashRadius: 2.65 }),
  weapon('PlasmaRailgun', '量子脉冲炮', '超高速穿透6目标的量子光束', '#00FFCC', '#00C8FF', 42, 0.21, 72, 66, 0.01, { pierce: 6, splashRadius: 0.9 }),
  weapon('TeslaArc', '雷霆电弧枪', '命中后触发 3 重连锁闪电清场', '#4DE8FF', '#00A8FF', 26, 0.22, 58, 46, 0.015, { element: 'electric', chainCount: 3, chainRadius: 3.6, slowFactor: 0.8, slowDuration: 0.9 }),
  weapon('Flamethrower', '地狱喷火器', '扇形三发烈焰爆弹，近中程融化尸潮', '#FF5E1A', '#FF2A00', 18, 0.11, 34, 20, 0.095, { element: 'fire', pellets: 3, splashRadius: 1.35 }),
  weapon('BreachShotgun', '破阵霰弹枪', '五发扇形霰弹，近程击退并削弱护甲', '#FFD18A', '#FFB34D', 48, 0.32, 44, 29, 0.14, { unlock: 75, pellets: 5, armorPierce: 0.15, knockback: 0.35, shotStyle: 'shrapnel' }),
  weapon('SiegeRailgun', '攻城磁轨枪', '重型磁轨弹，贯穿八个目标并穿透六成护甲', '#D3AEFF', '#A573FF', 92, 0.48, 85, 74, 0.008, { unlock: 125, pierce: 8, armorPierce: 0.6, shotStyle: 'rail' }),
  weapon('CryoRepeater', '冰川连发器', '高速双穿冰弹，持续减速成群敌人', '#B5F3FF', '#56D6FF', 22, 0.13, 54, 48, 0.025, { unlock: 175, element: 'cold', pierce: 2, slowFactor: 0.4, slowDuration: 2.4 }),
  weapon('EmberMortar', '熔火迫击炮', '燃烧爆弹覆盖三米范围，并留下持续灼烧', '#FF9A4D', '#FF541F', 68, 0.42, 36, 45, 0.02, { unlock: 225, element: 'fire', splashRadius: 3 }),
  weapon('StormCarbine', '风暴卡宾枪', '快速电弧连射，每发额外连锁四个近邻目标', '#C9ABFF', '#9365FF', 25, 0.16, 60, 53, 0.018, { unlock: 305, element: 'electric', chainCount: 4, chainRadius: 4, slowFactor: 0.75, slowDuration: 0.8 }),
  weapon('ShardCannon', '晶簇裂甲炮', '三束晶簇穿透弹，兼具小范围爆破与破甲', '#80FFE1', '#33DABB', 72, 0.3, 62, 38, 0.085, { unlock: 405, pellets: 3, pierce: 3, splashRadius: 1.2, armorPierce: 0.35, shotStyle: 'shard' })
].map(w => [w.id, w]));

export { WEAPONS };
