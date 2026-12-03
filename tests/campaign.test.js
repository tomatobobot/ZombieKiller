import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';

installBrowser();

// Captured from the original implementation before extracting any modules.
// Random spawn offsets and cosmetic phases are intentionally excluded.
const baseline = JSON.parse(fs.readFileSync(new URL('./fixtures/campaign-layouts.json', import.meta.url)));
const fields = {
  gates: ['x', 'y', 'z', 'width', 'op', 'value', 'weaponId', 'hasScrew', 'hitsPerStep', 'moveAmp', 'moveSpeed'],
  doors: ['x', 'y', 'z', 'kind', 'width', 'maxHp', 'rewardUnits', 'penaltyUnits'],
  props: ['x', 'y', 'z', 'kind', 'maxHp', 'rewardType', 'rewardValue', 'weaponId', 'moveAmp', 'moveSpeed'],
  enemies: ['typeId', 'maxHp', 'speed', 'gold', 'isBoss', 'isMiniBoss'],
  survivors: ['role', 'x', 'z']
};

test('100 chapters in all 3 difficulties retain the original layout, rewards and enemy stats', () => {
  assert.equal(baseline.length, 300);
  const app = new GameApp({ persist: false, autoStartLoop: false });
  try {
    for (const expected of baseline) {
      app.selectedDifficulty = expected.difficulty;
      app.startChapter(expected.chapter);
      const layout = Object.fromEntries(Object.entries(fields).map(([group, keys]) => [group,
        app[group].map(entity => Object.fromEntries(keys.map(key => [key, entity[key]])))
      ]));
      const counts = Object.fromEntries(Object.entries(layout).map(([key, entities]) => [key, entities.length]));
      const hash = createHash('sha256').update(JSON.stringify(layout)).digest('hex');
      assert.deepEqual(counts, expected.counts, `chapter ${expected.chapter}/${expected.difficulty}`);
      assert.equal(hash, expected.sha256, `chapter ${expected.chapter}/${expected.difficulty} changed`);
    }
  } finally { app.destroy(); }
});
