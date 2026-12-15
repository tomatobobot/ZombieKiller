import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { installBrowser, THREE } from './helpers/browser.js';
import { Assets } from '../src/assets/asset-store.js';
import { GameApp } from '../src/app/game-app.js';

test('characters created while assets load receive textures after repeated restarts', async () => {
  installBrowser();
  const pending = [];
  THREE.TextureLoader = class {
    load(url, done) { pending.push({ url, done }); }
  };
  const app = new GameApp({ persist: false, autoStartLoop: false });
  app.startChapter(1);
  const removedNpc = app.survivors[0];
  const removedBank = app.world.river.shoreline.banks[0];
  app.startChapter(2);
  const ready=app.startChapter(65);
  assert.equal(removedNpc.disposed, true);
  let placeholderReleased = 0;
  for (const npc of app.survivors) npc.texture.addEventListener('dispose', () => placeholderReleased++);
  function drain() {
    while(pending.length) {
      const {url,done}=pending.shift();
      const png = fs.readFileSync(fileURLToPath(url));
      done(new THREE.Texture({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }));
    }
  }
  drain();
  await ready;
  drain(); // later actors and effects begin only after the opening is ready
  await Assets.whenReady();
  for (const npc of app.survivors) assert.equal(npc.texture.image, Assets.textures[npc.art.asset].image);
  for (const enemy of app.enemies) assert.ok(enemy.sheetTex.image.width > 1);
  assert.equal(placeholderReleased, 4, 'Release the 1px GPU allocation before uploading both survivor sprite sheets');
  assert.equal(Assets.listeners.size, 0);
  assert.equal(removedBank.material.map,null,'disposed shore must unsubscribe before delayed material arrival');
  assert.equal(app.world.river.water.material.uniforms.foamReady.value,1);
  app.destroy();
});
