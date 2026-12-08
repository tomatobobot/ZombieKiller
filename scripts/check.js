import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { transform } from 'esbuild';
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
const srcPrefix = path.join(root, 'src');
const graph = new Map();
await Promise.all(files.map(async file => {
  const source = await fs.readFile(file, 'utf8');
  // In-process native Go ESM syntax check via esbuild instead of spawning N node processes.
  await transform(source, { loader: 'js', sourcefile: file, target: 'esnext' });
  const imports = [...source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(['"])([^'"]+)\1/g)]
    .map(match => match[2]).filter(specifier => specifier.startsWith('.'));
  const dependencies = imports.map(specifier => path.resolve(path.dirname(file), specifier));
  await Promise.all(dependencies.map(dependency => fs.access(dependency)));
  graph.set(file, dependencies);
  if (file.startsWith(srcPrefix)) {
    assert.equal(/\bDLY\b/.test(source), false, `${file}: runtime must use explicit imports`);
  }
}));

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
async function readPngDims(filePath) {
  const fh = await fs.open(filePath, 'r');
  try {
    const header = Buffer.allocUnsafe(24);
    await fh.read(header, 0, 24, 0);
    return [header.readUInt32BE(16), header.readUInt32BE(20)];
  } finally {
    await fh.close();
  }
}
await Promise.all(Object.values(ASSET_MANIFEST).map(spec => fs.access(fileURLToPath(spec.url))));
const art = JSON.parse(await fs.readFile(path.join(root, 'assets/generated-art.json'), 'utf8'));
await Promise.all(art.assets.map(async asset => {
  const key = path.basename(asset.file, '.png');
  if (asset.archived) {
    assert.ok(asset.prompt);
    await fs.access(path.join(root, 'assets', asset.file));
    return;
  }
  const spec = ASSET_MANIFEST[key];
  assert.ok(spec && asset.prompt, `Missing generated asset metadata: ${key}`);
  const grid = spec.grid || { columns: spec.sheet.frames, rows: 1 };
  assert.deepEqual(grid, asset.grid, `Atlas metadata differs for ${key}`);
  const [width, height] = await readPngDims(fileURLToPath(spec.url));
  if (spec.fractionalCells) {
    assert.ok(width / grid.columns >= (spec.minCellSize || 256));
    assert.ok(height / grid.rows >= (spec.minCellSize || 256));
  } else {
    assert.equal(width % grid.columns, 0);
    assert.equal(height % grid.rows, 0);
  }
}));
await Promise.all(['index.html', 'tools/art-review.html'].map(async htmlFile => {
  const html = await fs.readFile(path.join(root, htmlFile), 'utf8');
  await Promise.all([...html.matchAll(/(?:src|href)="(\.[^"]+)"/g)]
    .map(match => fs.access(path.resolve(root, path.dirname(htmlFile), match[1].split('?')[0]))));
}));
console.log(`Checked ${files.length} JS modules, import paths/cycles, ${CONFIG.TOTAL_CHAPTERS} chapters and ${Object.keys(ASSET_MANIFEST).length} assets.`);
