// Twelve combat roles, registered against original four-frame generated sheets.
const catalog = [
  ['CleaverEnemy','刃爪屠夫',180,5.5,.61,26,25,'#E7948B','cleave','接近后蓄力挥斩，保持侧向移动',2.2,2],
  ['BastionEnemy','铁壁巨尸',390,2.9,.8,39,32,'#92AFC6','bastion','厚重护甲与重击，集中破甲火力优先击破',2.65,3],
  ['LancerEnemy','骨矛突击者',155,6,.49,27,60,'#D9C492','lunge','窄线长距离突刺，预警后不再追踪',2.15,2],
  ['HailEnemy','冰雹投掷者',205,3.8,.62,30,100,'#A8EDFF','hail','冰雹落点留下寒霜区，命中降低射速',2.3,2],
  ['VenomEnemy','剧毒伏击者',175,5,.55,29,125,'#B0DA68','venom','投掷小范围剧毒，毒区持续更久',2.1,2],
  ['ArcSentinelEnemy','电弧哨卫',225,4,.61,32,175,'#BE9DFF','arc','电弧命中延长闪避冷却，护盾可阻挡',2.25,2],
  ['ReaperEnemy','收割者',295,4.7,.69,36,215,'#DB7E96','reap','前方大范围镰刃重击，蓄力较长',2.5,3],
  ['SaboteurEnemy','破械潜袭者',185,5.3,.53,31,265,'#F0A461','sabotage','磁爆命中削减正在持续的狂暴时间',2.1,2],
  ['WarDrummerEnemy','战鼓狂徒',260,3.6,.68,35,305,'#E4BE6B','rally','可打断战鼓，使附近同伴短暂加速',2.35,2],
  ['PurifierEnemy','腐疫净化师',230,3.5,.58,36,365,'#C0EB87','purify','引导净化附近同伴的减速灼烧并少量治疗',2.25,2],
  ['VoltRunnerEnemy','闪电掠食者',165,7.3,.47,30,415,'#88CDFF','voltRush','长预警后的高速掠袭，侧移避开锁定路线',2.1,2],
  ['GravityTrapperEnemy','引力缚网者',255,3.6,.62,39,465,'#C4A2F2','gravityTrap','引力场轻微牵引横向目标位置，及时离开残留能量',2.3,2]
];
const EXPANDED_ENEMIES=Object.fromEntries(catalog.map(([id,name,hp,speed,radius,gold,unlock,accentColor,ability,description,spriteH,contactDamage],index)=>{
  const row=index%6,key=index<6?'zombie_variants_v3':'zombie_variants_v4';
  return [id,{id,name,hp,speed,radius,gold,unlock,accentColor,ability,description,spriteH,contactDamage,
    variant:true,reinforcement:true,generation:3,bodyColor:accentColor,scale:1,
    ...(id==='BastionEnemy'?{armorFraction:.55}:{}),
    atlas:{key,columns:4,rows:6,column:0,row,frames:4,aspect:1,sourceSize:[1024,1536],
      frameRects:Array.from({length:4},(_,column)=>[column*256,row*256,256,256])}}];
}));
export {EXPANDED_ENEMIES};
