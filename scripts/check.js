import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/data/config.js';
import { ASSET_MANIFEST } from '../src/assets/manifest.js';
import {surfaceMode} from '../src/data/surface-modes.js';

const root = fileURLToPath(new URL('../', import.meta.url));
async function walk(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.map(entry => entry.isDirectory()
    ? walk(path.join(directory, entry.name)) : [path.join(directory, entry.name)]))).flat();
}

const files = (await Promise.all(['src', 'scripts', 'tools', 'tests'].map(dir => walk(path.join(root, dir)))))
  .flat().filter(file => file.endsWith('.js'));
const graph = new Map();
for (const file of files) {
  const syntax = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.stderr);
  const source = await fs.readFile(file, 'utf8');
  const imports = [...source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(['"])([^'"]+)\1/g)]
    .map(match => match[2]).filter(specifier => specifier.startsWith('.'));
  const dependencies = imports.map(specifier => path.resolve(path.dirname(file), specifier));
  for (const dependency of dependencies) await fs.access(dependency);
  graph.set(file, dependencies);
  if (file.startsWith(path.join(root, 'src'))) {
    assert.equal(/\bDLY\b/.test(source), false, `${file}: runtime must use explicit imports`);
  }
}

const visited = new Set(), active = new Set();
function visit(file) {
  assert.ok(!active.has(file), `Circular module dependency at ${path.relative(root, file)}`);
  if (visited.has(file)) return;
  active.add(file);
  for (const dependency of graph.get(file) || []) visit(dependency);
  active.delete(file);
  visited.add(file);
}
for (const file of graph.keys()) visit(file);

assert.equal(CONFIG.CHAPTERS.length, CONFIG.TOTAL_CHAPTERS);
for(const biome of Object.values(CONFIG.BIOMES)) surfaceMode(biome);
for (const [index, chapter] of CONFIG.CHAPTERS.entries()) {
  assert.equal(chapter.id, index + 1);
  assert.ok(Object.hasOwn(CONFIG.BIOMES, chapter.biome), `Unknown biome in chapter ${chapter.id}`);
  assert.ok(Number.isInteger(chapter.lanes) && chapter.lanes > 0);
  for (const key of ['roadWidth', 'length', 'moveSpeed', 'startUnits', 'bossHp']) {
    assert.ok(Number.isFinite(chapter[key]) && chapter[key] > 0, `Invalid ${key} in chapter ${chapter.id}`);
  }
}
for (const spec of Object.values(ASSET_MANIFEST)) await fs.access(fileURLToPath(spec.url));
const art = JSON.parse(await fs.readFile(path.join(root, 'assets/generated-art.json'), 'utf8'));
for (const asset of art.assets) {
  const key = path.basename(asset.file, '.png');
  if (asset.archived) {
    assert.ok(asset.prompt);
    await fs.access(path.join(root, 'assets', asset.file));
    continue;
  }
  const spec = ASSET_MANIFEST[key];
  assert.ok(spec && asset.prompt, `Missing generated asset metadata: ${key}`);
  const grid = spec.grid || { columns: spec.sheet.frames, rows: 1 };
  assert.deepEqual(grid, asset.grid, `Atlas metadata differs for ${key}`);
  const data = await fs.readFile(fileURLToPath(spec.url));
  if (spec.fractionalCells) {
    assert.ok(data.readUInt32BE(16) / grid.columns >= (spec.minCellSize || 256));
    assert.ok(data.readUInt32BE(20) / grid.rows >= (spec.minCellSize || 256));
  } else {
    assert.equal(data.readUInt32BE(16) % grid.columns, 0);
    assert.equal(data.readUInt32BE(20) % grid.rows, 0);
  }
}
for (const htmlFile of ['index.html', 'tools/art-review.html']) {
  const html = await fs.readFile(path.join(root, htmlFile), 'utf8');
  for (const match of html.matchAll(/(?:src|href)="(\.[^"]+)"/g)) {
    await fs.access(path.resolve(root, path.dirname(htmlFile), match[1].split('?')[0]));
  }
}
console.log(`Checked ${files.length} JS modules, import paths/cycles, ${CONFIG.TOTAL_CHAPTERS} chapters and ${Object.keys(ASSET_MANIFEST).length} assets.`);
