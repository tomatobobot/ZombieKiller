const BOSS_THEMES = {
  storm_coast:{name:'风暴驭潮者',color:'#A5D8DF',attacks:['风墙横扫','高压放电'],patterns:['stormfront','powerline']},
  overgrown_city:{name:'蔓城母巢',color:'#C2D692',attacks:['缠根穿刺','孢潮喷涌'],patterns:['roots','sporeburst']},
  crystal_cavern:{name:'晶脉共鸣体',color:'#B8B3EF',attacks:['晶锥落雨','共振断层'],patterns:['crystalVolley','resonance']},
  mirror_reservoir:{name:'水闸守卫',color:'#A9DCD6',attacks:['闸门浪涌','回流陷阱'],patterns:['stormfront','gravity']},
  redrock_quarry:{name:'矿场破碎者',color:'#EEAF7D',attacks:['矿坑落石','采场震波'],patterns:['rockfall','sandquake']},
  blacksand_shipyard:{name:'船坞监工',color:'#BCD5E6',attacks:['高压吊缆','船坞重炮'],patterns:['powerline','meteor']},
  rainforest_citadel:{name:'石城守墓者',color:'#C6DFA1',attacks:['石阶根刺','孢毒池'],patterns:['roots','poison']},
  harbor: { name:'锈潮舰长', art:'boss_harbor_sheet_v1', color:'#FF8D4D', attacks:['舰炮齐射','锚链横扫'] },
  arctic_glacier: { name:'霜脊巨擘', art:'boss_glacier_sheet_v1', color:'#92E7FF', attacks:['冰脊冲锋','冻土裂隙'] },
  glacier_bastion:{name:'冰垒镇守者',color:'#BAEEFF',attacks:['冰棱齐落','峡谷共振'],patterns:['crystalVolley','resonance']},
  sunset_canyon:{name:'裂谷撼地者',color:'#E7AD83',attacks:['锁定落石','半幅山崩'],patterns:['rockfall','landslide']},
  desert_ruins:{name:'沙海破城者',color:'#E9CC85',attacks:['掩体风暴','崩塌震波'],patterns:['sandblast','sandquake']},
  neon_cyber:{name:'棱镜裁决者',color:'#DF8DFF',attacks:['双轨激光','交错脉冲'],patterns:['laser','pulse']},
  lava_foundry:{name:'熔核监工',color:'#FF9857',attacks:['岩浆喷发','迁移安全区'],patterns:['eruption','lavafield']},
  toxic_swamp:{name:'疫沼寄生王',color:'#B0DE75',attacks:['腐蚀毒池','汲取导管'],patterns:['poison','drain']},
  orbital_deck:{name:'轨道执刑者',color:'#A2BAFF',attacks:['陨星锁定','引力陷阱'],patterns:['meteor','gravity']},
  orbital_blockade:{name:'封锁指挥官',color:'#FFBE87',attacks:['封锁射线','引力陷阱'],patterns:['laser','gravity']}
};
// Leave room for the staggered second shot in the enraged volley, and
// finish residual fields before the next weapon releases.
const BOSS_COMBAT={range:84,opening:.05,windup:.42,recovery:.32,weaponRecovery:.18,projectileSpeed:132,
  minFlight:.35,maxFlight:.85,shotDelay:.1,skillWindup:1.05,
  fieldTick:.75,fieldLife:1.1,poisonLife:1.65,fissureLife:1.9,
  enragedRecovery:.1,enragedWeaponRecovery:.02,fieldWindupOverlap:.34,
  arenaEntry:13.5,standOff:11.5,settleRate:1.4};
const BOSS_DAMAGE={
  weapon:{base:.08,full:.12,shields:2},
  skill:{base:.11,full:.16,shields:3},
  field:{base:.055,full:.075,shields:1},
  enragedMultiplier:1.1
};
// Reuse the generated skill atlas, with a different weapon family for each theme.
const BOSS_WEAPONS={
  mirror_reservoir:{name:'水压弹',kind:'gravityTrap',cell:7,color:'#A9DCD6'},
  redrock_quarry:{name:'碎矿炮',kind:'mortar',cell:2,color:'#EEAF7D'},
  blacksand_shipyard:{name:'船坞电弧',kind:'arc',cell:8,color:'#BCD5E6'},
  rainforest_citadel:{name:'孢藤弹',kind:'spit',cell:9,color:'#C6DFA1'},
  harbor:{name:'舰炮榴弹',kind:'mortar',cell:0,color:'#FFD09A'},
  arctic_glacier:{name:'冰矛投射',kind:'frost',cell:1,color:'#A8EEFF'},
  glacier_bastion:{name:'冻锋炮',kind:'hail',cell:1,color:'#BAEEFF'},
  sunset_canyon:{name:'碎岩投射',kind:'mortar',cell:2,color:'#E5B48A'},
  desert_ruins:{name:'破城炮',kind:'mortar',cell:3,color:'#EBCF91'},
  neon_cyber:{name:'脉冲炮',kind:'arc',cell:4,color:'#DE9DFF'},
  lava_foundry:{name:'熔火弹',kind:'ember',cell:5,color:'#FF9857'},
  toxic_swamp:{name:'腐蚀毒弹',kind:'venom',cell:6,color:'#B0DE75'},
  orbital_deck:{name:'引力炮',kind:'gravityTrap',cell:7,color:'#A2BAFF'},
  orbital_blockade:{name:'轨道磁轨炮',kind:'arc',cell:7,color:'#FFBE87'},
  storm_coast:{name:'高压电弧',kind:'arc',cell:8,color:'#A5D8DF'},
  overgrown_city:{name:'孢子投射',kind:'spit',cell:9,color:'#C2D692'},
  crystal_cavern:{name:'晶锥投射',kind:'hail',cell:10,color:'#B8B3EF'}
};
export {BOSS_THEMES,BOSS_COMBAT,BOSS_DAMAGE,BOSS_WEAPONS};
