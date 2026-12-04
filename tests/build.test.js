import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { gunzipSync, brotliDecompressSync } from 'node:zlib';
import { build } from 'esbuild';
import { buildProject } from '../scripts/build.js';
import { ASSET_MANIFEST } from '../src/assets/manifest.js';
import { installBrowser, THREE } from './helpers/browser.js';

let directory, result;
before(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'zombie-build-test-'));
  // Test-only ESM scope, kept outside the deployment directory.
  await fs.writeFile(path.join(directory, 'package.json'), '{"type":"module"}');
  result = await buildProject({ outputDir: path.join(directory, 'site') });
});
after(async () => { if (directory) await fs.rm(directory, { recursive: true, force: true }); });

test('production emits compact hashed bundles and no readable source, maps or prompt metadata', async () => {
  assert.equal(result.files.filter(name => name.endsWith('.js')).length, 3);
  assert.ok(result.entries.game.bytes < result.entries.game.sourceBytes);
  for (const filename of result.files) {
    assert.ok(!/(?:^|\/)(?:src|tests|docs|node_modules)(?:\/|$)/.test(filename));
    assert.ok(!/\.map$|generated-art|package\.json/.test(filename));
    const contents = await fs.readFile(path.join(result.outputDir, filename));
    if (/\.[a-f0-9]{12}\.(?:js|css|png)$/.test(filename)) {
      assert.ok(filename.includes(createHash('sha256').update(contents).digest('hex').slice(0, 12)));
    }
    if (filename.endsWith('.js')) {
      const source = contents.toString();
      assert.ok(!/sourceMappingURL|class GameApp|function createSoldierMesh|src\/app\/game-app/.test(source));
      // Parse imports: shader strings and obfuscated text can contain the word "from".
      const parsed = await build({
        stdin: { contents: source }, bundle: false, format: 'esm',
        write: false, metafile: true, logLevel: 'silent'
      });
      for (const dependency of Object.values(parsed.metafile.outputs)[0].imports) {
        assert.ok(dependency.path.startsWith('./'), 'runtime dependencies must be local bundles');
        await fs.access(path.resolve(result.outputDir, path.dirname(filename), dependency.path));
      }
    }
  }
  for (const filename of ['index.html', 'tools/art-review.html']) {
    const html = await fs.readFile(path.join(result.outputDir, filename), 'utf8');
    assert.ok(!html.includes('<!--'));
    assert.ok(!html.includes('\n'));
    assert.ok(!/importmap|node_modules/.test(html));
    for (const match of html.matchAll(/(?:src|href)="([^\"]+)"/g)) {
      await fs.access(path.resolve(result.outputDir, path.dirname(filename), match[1].split('?')[0]));
    }
  }
  const css = await fs.readFile(path.join(result.outputDir, result.entries.css), 'utf8');
  assert.ok(!css.includes('/*'));
  for (const match of css.matchAll(/url\(['"]?([^'"\)]+)['"]?\)/g)) {
    await fs.access(path.resolve(result.outputDir, match[1]));
  }
});

test('every compressed text file round trips and original PNG bytes/alpha are preserved', async () => {
  for (const filename of result.files.filter(name => /\.(?:html|css|js)$/.test(name))) {
    const original = await fs.readFile(path.join(result.outputDir, filename));
    const gz = await fs.readFile(path.join(result.outputDir, filename + '.gz'));
    const br = await fs.readFile(path.join(result.outputDir, filename + '.br'));
    assert.deepEqual(gunzipSync(gz), original, filename);
    assert.deepEqual(brotliDecompressSync(br), original, filename);
    assert.ok(gz.length < original.length);
    assert.ok(br.length < original.length);
  }
  for (const [key, spec] of Object.entries(result.assets)) {
    const png = await fs.readFile(path.resolve(result.outputDir, spec.url));
    assert.deepEqual(png, await fs.readFile(fileURLToPath(ASSET_MANIFEST[key].url)), key);
  }
});

test('the actual obfuscated game starts, resolves its image paths and grants rescue rewards', async () => {
  const browser = installBrowser();
  globalThis.location = { search: '?preview=1' };
  globalThis.CustomEvent = class { constructor(type, { detail }) { this.type = type; this.detail = detail; } };
  globalThis.dispatchEvent = event => browser.target.dispatch(event.type, event);
  const { THREE: runtimeThree } = await import(pathToFileURL(path.join(result.outputDir, result.entries.vendor)).href);
  assert.equal(runtimeThree.REVISION, '147');
  assert.equal(globalThis.THREE, undefined, 'npm engine must not create a global THREE');
  Object.assign(runtimeThree, {
    WebGLRenderer: THREE.WebGLRenderer,
    PMREMGenerator: THREE.PMREMGenerator,
    TextureLoader: THREE.TextureLoader
  });
  let timer;
  const ready = new Promise((resolve, reject) => {
    browser.target.addEventListener('game:ready', event => resolve(event.detail.app));
    timer = setTimeout(() => reject(new Error('Obfuscated entry did not start')), 10000);
  });
  try {
    await import(pathToFileURL(path.join(result.outputDir, result.entries.game.filename)).href);
    const app = await ready;
    await app.assets.preload();
    assert.equal(app.assets.ready, true);
    assert.equal(app.config.CHAPTERS.length, 300);
    app.startChapter(1);
    const boatZ = app.world.river.boats[0].z;
    app.world.updateEnvironment(0.5);
    assert.notEqual(app.world.river.boats[0].z, boatZ);
    assert.equal(app.world.river.water.isReflector, true);
    const spitter = app.levels.spawnEnemy('SpitterEnemy', 0, 20);
    assert.ok(spitter.sheetTex.image.width > 1);
    assert.equal(app.enemyAbilities.cast(spitter, 'spit'), true);
    assert.equal(app.enemyAbilities.pending.length, 1);
    app.enemyAbilities.clear();
    const before = app.player.count;
    for (const npc of app.survivors) app.rescues.rescue(npc);
    assert.equal(app.rescuedRoles.length, 3);
    assert.equal(app.player.count, before + 6);
    assert.equal(app.player.droneCount, 1);
    assert.equal(app.skillEnergy, 20);
    const events=app.expedition.events,event=events.events.find(e=>e.kind==='supply');
    app.player.z=event.z;
    assert.equal(events.begin(event),true);
    const count=app.player.count;
    app.bullets.spawn({x:event.target.x,y:1.2,z:event.target.z-2,vx:0,vz:90,dmg:99999,life:1});
    app.combat.updateBullets(.05);
    assert.equal(events.completed,1);assert.equal(app.player.count,count+4);
    app.expedition.syncHud();assert.equal(app.ui.expeditionView.routeEvent,true);
    assert.equal(app.ui.expeditionView.time,null);
    app.startChapter(300);
    assert.equal(app.currentChapter.id, 300);
    assert.equal(app.survivors.length, 5);
    for (const npc of app.survivors) {
      assert.equal(npc.texture.image.width, 1619);
      app.rescues.rescue(npc);
      app.rescues.rescue(npc);
    }
    assert.equal(app.rescuedRoles.length, 5);
    const cell = app.levels.spawnProp('energyCell', 0, 0);
    assert.equal(app.interactions.collectSupportItem(cell), true);
    assert.equal(app.interactions.collectSupportItem(cell), false);
    assert.equal(app.skillEnergy, 40);
    app._updatePlaying(1 / 60);
    assert.ok(Number.isFinite(app.player.z));
    app.destroy();
  } finally { clearTimeout(timer); delete globalThis.gameApp; }
});

test('build refuses to replace project source directories', async () => {
  await assert.rejects(buildProject({ outputDir: fileURLToPath(new URL('../src', import.meta.url)) }), /cannot overwrite/);
});
