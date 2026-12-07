import { BIOMES } from './biomes.js';
import {frontierRegion,frontierTheme} from './frontier-regions.js';

const TOTAL_CHAPTERS = 800;

const CHAPTERS = [
  {
    id: 1,
    mode: 'GPFourRoad',
    biome: 'harbor',
    modeLabel: 'GPFourRoad',
    name: '第 1 关 · 四路大桥',
    desc: '',
    tags: [],
    lanes: 4,
    roadWidth: 11.2,
    length: 440,
    moveSpeed: 10.2,
    startUnits: 2,
    bossHp: 9500,
    skyTop: '#163561',
    skyBottom: '#7BB6E8',
    fogColor: '#4E82B4'
  },
  {
    id: 2,
    mode: 'GP2000',
    biome: 'sunset_canyon',
    modeLabel: 'GP2000',
    name: '第 2 关 · 落日峡谷',
    desc: '',
    tags: [],
    lanes: 2,
    roadWidth: 8.6,
    length: 460,
    moveSpeed: 10.8,
    startUnits: 3,
    bossHp: 13500,
    skyTop: '#3B1E1A',
    skyBottom: '#E0864B',
    fogColor: '#8E4D36'
  },
  {
    id: 3,
    mode: 'GP1004',
    biome: 'arctic_glacier',
    modeLabel: 'GP1004',
    name: '第 3 关 · 破冰坦克',
    desc: '',
    tags: [],
    lanes: 4,
    roadWidth: 11.2,
    length: 480,
    moveSpeed: 10.4,
    startUnits: 3,
    bossHp: 18000,
    skyTop: '#103B4A',
    skyBottom: '#65C5D8',
    fogColor: '#3E8E9E'
  },
  {
    id: 4,
    mode: 'GP2003',
    biome: 'desert_ruins',
    modeLabel: 'GP2003',
    name: '第 4 关 · 沙海滑翔',
    desc: '',
    tags: [],
    lanes: 3,
    roadWidth: 9.6,
    length: 520,
    moveSpeed: 11.6,
    startUnits: 4,
    bossHp: 24000,
    skyTop: '#3C2A14',
    skyBottom: '#E6B86A',
    fogColor: '#9E7740'
  },
  {
    id: 5,
    mode: 'GPNeon',
    biome: 'neon_cyber',
    modeLabel: 'GPNeon',
    name: '第 5 关 · 赛博夜都',
    desc: '',
    tags: [],
    lanes: 4,
    roadWidth: 11.2,
    length: 540,
    moveSpeed: 10.6,
    startUnits: 4,
    bossHp: 30000,
    skyTop: '#0B102E',
    skyBottom: '#4C2885',
    fogColor: '#2E1C5B'
  },
  {
    id: 6,
    mode: 'GPLava',
    biome: 'lava_foundry',
    modeLabel: 'GPLava',
    name: '第 6 关 · 熔岩炼狱',
    desc: '',
    tags: [],
    lanes: 3,
    roadWidth: 9.8,
    length: 580,
    moveSpeed: 11.0,
    startUnits: 4,
    bossHp: 38000,
    skyTop: '#2E0B0E',
    skyBottom: '#D6552A',
    fogColor: '#7A281A'
  },
  {
    id: 7,
    mode: 'GPToxic',
    biome: 'toxic_swamp',
    modeLabel: 'GPToxic',
    name: '第 7 关 · 生化禁区',
    desc: '',
    tags: [],
    lanes: 4,
    roadWidth: 11.2,
    length: 620,
    moveSpeed: 10.8,
    startUnits: 5,
    bossHp: 48000,
    skyTop: '#0E2417',
    skyBottom: '#4AA85A',
    fogColor: '#275938'
  },
  {
    id: 8,
    mode: 'GPOrbital',
    biome: 'orbital_deck',
    modeLabel: 'GPOrbital',
    name: '第 8 关 · 星穹轨道',
    desc: '',
    tags: [],
    lanes: 4,
    roadWidth: 11.6,
    length: 680,
    moveSpeed: 11.6,
    startUnits: 5,
    bossHp: 62000,
    skyTop: '#050817',
    skyBottom: '#1F3A70',
    fogColor: '#0F1B3B'
  }
];

// 八个百关战区；每十关首领要塞，每百关轨道决战。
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

for (let id = 9; id <= TOTAL_CHAPTERS; id++) {
  const isFinal = id === TOTAL_CHAPTERS;
  const isSectorFinal = id % 100 === 0;
  const isMilestone = id % 10 === 0;
  const region=frontierRegion(id);
  const t = frontierTheme(id,CHAPTER_THEMES) || (isSectorFinal ? CHAPTER_THEMES[CHAPTER_THEMES.length - 1] : CHAPTER_THEMES[(id - 1) % CHAPTER_THEMES.length]);
  const b = BIOMES[t.biome];
  // Keep the first hundred chapters' combat curve, then grow more gradually.
  const threatLevel = id <= 100 ? id : 100 + (id - 100) * 0.35;
  const baseLen = Math.min(860, 440 + Math.floor((id - 1) * 4.4)) + (isMilestone ? 50 : 0);
  const moveSpeed = Number((10.0 + Math.min(4.2, (id - 1) * 0.045)).toFixed(2));
  const startUnits = id < 10 ? 4 : id < 25 ? 5 : id < 50 ? 6 : id < 75 ? 7 : 8 + Math.floor((id - 1) / 100) * 2;
  const bossHp = Math.round((9500 + (threatLevel - 1) * 3800 + Math.pow(threatLevel - 1, 1.82) * 85) * (isSectorFinal ? 1.45 : isMilestone ? 1.25 : 1.0));
  const hpScale = Number((1.15 + (threatLevel - 1) * 0.14 + Math.pow(Math.max(0, threatLevel - 20), 1.35) * 0.025).toFixed(2));
  const suffix = isFinal ? '【最终决战】' : isSectorFinal ? '【战区决战】' : isMilestone ? '【首领要塞】' : '';
  const title = isSectorFinal && !region ? '终焉星穹' : t.title;

  CHAPTERS.push({
    id,
    mode: t.mode,
    biome: t.biome,
    modeLabel: t.mode,
    name: `第 ${id} 关 · ${title}${suffix}`,
    desc: '',
    tags: [],
    lanes: t.lanes,
    roadWidth: t.roadWidth,
    length: baseLen,
    moveSpeed,
    startUnits,
    bossHp,
    hpScale,
    sector: Math.ceil(id / 100),
    ...(region?{frontierEvent:region.event,region:region.biome}:{}),
    startingDamage: Number((1 + Math.max(0, id - 100) * 0.003).toFixed(3)),
    skyTop: b.skyTop,
    skyBottom: b.skyBottom,
    fogColor: b.fogColor
  });
}

export { CHAPTERS, TOTAL_CHAPTERS };
