import { BIOMES } from './biomes.js';
import { FRONTIER_REGIONS, frontierRegion, frontierTheme } from './frontier-regions.js';
import { ENDGAME_SECTORS, ENDGAME_BOSS_HP_FACTOR, endgameSector, endgameRoute } from './endgame-sectors.js';
import { ENDGAME_MAPS } from './endgame-maps.js';
import { tourMapForChapter } from './tour-maps.js';

const TOTAL_CHAPTERS = ENDGAME_SECTORS.at(-1).to;

// Original rotations also supply detours in the later sectors.
const CHAPTER_THEMES = [
  { mode: 'GPFourRoad', biome: 'harbor', title: '海港大桥', lanes: 4, roadWidth: 11.2 },
  { mode: 'GP2000', biome: 'sunset_canyon', title: '落日峡谷', lanes: 2, roadWidth: 8.6 },
  { mode: 'GP1004', biome: 'arctic_glacier', title: '极地冰川', lanes: 4, roadWidth: 11.2 },
  { mode: 'GP2003', biome: 'desert_ruins', title: '末日沙海', lanes: 3, roadWidth: 9.6 },
  { mode: 'GPNeon', biome: 'neon_cyber', title: '赛博夜都', lanes: 4, roadWidth: 11.2 },
  { mode: 'GPLava', biome: 'lava_foundry', title: '熔岩炼狱', lanes: 3, roadWidth: 9.8 },
  { mode: 'GPToxic', biome: 'toxic_swamp', title: '生化禁区', lanes: 4, roadWidth: 11.2 },
  { mode: 'GPOrbital', biome: 'orbital_deck', title: '星穹轨道', lanes: 4, roadWidth: 11.6 }
];

const AUTHORED_SPECS = [
  ['四路大桥', 440, 10.2, 2, 9500],
  ['落日峡谷', 460, 10.8, 3, 21000, { patrol: { start:70, ambushStart:230, supplyInterval:6 } }],
  ['破冰坦克', 480, 10.4, 3, 18000, { skyTop: '#103B4A', skyBottom: '#65C5D8', fogColor: '#3E8E9E' }],
  ['沙海滑翔', 520, 11.6, 4, 24000],
  ['赛博夜都', 540, 10.6, 4, 30000],
  ['熔岩炼狱', 580, 11.0, 4, 38000],
  ['生化禁区', 620, 10.8, 5, 48000],
  ['星穹轨道', 680, 11.6, 5, 62000]
];

const themesByBiome = new Map([...CHAPTER_THEMES,...FRONTIER_REGIONS,...ENDGAME_MAPS].map(theme=>[theme.biome,theme]));

const CHAPTERS = AUTHORED_SPECS.map(([title, length, moveSpeed, startUnits, bossHp, options], i) => {
  const t = CHAPTER_THEMES[i], b = BIOMES[t.biome];
  return {
    id: i + 1, mode: t.mode, biome: t.biome, name: `第 ${i + 1} 关 · ${title}`,
    lanes: t.lanes, roadWidth: t.roadWidth, length, moveSpeed, startUnits, bossHp,
    ...(options?.patrol ? { patrol: options.patrol } : {}),
    skyTop: options?.skyTop || b.skyTop, skyBottom: options?.skyBottom || b.skyBottom, fogColor: options?.fogColor || b.fogColor
  };
});

for (let id = 9; id <= TOTAL_CHAPTERS; id++) {
  const isFinal = id === TOTAL_CHAPTERS, isSectorFinal = id % 100 === 0, isMilestone = id % 10 === 0;
  const region = frontierRegion(id);
  const endgame = endgameSector(id), route = endgame && endgameRoute(endgame,id);
  const tour=tourMapForChapter(id);
  const t = tour || (route ? themesByBiome.get(route.biome)
    : frontierTheme(id, CHAPTER_THEMES) || (isSectorFinal ? CHAPTER_THEMES.at(-1) : CHAPTER_THEMES[(id - 1) % CHAPTER_THEMES.length]));
  const b = BIOMES[t.biome];
  const threatLevel = id <= 100 ? id : 100 + (id - 100) * 0.35;
  const bossHp = (9500 + (threatLevel - 1) * 3800 + Math.pow(threatLevel - 1, 1.82) * 85)
    * (isSectorFinal ? 1.45 : isMilestone ? 1.25 : 1.0);
  const suffix = isFinal ? '【最终决战】' : isSectorFinal ? '【战区决战】' : isMilestone ? '【首领要塞】' : '';
  const title = tour?.title ?? route?.title ?? (isSectorFinal && !region ? '终焉星穹' : t.title);
  CHAPTERS.push({
    id, mode: t.mode, biome: t.biome, name: `第 ${id} 关 · ${title}${suffix}`,
    lanes: t.lanes, roadWidth: t.roadWidth,
    length: Math.min(860, 440 + Math.floor((id - 1) * 4.4)) + (isMilestone ? 50 : 0),
    moveSpeed: Number((10.0 + Math.min(4.2, (id - 1) * 0.045)).toFixed(2)),
    startUnits: id < 10 ? 4 : id < 25 ? 5 : id < 50 ? 6 : id < 75 ? 7 : 8 + Math.floor((id - 1) / 100) * 2,
    bossHp: Math.round(bossHp * (endgame ? ENDGAME_BOSS_HP_FACTOR : 1)),
    hpScale: Number((1.15 + (threatLevel - 1) * 0.14 + Math.pow(Math.max(0, threatLevel - 20), 1.35) * 0.025).toFixed(2)),
    sector: Math.ceil(id / 100),
    ...(region ? { frontierEvent: region.event, region: region.biome } : {}),
    ...(route ? { frontierEvent: route.event, region: endgame.main.biome, startingWeapon: endgame.startingWeapon } : {}),
    ...(tour ? { frontierEvent:tour.event } : {}),
    startingDamage: Number((1 + Math.max(0, id - 100) * 0.003).toFixed(3)),
    skyTop: b.skyTop, skyBottom: b.skyBottom, fogColor: b.fogColor
  });
}

export { CHAPTERS, TOTAL_CHAPTERS };
