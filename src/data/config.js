import { BIOMES } from './biomes.js';
import { CHAPTERS, TOTAL_CHAPTERS } from './campaign.js';
import { DIFFICULTIES } from './difficulties.js';
import { ENEMIES } from './enemies.js';
import { WEAPONS } from './weapons.js';

const CONFIG = {
  COLORS: {
    BLUE: '#2D91FF',
    RED: '#FF4E4E',
    GREEN: '#6CFD0F',
    CYAN: '#0BF8FE',
    GOLD: '#FFD23F',
    PURPLE: '#B85CFF',
    ICE: '#6EE7FF',
    ORANGE: '#FF8A2B'
  },
  MAX_VISUAL_UNITS: 28,
  MAX_LOGICAL_UNITS: 220,
  TOTAL_CHAPTERS,
  STORAGE_KEY: 'dly_minigame_1022_save_v1',
  BIOMES, DIFFICULTIES, WEAPONS, ENEMIES, CHAPTERS
};

export { CONFIG };
