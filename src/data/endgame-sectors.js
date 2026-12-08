const PREVIOUS_CHAPTER_LIMIT = 800;
// Late bosses keep their attack patterns and difficulty settings. Budget
// their health for a short final fight after the two-minute approach.
const ENDGAME_BOSS_HP_FACTOR = .30;

const ENDGAME_SECTORS = [
  {
    from: PREVIOUS_CHAPTER_LIMIT + 1, to: 900,
    startingWeapon: 'CryoRepeater',
    main: {biome:'glacier_bastion', title:'冰原防线', event:'iceCrossing'},
    detours: [
      {biome:'storm_coast', title:'风暴救援线', event:'convoy'},
      {biome:'crystal_cavern', title:'冻脉矿道', event:'crystals'},
      {biome:'sunset_canyon', title:'峡谷补给线', event:'convoy'}
    ],
    flank: ['GlacierRamEnemy','VoltRunnerEnemy','LancerEnemy'],
    ranged: ['IceSniperEnemy','FrostEnemy','MortarEnemy'],
    support: ['AegisEnemy','WarDrummerEnemy']
  },
  {
    from: 901, to: 1000,
    startingWeapon: 'StormCarbine',
    main: {biome:'orbital_blockade', title:'轨道封锁', event:'relayBreach'},
    detours: [
      {biome:'neon_cyber', title:'霓虹断电区', event:'crystals'},
      {biome:'lava_foundry', title:'熔炉转运线', event:'convoy'},
      {biome:'overgrown_city', title:'遗城隔离区', event:'nest'}
    ],
    flank: ['ChargerEnemy','SplitterEnemy','VoltRunnerEnemy'],
    ranged: ['RelayJammerEnemy','SiegeSentinelEnemy','GravityTrapperEnemy'],
    support: ['PurifierEnemy','SummonerEnemy']
  }
];

function endgameSector(chapterId) {
  return ENDGAME_SECTORS.find(sector=>chapterId>=sector.from && chapterId<=sector.to);
}

function endgameRoute(sector, chapterId) {
  const offset=(chapterId-sector.from)%10;
  return offset>=6 && offset<=8?sector.detours[offset-6]:sector.main;
}

export {ENDGAME_SECTORS, ENDGAME_BOSS_HP_FACTOR, PREVIOUS_CHAPTER_LIMIT, endgameSector, endgameRoute};
