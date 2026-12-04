// One shared atlas, indexed left-to-right from the top. Presentation only; combat values stay in builds/expeditions.
const SKILL_VISUALS = {
  frostCore: {cell:0,color:'#8de7ff',summary:'冰霜减速 · 2s'},
  stormLink: {cell:1,color:'#8de7ff',summary:'弹链 +1 · 霜电爆发'},
  absoluteZero: {cell:2,color:'#8de7ff',summary:'爆发范围 +45% · 强减速',cost:'爆发伤害 −20%'},
  thunderhead: {cell:3,color:'#c3a4ff',summary:'爆发伤害 +65%',cost:'同目标触发间隔 1.1s'},
  pyroCore: {cell:4,color:'#ffae6c',summary:'持续灼烧 · 2.5s'},
  fuelCatalyst: {cell:5,color:'#ffae6c',summary:'灼烧击杀 → 连锁爆炸'},
  wildfire: {cell:6,color:'#ffae6c',summary:'引爆范围 +45%',cost:'引爆伤害 −20%'},
  deepEmbers: {cell:7,color:'#ff8c75',summary:'灼烧 +70% · 持续 4s',cost:'引爆范围 −25%'},
  droneCore: {cell:8,color:'#84d6ff',summary:'无人机 +1 · 机伤 +25%'},
  droneRelay: {cell:9,color:'#84d6ff',summary:'无人机 +1 · 射速／弹链 ↑'},
  supplyWing: {cell:10,color:'#8fe2b0',summary:'击杀充能 +8 · 每8杀 +1盾',cost:'无人机伤害 −20%'},
  assaultWing: {cell:11,color:'#ffb36b',summary:'无人机伤害 +60%',cost:'间隔 0.36s · 击杀充能 +1'},
  marksman: {cell:12,color:'#efd68e',summary:'伤害 +20%'},
  rapid: {cell:13,color:'#8ccfff',summary:'射速 +15%'},
  armor: {cell:14,color:'#9bcdff',summary:'队员 +3 · 护盾 +3'},
  wingman: {cell:15,color:'#9bcdff',summary:'无人机 +1 · 伤害 +10%'},
  battery: {cell:16,color:'#ffe28b',summary:'充能 +60 · 护盾 +2'},
  recovery: {cell:17,color:'#93e7b8',summary:'队员 +6 · 磁吸 15s'},
  assault: {cell:18,color:'#ff9b83',summary:'伤害 +10% · 狂暴 10s'},
  salvage: {cell:19,color:'#ffe28b',summary:'金币 +100 · 护盾 +3'},
  formation: {cell:20,color:'#bed59c',summary:'队员 +8 · 射速 +5%'},
  elite: {cell:21,color:'#ffb36b'},
  holdout: {cell:22,color:'#8de7ff'},
  airraid: {cell:23,color:'#ff9b83'}
};

export { SKILL_VISUALS };
