import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { SUPPORT_ITEMS } from '../src/data/support-items.js';
import { ENEMIES } from '../src/data/enemies.js';
import { CONFIG } from '../src/data/config.js';

installBrowser();

// Captured before extracting the modules. Chapters 1 (normal), 2 and 6 include their opening balance revisions.
// Random spawn offsets and cosmetic phases are intentionally excluded.
const baseline = JSON.parse(fs.readFileSync(new URL('./fixtures/campaign-layouts.json', import.meta.url)));
const fields = {
  gates: ['x', 'y', 'z', 'width', 'op', 'value', 'weaponId', 'hasScrew', 'hitsPerStep', 'moveAmp', 'moveSpeed'],
  doors: ['x', 'y', 'z', 'kind', 'width', 'maxHp', 'rewardUnits', 'penaltyUnits'],
  props: ['x', 'y', 'z', 'kind', 'maxHp', 'rewardType', 'rewardValue', 'weaponId', 'moveAmp', 'moveSpeed'],
  enemies: ['typeId', 'maxHp', 'speed', 'gold', 'isBoss', 'isMiniBoss']
};

test('first 100 chapters match their authored combat baselines alongside expanded support content', () => {
  assert.equal(baseline.length, 300);
  const app = new GameApp({ persist: false, autoStartLoop: false });
  try {
    for (const expected of baseline) {
      app.selectedDifficulty = expected.difficulty;
      app.startChapter(expected.chapter);
      const layout = Object.fromEntries(Object.entries(fields).map(([group, keys]) => [group,
        app[group].filter(entity => (group !== 'props' || !SUPPORT_ITEMS[entity.kind] && !entity.arsenalCache) && (group !== 'enemies' || !ENEMIES[entity.typeId].variant))
          .map(entity => Object.fromEntries(keys.map(key => [key, entity[key]])))
      ]));
      const counts = Object.fromEntries(Object.entries(layout).map(([key, entities]) => [key, entities.length]));
      const { survivors, ...combatCounts } = expected.counts;
      assert.deepEqual(counts, combatCounts, `chapter ${expected.chapter}/${expected.difficulty}`);
      // Reinsert the old rescue layout only when hashing the original combat baseline.
      // New role rotation, weapon caches and pickups are validated independently in expansion.test.js.
      // The expedition and final arena extend beyond the authored opening.
      const chapter = CONFIG.CHAPTERS[expected.chapter - 1];
      const oldSurvivors = app.survivors;
      const oldProps = app.props;
      app.survivors = [];
      app.props = oldProps.filter(entity => !SUPPORT_ITEMS[entity.kind] && !entity.arsenalCache);
      app.rescues.populate(chapter, ['medic', 'engineer', 'scout']);
      const legacySurvivors = app.survivors;
      app.survivors = oldSurvivors;
      app.props = oldProps;
      layout.survivors = legacySurvivors.map(({ role, x, z }) => ({ role, x, z }));
      const hash = createHash('sha256').update(JSON.stringify(layout)).digest('hex');
      legacySurvivors.forEach(npc => npc.dispose());
      assert.equal(hash, expected.sha256, `combat layout ${expected.chapter}/${expected.difficulty} changed`);
    }
  } finally { app.destroy(); }
});
