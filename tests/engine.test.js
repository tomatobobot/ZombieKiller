import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as engine from 'three';
import { THREE } from '../src/engine/three.js';

test('engine boundary uses the pinned npm ESM package without a global namespace', async () => {
  const pkg = JSON.parse(await fs.readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.dependencies.three, '0.147.0');
  assert.equal(THREE.REVISION, '147');
  assert.equal(THREE.Vector3, engine.Vector3);
  assert.equal(typeof THREE.Reflector, 'function');
  assert.equal(globalThis.THREE, undefined);
  await assert.rejects(fs.access(new URL('../assets/three.min.js', import.meta.url)), { code: 'ENOENT' });
  await assert.rejects(fs.access(new URL('../assets/package.json', import.meta.url)), { code: 'ENOENT' });
});

test('development import map resolves three to the installed npm ESM entry', async () => {
  const page = new URL('../index.html', import.meta.url);
  const html = await fs.readFile(page, 'utf8');
  const match = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  assert.ok(match);
  const map = JSON.parse(match[1]);
  assert.equal(new URL(map.imports.three, page).href, import.meta.resolve('three'));
  await fs.access(new URL(map.imports.three, page));
  await fs.access(new URL(map.imports['three/addons/'] + 'objects/Reflector.js', page));
  assert.equal(new URL(map.imports['@noble/ciphers/']+'aes.js',page).href,import.meta.resolve('@noble/ciphers/aes.js'));
  await fs.access(new URL(map.imports['@noble/ciphers/']+'aes.js',page));
  assert.ok(match.index < html.indexOf('<script type="module"'));
});
