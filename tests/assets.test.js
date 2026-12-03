import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AssetStore } from '../src/assets/asset-store.js';
import { THREE } from '../src/engine/three.js';

test('preload is shared, publishes frame metadata and notifies subscribers once', async () => {
  let loads = 0, calls = 0;
  const store = new AssetStore({
    manifest: { walk: { url: 'walk.png', sheet: { frames: 4, aspect: 1 } } },
    loader: { load(url, done) { loads++; done(new THREE.Texture({ width: 800, height: 400 })); } }
  });
  const cancel = store.onTextureReady('walk', () => assert.fail('cancelled subscriber ran'));
  cancel();
  store.onTextureReady('walk', () => calls++);
  const first = store.preload();
  assert.equal(store.preload(), first);
  await first;
  assert.equal(loads, 1);
  assert.equal(calls, 1);
  assert.equal(store.sheetMeta.walk.aspect, 0.5);
  assert.equal(store.ready, true);
  assert.equal(store.status, 'ready');
  store.onTextureReady('walk', () => calls++);
  assert.equal(calls, 2);
  assert.equal(store.listeners.size, 0);
});

test('failed assets settle preload and release pending subscriptions', async () => {
  const store = new AssetStore({
    manifest: { missing: { url: 'missing.png' } },
    loader: { load(url, done, progress, fail) { fail(new Error('404')); } }
  });
  store.onTextureReady('missing', () => assert.fail('failed image published'));
  const [result] = await store.preload();
  assert.equal(result.status, 'rejected');
  assert.equal(store.status, 'error');
  assert.equal(store.ready, false);
  assert.equal(store.listeners.size, 0);
  assert.ok(store.errors.missing);
  assert.throws(() => store.onTextureReady('typo', () => {}), /Unknown asset/);
});
