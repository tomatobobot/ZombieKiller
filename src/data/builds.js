import { WEAPONS } from './weapons.js';

const BUILD_CARDS = {
  frostCore: { name:'霜冻弹芯', tag:'冰霜', icon:'❄', description:'子弹附带 2 秒减速，为霜电连锁建立冰霜标记', effects:{ modules:['frostCore'] } },
  stormLink: { name:'电弧耦合', tag:'冰雷联动', icon:'ϟ', description:'子弹连锁一个目标；命中受寒目标时引发小范围霜电爆发', effects:{ modules:['stormLink'] } },
  pyroCore: { name:'燃烧弹芯', tag:'燃烧', icon:'♨', description:'子弹持续灼烧目标 2.5 秒，重复命中刷新灼烧', effects:{ modules:['pyroCore'] } },
  fuelCatalyst: { name:'燃料催化', tag:'燃烧联动', icon:'✹', description:'灼烧目标死亡时引爆；火焰引爆油桶的范围和伤害提升', effects:{ modules:['fuelCatalyst'] } },
  droneCore: { name:'蜂群主控', tag:'无人机', icon:'✧', description:'部署一架无人机，无人机伤害额外提升 25%', effects:{ drone:1, modules:['droneCore'] } },
  droneRelay: { name:'蜂群回路', tag:'无人机联动', icon:'⌘', description:'无人机射速提升、弹链追加一个目标，击杀额外充能 3%', effects:{ drone:1, modules:['droneRelay'] } },
  absoluteZero: { name:'绝对零度', tag:'冰雷 · 控场', icon:'❄', requires:'stormLink', group:'frost', description:'霜电爆发范围 +45%，减速增强；爆发伤害 -20%', effects:{modules:['absoluteZero']} },
  thunderhead: { name:'雷暴过载', tag:'冰雷 · 爆发', icon:'ϟ', requires:'stormLink', group:'frost', description:'霜电爆发伤害 +65%；同一目标触发间隔增至 1.1 秒', effects:{modules:['thunderhead']} },
  wildfire: { name:'燎原连爆', tag:'燃烧 · 范围', icon:'✹', requires:'fuelCatalyst', group:'fire', description:'燃烧死亡引爆范围 +45%；引爆伤害 -20%', effects:{modules:['wildfire']} },
  deepEmbers: { name:'深燃余烬', tag:'燃烧 · 灼烧', icon:'♨', requires:'fuelCatalyst', group:'fire', description:'灼烧伤害 +70%，持续 4 秒；死亡引爆范围 -25%', effects:{modules:['deepEmbers']} },
  supplyWing: { name:'补给蜂群', tag:'无人机 · 后勤', icon:'✚', requires:'droneRelay', group:'drone', description:'无人机击杀额外充能提升至 8%，每 8 杀补 1 盾；无人机伤害 -20%', effects:{modules:['supplyWing']} },
  assaultWing: { name:'强袭蜂群', tag:'无人机 · 火力', icon:'↗', requires:'droneRelay', group:'drone', description:'无人机伤害 +60%；射击间隔增至 0.36 秒，击杀额外充能降至 1%', effects:{modules:['assaultWing']} }

};
const BUILD_CORES = ['frostCore','pyroCore','droneCore'];
const BUILD_PAIRS = { frostCore:'stormLink', pyroCore:'fuelCatalyst', droneCore:'droneRelay' };
const BUILD_EVOLUTIONS = { stormLink:['absoluteZero','thunderhead'], fuelCatalyst:['wildfire','deepEmbers'], droneRelay:['supplyWing','assaultWing'] };
const FIRE_WEAPONS = new Set(Object.values(WEAPONS).filter(weapon=>weapon.element==='fire').map(weapon=>weapon.id));

export { BUILD_CARDS, BUILD_CORES, BUILD_PAIRS, BUILD_EVOLUTIONS, FIRE_WEAPONS };
