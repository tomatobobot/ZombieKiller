const BUILD_CARDS = {
  frostCore: { name:'霜冻弹芯', tag:'冰霜', icon:'❄', description:'子弹附带 2 秒减速，为霜电连锁建立冰霜标记', effects:{ modules:['frostCore'] } },
  stormLink: { name:'电弧耦合', tag:'冰雷联动', icon:'ϟ', description:'子弹连锁一个目标；命中受寒目标时引发小范围霜电爆发', effects:{ modules:['stormLink'] } },
  pyroCore: { name:'燃烧弹芯', tag:'燃烧', icon:'♨', description:'子弹持续灼烧目标 2.5 秒，重复命中刷新灼烧', effects:{ modules:['pyroCore'] } },
  fuelCatalyst: { name:'燃料催化', tag:'燃烧联动', icon:'✹', description:'灼烧目标死亡时引爆；火焰引爆油桶的范围和伤害提升', effects:{ modules:['fuelCatalyst'] } },
  droneCore: { name:'蜂群主控', tag:'无人机', icon:'✧', description:'部署一架无人机，无人机伤害额外提升 25%', effects:{ drone:1, modules:['droneCore'] } },
  droneRelay: { name:'蜂群回路', tag:'无人机联动', icon:'⌘', description:'无人机射速提升、弹链追加一个目标，击杀额外充能 3%', effects:{ drone:1, modules:['droneRelay'] } }
};
const BUILD_CORES = ['frostCore','pyroCore','droneCore'];
const BUILD_PAIRS = { frostCore:'stormLink', pyroCore:'fuelCatalyst', droneCore:'droneRelay' };
const FIRE_WEAPONS = new Set(['NengLiangNanHongQiang','RocketLauncher','Flamethrower']);

export { BUILD_CARDS, BUILD_CORES, BUILD_PAIRS, FIRE_WEAPONS };
