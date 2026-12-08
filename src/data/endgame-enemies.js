const ENDGAME_ENEMY_SHEETS = {
  npc_endgame_glacier_v1:['IceSniperEnemy','GlacierRamEnemy'],
  npc_endgame_orbital_v1:['RelayJammerEnemy','SiegeSentinelEnemy']
};
const roster = [
  ['IceSniperEnemy','冰棱狙击手',196,3.6,.53,41,801,'#BBE7FF','icePin','窄线冰弹，命中后降低射速',2.25,2],
  ['GlacierRamEnemy','裂冰冲兽',300,5.5,.74,45,801,'#AED4E8','iceRam','锁定后冲撞，落点留下霜冻区',1.9,3],
  ['RelayJammerEnemy','轨道干扰兵',218,4.1,.58,48,901,'#C4A0FF','relayJam','命中同时削减技能充能和延长闪避冷却',2.3,2],
  ['SiegeSentinelEnemy','轨道攻城哨卫',325,3.3,.74,55,901,'#FFC080','siegeShell','远程抛射，弹着点继续爆发脉冲',2.65,3]
];

const ENDGAME_ENEMIES=Object.fromEntries(roster.map(([id,name,hp,speed,radius,gold,unlock,accentColor,ability,description,spriteH,contactDamage])=>{
  const [key,ids]=Object.entries(ENDGAME_ENEMY_SHEETS).find(([,types])=>types.includes(id));
  return [id,{id,name,hp,speed,radius,gold,unlock,accentColor,ability,description,spriteH,contactDamage,
    variant:true,reinforcement:true,bodyColor:accentColor,scale:1,
    ...(unlock===801?{through:900}:{}),
    atlas:{key,columns:8,rows:4,column:0,row:ids.indexOf(id)*2,frames:4,aspect:1}}];
}));

export {ENDGAME_ENEMY_SHEETS,ENDGAME_ENEMIES};
