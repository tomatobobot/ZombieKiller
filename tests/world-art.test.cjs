/* Run with: node --test tests/world-art.test.cjs. Uses real Three.js scene objects;
 * a canvas / renderer shim keeps gameplay checks independent of a GPU or npm. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const root = path.resolve(__dirname, '..');
const THREE = { ...require('../assets/three.min.js') };

const gradient = { addColorStop() {} };
const ctx = new Proxy({}, { get: (_, key) => key === 'measureText' ? text => ({ width: text.length * 10 }) : key.startsWith('create') ? () => gradient : () => {} });
const nodes = new Map();
function node() {
  return { width: 800, height: 600, clientWidth: 800, clientHeight: 600, style: { setProperty() {} },
    classList: { add() {}, remove() {}, toggle() {} }, dataset: {}, addEventListener() {},
    appendChild() {}, querySelectorAll() { return []; }, getContext() { return ctx; } };
}
const document = {
  getElementById(id) { if (!nodes.has(id)) nodes.set(id, node()); return nodes.get(id); },
  createElement: node
};
THREE.WebGLRenderer = class {
  constructor() { this.shadowMap = {}; }
  setPixelRatio() {} setSize() {} render() {}
};
THREE.PMREMGenerator = null;
THREE.TextureLoader = class {
  load(url, done) {
    const data = fs.readFileSync(path.join(root, url));
    const tex = new THREE.Texture({ width: data.readUInt32BE(16), height: data.readUInt32BE(20) });
    if (done) done(tex);
    return tex;
  }
};
const storage = new Map();
const listeners = {};
const sandbox = { console, THREE, document, performance: { now: () => 1000 },
  innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
  localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  addEventListener: (event, fn) => { listeners[event] = fn; }, requestAnimationFrame() {},
  Image: class {}, Uint8Array, Float32Array, Map, Set, Math
};
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const file of ['config', 'audio', 'textures', 'fsm', 'entities', 'world-art', 'hud', 'game']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'js', file + '.js'), 'utf8'), sandbox, { filename: file + '.js' });
}
listeners.DOMContentLoaded();
const DLY = sandbox.DLY;
const app = DLY.game;

test('all 100 chapters have three reachable ground rescues clear of static obstacles', () => {
  for (const ch of DLY.CONFIG.CHAPTERS) {
    app.startChapter(ch.id);
    assert.equal(app.survivors.length, 3, `chapter ${ch.id}`);
    assert.equal(new Set(app.survivors.map(n => n.role)).size, 3);
    const blockers = [...app.gates, ...app.doors, ...app.props];
    for (const npc of app.survivors) {
      assert.ok(Math.abs(npc.x) < ch.roadWidth / 2 - 0.6);
      assert.ok(npc.z >= 10 && npc.z < ch.length - 40);
      if (npc.role !== 'medic') {
        const collision = blockers.some(b => Math.abs(b.z - npc.z) < 9 && Math.abs(b.x - npc.x) < (b.width ? b.width / 2 + 1 : (b.radius || 0.8) + 1));
        assert.equal(collision, false, `chapter ${ch.id} / ${npc.role}`);
      }
    }
  }
});

test('each rescue gives its own reward once, with existing caps respected', () => {
  app.startChapter(1);
  const before = app.player.count;
  for (const npc of app.survivors) {
    app._rescueSurvivor(npc);
    app._rescueSurvivor(npc);
  }
  assert.equal(app.player.count, before + 6);
  assert.equal(app.player.shield, 2);
  assert.equal(app.player.droneCount, 1);
  assert.equal(app.player.fireRateMult, 1.15);
  assert.equal(app.skillEnergy, 20);
  assert.equal(app.rescuedRoles.length, 3);
  app.startChapter(1);
  app.player.shield = 8;
  app.player.fireRateMult = 2.6;
  app.skillEnergy = 95;
  app._rescueSurvivor(app.survivors[0]);
  app._rescueSurvivor(app.survivors[2]);
  assert.equal(app.player.shield, 8);
  assert.equal(app.player.fireRateMult, 2.6);
  assert.equal(app.skillEnergy, 100);
});

test('range, airborne, missed and defeated states cannot accidentally rescue', () => {
  app.startChapter(4);
  const npc = app.survivors[0];
  const count = app.player.count;
  app.player.z = npc.z;
  app.player.x = npc.x;
  app.player.y = 3;
  app._updateSurvivors(0.05);
  assert.equal(npc.rescued, false);
  app.player.y = 0;
  app.player.x = npc.x + 4;
  app._updateSurvivors(0.05);
  assert.equal(npc.rescued, false);
  app.player.z = npc.z + 7;
  app._updateSurvivors(0.05);
  assert.equal(npc.missed, true);
  app._rescueSurvivor(npc);
  assert.equal(app.player.count, count);
  app.player.count = 0;
  app._rescueSurvivor(app.survivors[1]);
  assert.equal(app.player.count, 0);
});

test('pause freezes rescue timers; restart clears NPCs, support and old scenery resources', () => {
  app.startChapter(1);
  const npc = app.survivors[0];
  app._showRadio(npc, false);
  const timer = app.radioTimer;
  app.fsm.changeState('PAUSED');
  app.fsm.update(0.5);
  assert.equal(app.radioTimer, timer);
  const geometry = app.scenery.items[0].plane.geometry;
  let disposed = false;
  geometry.addEventListener('dispose', () => { disposed = true; });
  app._rescueSurvivor(npc);
  app.startChapter(8);
  assert.equal(disposed, true);
  assert.equal(npc.disposed, true);
  assert.equal(app.rescuedRoles.length, 0);
  assert.equal(app.survivors.length, 3);
  assert.equal(app.scene.children.includes(npc.group), false);
});

test('all eight themes have distinct cached horizon cells and bounded weather', () => {
  const textures = new Set();
  for (const biome of DLY.WorldArt.themeOrder) {
    const texture = DLY.WorldArt.horizonTexture(biome);
    textures.add(texture);
    assert.equal(texture, DLY.WorldArt.horizonTexture(biome));
    const ch = DLY.CONFIG.CHAPTERS.find(c => c.biome === biome);
    const scenery = new DLY.ScenerySystem(new THREE.Group(), ch);
    const count = scenery.particles.geometry.attributes.position.count;
    for (let i = 0; i < 100; i++) scenery.update(0.05, i * 0.05, i * 10);
    assert.ok(count <= 100);
    assert.equal(scenery.particles.geometry.attributes.position.count, count);
    assert.equal(scenery.particles.position.z, 990);
    DLY.WorldArt.disposeBranch(scenery.root);
  }
  assert.equal(textures.size, 8);
});

test('bomber uses its own four-frame texture and survivor rows never overlap', () => {
  const enemy = new DLY.EnemyEntity(app.scene, 'BomberEnemy', 0, 10);
  assert.equal(enemy.sheetTex.image, DLY.Assets.textures.zombie_bomber_sheet_v1.image);
  assert.equal(enemy.frames, 4);
  app.startChapter(1);
  for (const npc of app.survivors) {
    const rowOffset = npc.texture.offset.y;
    npc.update(0.05, 0.8, app.player);
    assert.equal(npc.texture.offset.y, rowOffset);
    assert.equal(npc.texture.repeat.x, 0.25);
    assert.equal(npc.texture.repeat.y, 1 / 3);
  }
  enemy.dispose();
});

// Read PNG alpha without an image dependency; checks that generated backgrounds
// are actually transparent rather than just a painted checkerboard / dark matte.
function readPng(file) {
  const data = fs.readFileSync(path.join(root, 'assets', file));
  const width = data.readUInt32BE(16), height = data.readUInt32BE(20);
  assert.equal(data[24], 8);
  assert.equal(data[25], 6, file + ' must be RGBA');
  let p = 8;
  const chunks = [];
  while (p < data.length) {
    const size = data.readUInt32BE(p);
    if (data.toString('ascii', p + 4, p + 8) === 'IDAT') chunks.push(data.subarray(p + 8, p + 8 + size));
    p += size + 12;
  }
  const raw = zlib.inflateSync(Buffer.concat(chunks));
  let previous = Buffer.alloc(width * 4), offset = 0, transparent = 0;
  const corners = [];
  for (let y = 0; y < height; y++) {
    const filter = raw[offset++];
    const row = Buffer.from(raw.subarray(offset, offset + width * 4));
    offset += row.length;
    for (let x = 0; x < row.length; x++) {
      const a = x >= 4 ? row[x - 4] : 0, b = previous[x], c = x >= 4 ? previous[x - 4] : 0;
      let predictor = 0;
      if (filter === 1) predictor = a;
      if (filter === 2) predictor = b;
      if (filter === 3) predictor = Math.floor((a + b) / 2);
      if (filter === 4) {
        const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c);
        predictor = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      row[x] = (row[x] + predictor) & 255;
    }
    for (let x = 3; x < row.length; x += 4) if (row[x] === 0) transparent++;
    if (y === 0 || y === height - 1) corners.push(row[3], row[row.length - 1]);
    previous = row;
  }
  return { width, height, ratio: transparent / (width * height), corners };
}

test('generated cutout assets have genuine alpha and exact atlas divisions', () => {
  for (const [file, cols, rows] of [['roadside_props_v1.png', 4, 2], ['survivors_sheet_v1.png', 4, 3], ['zombie_bomber_sheet_v1.png', 4, 1]]) {
    const png = readPng(file);
    assert.equal(png.width % cols, 0, file);
    assert.equal(png.height % rows, 0, file);
    assert.ok(png.ratio > 0.2, `${file}: transparent fraction ${png.ratio}`);
    assert.ok(png.corners.every(alpha => alpha < 5), `${file}: corner alpha ${png.corners}`);
  }
});
