import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SaveStore } from '../src/platform/save-store.js';
import { EventScope } from '../src/platform/event-scope.js';
import { installBrowser, FakeTarget } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { CONFIG } from '../src/data/config.js';

test('existing campaign saves load using the same key and survive a round trip', () => {
  const data = new Map([[CONFIG.STORAGE_KEY, JSON.stringify({ cleared: [1, 2], totalGold: 125, difficulty: 'hard', currentLevel: 3 })]]);
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const store = new SaveStore({ storage });
  const save = store.load();
  assert.deepEqual(save, { cleared: [1, 2], totalGold: 125, difficulty: 'hard', currentLevel: 3 });
  save.currentLevel = 4;
  assert.equal(store.write(save), true);
  assert.equal(store.load().currentLevel, 4);
});

test('malformed and out-of-range saves fall back to valid values', () => {
  for (const raw of ['null', '{broken', JSON.stringify({ cleared: [1, 1, -1, 1000, '3'], totalGold: -5, difficulty: 'toString', currentLevel: 999 })]) {
    const save = new SaveStore({ storage: { getItem: () => raw } }).load();
    assert.equal(save.difficulty, 'normal');
    assert.ok(save.currentLevel >= 1 && save.currentLevel <= CONFIG.TOTAL_CHAPTERS);
    assert.equal(save.totalGold, 0);
    assert.ok(save.cleared.every(id => Number.isInteger(id) && id >= 1 && id <= CONFIG.TOTAL_CHAPTERS));
  }
  const restricted = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); } };
  const store = new SaveStore({ storage: restricted });
  assert.equal(store.load().currentLevel, 1);
  assert.equal(store.write({}), false);
});

test('preview mode never reads or writes the real save', () => {
  const storage = { getItem() { assert.fail('preview read storage'); }, setItem() { assert.fail('preview wrote storage'); } };
  const store = new SaveStore({ storage, enabled: false });
  assert.equal(store.load().currentLevel, 1);
  assert.equal(store.write({ currentLevel: 10 }), false);
});

test('listener scopes dispose idempotently', () => {
  const target = new FakeTarget();
  const scope = new EventScope();
  let count = 0;
  scope.listen(target, 'test', () => count++);
  target.dispatch('test');
  scope.dispose();
  scope.dispose();
  target.dispatch('test');
  assert.equal(count, 1);
});

test('destroy removes input and UI listeners, cancels the frame and releases the renderer', () => {
  const browser = installBrowser();
  const app = new GameApp({ persist: false });
  assert.equal(browser.frames.size, 1);
  app.startChapter(1);
  browser.target.dispatch('keydown', { code: 'KeyA', preventDefault() {} });
  assert.equal(app.keys.left, true);
  browser.target.dispatch('blur');
  assert.equal(app.keys.left, false);
  browser.target.dispatch('focus');
  assert.equal(browser.frames.size, 1);
  app.destroy();
  app.destroy();
  assert.equal(browser.frames.size, 0);
  assert.equal(app.renderer.disposed, true);
  for (const listeners of browser.target.listeners.values()) assert.equal(listeners.size, 0);
  for (const node of browser.nodes.values()) {
    for (const listeners of node.listeners.values()) assert.equal(listeners.size, 0);
  }
  browser.target.dispatch('keydown', { code: 'KeyA' });
  assert.equal(app.keys.left, false);
});
