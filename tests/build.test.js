import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createHash,webcrypto } from 'node:crypto';
import { gunzipSync, brotliDecompressSync } from 'node:zlib';
import { build } from 'esbuild';
import sharp from 'sharp';
import { buildProject } from '../scripts/build.js';
import { ASSET_MANIFEST } from '../src/assets/manifest.js';
import { installBrowser, THREE } from './helpers/browser.js';
import { decryptResource,hexBytes } from '../src/assets/resource-format.js';

let directory, result,release;
before(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'zombie-build-test-'));
  // Test-only ESM scope, kept outside the deployment directory.
  await fs.writeFile(path.join(directory, 'package.json'), '{"type":"module"}');
  result = await buildProject({ outputDir: path.join(directory, 'site'),includeReview:true });
  release=await buildProject({outputDir:path.join(directory,'release')});
});
after(async () => { if (directory) await fs.rm(directory, { recursive: true, force: true }); });

test('production emits compact hashed bundles and no readable source, maps or prompt metadata', async () => {
  assert.equal(result.files.filter(name => name.endsWith('.js')).length, 3);
  assert.ok(result.entries.game.bytes < result.entries.game.sourceBytes);
  for (const filename of result.files) {
    assert.ok(!/(?:^|\/)(?:src|tests|docs|node_modules)(?:\/|$)/.test(filename));
    assert.ok(!/\.(?:map|png|jpe?g|webp|key)$|generated-art|package\.json|manifest\.json/.test(filename));
    const contents = await fs.readFile(path.join(result.outputDir, filename));
    if (/\.[a-f0-9]{12}\.(?:js|css|bin)$/.test(filename)) {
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

test('compressed text round trips and protected resources recover exact original PNG bytes/alpha', async () => {
  for (const filename of result.files.filter(name => /\.(?:html|css|js)$/.test(name))) {
    const original = await fs.readFile(path.join(result.outputDir, filename));
    const gz = await fs.readFile(path.join(result.outputDir, filename + '.gz'));
    const br = await fs.readFile(path.join(result.outputDir, filename + '.br'));
    assert.deepEqual(gunzipSync(gz), original, filename);
    assert.deepEqual(brotliDecompressSync(br), original, filename);
    assert.ok(gz.length < original.length);
    assert.ok(br.length < original.length);
  }
  const cipherKey=await webcrypto.subtle.importKey('raw',hexBytes(result.resourceKey,32),{name:'AES-GCM'},false,['decrypt']);
  for (const [key, spec] of Object.entries(result.assets)) {
    assert.match(spec.url,/\/resource\.[a-f0-9]{12}\.bin$/);
    const encrypted = await fs.readFile(path.resolve(result.outputDir, spec.url));
    assert.notEqual(encrypted.subarray(1,4).toString(),'PNG');
    const png=await decryptResource(encrypted,cipherKey,spec.sealed.id,webcrypto.subtle);
    assert.deepEqual(Buffer.from(png), await fs.readFile(fileURLToPath(ASSET_MANIFEST[key].url)), key);
    const httpPNG=await decryptResource(encrypted,hexBytes(result.resourceKey,32),spec.sealed.id,null);
    assert.deepEqual(Buffer.from(httpPNG),Buffer.from(png),`HTTP/native mismatch: ${key}`);
  }
});

test('release textures shrink while retaining dimensions, alpha and shader data',async()=>{
  const key=await webcrypto.subtle.importKey('raw',hexBytes(release.resourceKey,32),{name:'AES-GCM'},false,['decrypt']);
  assert.ok(release.totals.images<result.totals.images*.6);
  for(const [name,spec] of Object.entries(release.assets)) {
    const original=await fs.readFile(fileURLToPath(ASSET_MANIFEST[name].url));
    const encrypted=await fs.readFile(path.resolve(release.outputDir,spec.url));
    const image=await decryptResource(encrypted,key,spec.sealed.id,webcrypto.subtle);
    assert.ok(image.length<=original.length,name);
    const a=sharp(original),b=sharp(image),info=await b.metadata();
    assert.equal(info.width,original.readUInt32BE(16),name);
    assert.equal(info.height,original.readUInt32BE(20),name);
    if(/_height_|_mask_/.test(name)) {
      assert.deepEqual(await a.raw().toBuffer(),await b.raw().toBuffer(),name);
    } else if((await a.metadata()).hasAlpha) {
      const alpha=img=>img.ensureAlpha().extractChannel('alpha').raw().toBuffer();
      assert.deepEqual(await alpha(a),await alpha(b),name);
    }
  }
});

test('the actual obfuscated game starts, resolves its image paths and grants rescue rewards', async () => {
  const browser = installBrowser();
  const nativeFetch=globalThis.fetch,originalImage=globalThis.Image;
  globalThis.fetch=async (url,options)=>{
    if(String(url).startsWith('file:')) {
      const bytes=await fs.readFile(fileURLToPath(url));return new Response(bytes,{headers:{'Content-Length':String(bytes.length)}});
    }
    return nativeFetch(url,options);
  };
  globalThis.Image=class {
    set src(url) {
      nativeFetch(url).then(response=>response.arrayBuffer()).then(bytes=>{
        const png=Buffer.from(bytes);assert.equal(png.subarray(1,4).toString(),'PNG');
        this.width=png.readUInt32BE(16);this.height=png.readUInt32BE(20);this.onload?.();
      }).catch(error=>this.onerror?.(error));
    }
  };
  globalThis.location = { search: '?preview=1' };
  globalThis.CustomEvent = class { constructor(type, { detail }) { this.type = type; this.detail = detail; } };
  globalThis.dispatchEvent = event => browser.target.dispatch(event.type, event);
  const { THREE: runtimeThree } = await import(pathToFileURL(path.join(result.outputDir, result.entries.vendor)).href);
  assert.equal(runtimeThree.REVISION, '187');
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
    assert.equal(app.config.CHAPTERS.length, 1000);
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
    // Teleporting to the event leaves the randomized patrol in the shot path.
    // Let this test shot pass through it so the reward check is deterministic.
    app.bullets.spawn({x:event.target.x,y:1.2,z:event.target.z-2,vx:0,vz:90,dmg:99999,life:1,pierce:app.enemies.length+1});
    app.combat.updateBullets(.05);
    assert.equal(events.completed,1);assert.equal(app.player.count,count+4);
    app.expedition.syncHud();assert.equal(app.ui.expeditionView.routeEvent,true);
    assert.equal(app.ui.expeditionView.time,null);
    app.startChapter(1000);
    assert.equal(app.currentChapter.id, 1000);
    assert.equal(app.currentChapter.biome, 'orbital_blockade');
    assert.equal(app.survivors.length, 5);
    for (const npc of app.survivors) {
      assert.ok(npc.texture.image.width > 1);
      app.rescues.rescue(npc);
      app.rescues.rescue(npc);
    }
    assert.equal(app.rescuedRoles.length, 5);
    app.skillEnergy=0;
    const cell = app.levels.spawnProp('energyCell', 0, 0);
    assert.equal(app.interactions.collectSupportItem(cell), true);
    assert.equal(app.interactions.collectSupportItem(cell), false);
    assert.equal(app.skillEnergy, 40);
    app._updatePlaying(1 / 60);
    assert.ok(Number.isFinite(app.player.z));
    app.destroy();
  } finally { clearTimeout(timer); delete globalThis.gameApp;globalThis.fetch=nativeFetch;globalThis.Image=originalImage; }
});

test('build refuses to replace project source directories', async () => {
  await assert.rejects(buildProject({ outputDir: fileURLToPath(new URL('../src', import.meta.url)) }), /cannot overwrite/);
});

test('default release loads only its boot dependencies without Web Crypto and omits application inspection handles',async()=>{
  assert.equal(release.includeReview,false);assert.equal(release.entries.review,null);
  assert.equal(release.files.filter(name=>name.endsWith('.js')).length,2);
  assert.ok(release.files.every(name=>!name.startsWith('tools/') && !name.includes('art-review')));
  const browser=installBrowser();let detail;
  globalThis.location={search:'?preview=1'};
  globalThis.CustomEvent=class {constructor(type,options){this.type=type;this.detail=options.detail;}};
  globalThis.dispatchEvent=event=>{detail=event.detail;browser.target.dispatch(event.type,event);};
  const {THREE:engine}=await import(pathToFileURL(path.join(release.outputDir,release.entries.vendor)).href);
  // Vendor fingerprints are shared with the inspection build in this process.
  Object.assign(engine,{WebGLRenderer:THREE.WebGLRenderer,PMREMGenerator:THREE.PMREMGenerator,TextureLoader:THREE.TextureLoader});
  const fetcher=globalThis.fetch,ImageClass=globalThis.Image;
  const cryptoDescriptor=Object.getOwnPropertyDescriptor(globalThis,'crypto');
  Object.defineProperty(globalThis,'crypto',{value:undefined,configurable:true});
  let decoded=0,pending=0,booted=false,completed,rejected;
  const requested=new Set(),loaded=new Promise((resolve,reject)=>{completed=resolve;rejected=reject;});
  const check=()=>setImmediate(()=>{if(booted && pending===0) completed();});
  globalThis.fetch=async url=>{pending++;requested.add(await fs.realpath(fileURLToPath(url)));return new Response(await fs.readFile(fileURLToPath(url)));};
  const timer=setTimeout(()=>rejected(new Error('Boot resources did not settle')),10000);
  globalThis.Image=class {set src(url){fetcher(url).then(async response=>{
    const info=await sharp(await response.arrayBuffer()).metadata();
    assert.equal(response.headers.get('content-type'),'image/'+info.format);
    this.width=info.width;this.height=info.height;this.onload?.();
    decoded++;pending--;check();
  }).catch(rejected);}};
  try {
    await import(pathToFileURL(path.join(release.outputDir,release.entries.game.filename)).href);
    booted=true;check();
    await loaded;
    assert.equal(globalThis.gameApp,undefined);assert.deepEqual(detail,{ready:true});
    assert.ok(decoded>0 && decoded<Object.keys(ASSET_MANIFEST).length);
    for(const key of ['skill_fx_v1','skill_icons_v1','player_loadouts_a_v2','harbor_horizon_v2']) assert.ok(requested.has(await fs.realpath(path.resolve(release.outputDir,release.assets[key].url))),key);
    for(const key of ['lava_flow_v1','volcanic_horizon_v2','crystal_cavern_horizon_v1']) assert.equal(requested.has(await fs.realpath(path.resolve(release.outputDir,release.assets[key].url))),false,key);
  } finally {
    clearTimeout(timer);globalThis.fetch=fetcher;globalThis.Image=ImageClass;browser.frames.clear();
    if(cryptoDescriptor) Object.defineProperty(globalThis,'crypto',cryptoDescriptor);else delete globalThis.crypto;
  }
});
