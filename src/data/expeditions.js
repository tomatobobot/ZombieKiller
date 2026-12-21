import { BUILD_CARDS, BUILD_CORES, BUILD_PAIRS, BUILD_EVOLUTIONS } from './builds.js';
// The opening route retains its authored layout; the expedition adds encounters before the final boss.
const ENCOUNTERS = {
  holdout: { name: '连续突围', instruction: '行进中清除三波敌人，清场立即接下一波', duration: 0, timeLimit:8, waveInterval:2.2, waves: 3, color: '#67D8E8' },
  hunt: { name: '精英猎杀', instruction: '行进中击败精英和护卫，错过继续前进', duration: 0, timeLimit:8, waves: 1, color: '#F6B25C' },
  airraid: { name: '空袭穿越', instruction: '沿未标记的车道闪避轰炸；空中滑翔可避开爆炸', duration: 8, waves: 0, color: '#ED837F' }
};

const UPGRADES = {
  marksman: { name: '精准弹药', tag: '火力', icon: '◎', description: '本局伤害 +20%', effects: { damage: 0.2 } },
  rapid: { name: '快速供弹', tag: '射速', icon: '»', description: '本局射速 +15%，最高 260%', effects: { fireRate: 0.15 } },
  armor: { name: '防线重整', tag: '生存', icon: '◇', description: '补充 3 名队员与 3 层护盾', effects: { units: 3, shield: 3 } },
  wingman: { name: '无人机编队', tag: '支援', icon: '✧', description: '增加一架无人机，伤害 +10%', effects: { drone: 1, damage: 0.1 } },
  battery: { name: '轨道电池', tag: '技能', icon: 'ϟ', description: '轨道轰炸充能 +60，补充 2 层护盾', effects: { energy: 60, shield: 2 } },
  recovery: { name: '后勤补给', tag: '补给', icon: '✚', description: '补充 6 名队员，磁铁吸附 15 秒', effects: { units: 6, magnet: 15 } },
  assault: { name: '突击套件', tag: '爆发', icon: '↗', description: '本局伤害 +10%，狂暴火力 10 秒', effects: { damage: 0.1, overdrive: 10 } },
  salvage: { name: '战场回收', tag: '资源', icon: '◈', description: '获得 100 金币，补充 3 层护盾', effects: { gold: 100, shield: 3 } },
  formation: { name: '队伍扩编', tag: '兵力', icon: '▦', description: '补充 8 名队员，本局射速 +5%', effects: { units: 8, fireRate: 0.05 } },
  ...BUILD_CARDS
};

function expeditionChapter(base) {
  const extra = Math.round(base.moveSpeed * 75);
  return { ...base, baseLength: base.length, length: base.length + extra, travelSeconds: (base.length + extra) / base.moveSpeed };
}

function encounterPlan(chapter, seed = chapter.id - 1) {
  const extra = chapter.length - chapter.baseLength;
  const order = seed % 2 ? ['holdout', 'hunt', 'airraid'] : ['holdout', 'airraid', 'hunt'];
  const rotated=order.map((_,index)=>order[(index+Math.floor(seed/2))%order.length]);
  // The glacier teaches lane warnings immediately before the boss uses them.
  if(chapter.id===11) rotated.push(...rotated.splice(rotated.indexOf('airraid'),1));
  return [0.12,0.43,0.74].map((fraction,index) => {
    const kind=rotated[index];
    const ice=chapter.id===11 && kind==='airraid';
    const aimed=kind==='airraid' && (chapter.lanes===2 || [3,4,7,8,12,13].includes(chapter.id));
    return { ...ENCOUNTERS[kind], kind, index, z: chapter.baseLength - 20 + extra * fraction, state: 'pending',
      ...(aimed && {aimed:true,instruction:'红圈锁定后换道，避开连续四次空袭'}),
      ...(ice && {fissures:true,name:'冰桥裂隙',color:'#B8F4FF',instruction:'换到未亮起的车道，避开冻结裂隙'}) };
  });
}

// Six route seeds cover three cores and both specializations of each core.
function automaticUpgrade(chapterId, index, seed = 0, owned = new Set()) {
  const route = ((seed % 6) + 6) % 6;
  if (!owned.size) return BUILD_CORES[route % BUILD_CORES.length];
  for (const id of owned) {
    const pair = BUILD_PAIRS[id];
    if (pair && !owned.has(pair)) return pair;
    const evolutions = BUILD_EVOLUTIONS[id];
    if (evolutions && !evolutions.some(option => owned.has(option))) {
      return evolutions[Math.floor(route / BUILD_CORES.length)];
    }
  }
  // Once the build is complete, grant a regular reward without stacking another core.
  const pools = [['marksman','rapid','assault'],['armor','recovery','formation'],['wingman','battery','salvage']];
  const pool = pools[(chapterId + index + route) % pools.length];
  return pool[(chapterId + index + Math.floor(route / 3)) % pool.length];
}

export { ENCOUNTERS, UPGRADES, expeditionChapter, encounterPlan, automaticUpgrade };
