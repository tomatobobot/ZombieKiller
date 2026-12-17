import {normalizeBase} from '../data/base.js';
import { CONFIG } from '../data/config.js';
import { PREVIOUS_CHAPTER_LIMIT } from '../data/endgame-sectors.js';

function browserStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

function normalizeSave(value) {
  const data = value && typeof value === 'object' ? value : {};
  const level = typeof data.currentLevel === 'number' || typeof data.currentLevel === 'string' && data.currentLevel.trim() !== '' ? Number(data.currentLevel) : NaN;
  const gold = typeof data.totalGold === 'number' || typeof data.totalGold === 'string' && data.totalGold.trim() !== '' ? Number(data.totalGold) : NaN;
  const cleared=Array.isArray(data.cleared) ? [...new Set(data.cleared.filter(id => Number.isInteger(id) && id >= 1 && id <= CONFIG.CHAPTERS.length))] : [];
  // The previous finale capped currentLevel even after a victory. Advance
  // completed saves only; a squad still attempting chapter 800 stays there.
  const resumeLevel=level===PREVIOUS_CHAPTER_LIMIT && cleared.includes(PREVIOUS_CHAPTER_LIMIT)
    ? PREVIOUS_CHAPTER_LIMIT+1 : level;
  const bestRatings={};
  for(const [key,score] of Object.entries(data.bestRatings && typeof data.bestRatings === 'object' ? data.bestRatings : {})) {
    const match=/^([1-9]\d*):(normal|hard|nightmare)$/.exec(key);
    if(match && Number(match[1])<=CONFIG.CHAPTERS.length && typeof score === 'number' && Number.isFinite(score) && score>=0 && score<=100) bestRatings[key]=Math.round(score) || 0;
  }
  const endlessBest={};
  for(const id of Object.keys(CONFIG.DIFFICULTIES)) {
    const meters=data.endlessBest?.[id];
    if(Number.isSafeInteger(meters) && meters>0) endlessBest[id]=meters;
  }
  return {
    cleared,
    ...normalizeBase(data,Number.isFinite(gold)?Math.max(0,Math.floor(gold)):0),
    ...(Object.keys(endlessBest).length?{endlessBest}:{}),
    totalGold: Number.isFinite(gold) ? Math.max(0, Math.floor(gold)) || 0 : 0,
    difficulty: Object.hasOwn(CONFIG.DIFFICULTIES, data.difficulty) ? data.difficulty : 'normal',
    currentLevel: Number.isFinite(resumeLevel) ? Math.max(1, Math.min(CONFIG.CHAPTERS.length, Math.floor(resumeLevel))) : 1,
    ...(Object.keys(bestRatings).length?{bestRatings}:{})
  };
}

/** Keeps the existing storage key and save format; preview mode never touches storage. */
class SaveStore {
  constructor({ storage, enabled = true, key = CONFIG.STORAGE_KEY } = {}) {
    this.enabled = enabled;
    this.storage = enabled ? (storage === undefined ? browserStorage() : storage) : null;
    this.key = key;
  }

  load() {
    try { return normalizeSave(JSON.parse(this.storage?.getItem(this.key) || 'null')); }
    catch { return normalizeSave(null); }
  }

  write(data) {
    if (!this.enabled || !this.storage) return false;
    try {
      this.storage.setItem(this.key, JSON.stringify(normalizeSave(data)));
      return true;
    } catch { return false; }
  }
}

export { SaveStore, normalizeSave };
