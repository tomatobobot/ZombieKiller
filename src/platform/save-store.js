import { CONFIG } from '../data/config.js';

function browserStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

function normalizeSave(value) {
  const data = value && typeof value === 'object' ? value : {};
  const level = Number(data.currentLevel);
  const gold = Number(data.totalGold);
  return {
    cleared: Array.isArray(data.cleared) ? [...new Set(data.cleared.filter(id => Number.isInteger(id) && id >= 1 && id <= CONFIG.CHAPTERS.length))] : [],
    totalGold: Number.isFinite(gold) ? Math.max(0, Math.floor(gold)) : 0,
    difficulty: Object.hasOwn(CONFIG.DIFFICULTIES, data.difficulty) ? data.difficulty : 'normal',
    currentLevel: Number.isFinite(level) ? Math.max(1, Math.min(CONFIG.CHAPTERS.length, Math.floor(level))) : 1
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
