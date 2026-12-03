import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { waveHeight } from '../src/rendering/river-shader.js';

installBrowser();
const app = new GameApp({ persist: false, autoStartLoop: false });
after(() => app.destroy());

test('harbor river reflects the scene and has two-way traffic, bounded bobbing and stern wakes', () => {
  app.startChapter(1);
  const river = app.world.river;
  assert.equal(river.water.isReflector, true);
  assert.equal(river.water.getRenderTarget().width, 512);
  assert.equal(river.boats.length, 8);
  const before = river.boats.map(boat => boat.z);
  app.world.updateEnvironment(2);
  assert.equal(river.water.material.uniforms.time.value, 2);
  for (const [index, boat] of river.boats.entries()) {
    assert.ok(Math.abs(boat.z - before[index] - boat.speed * boat.direction * 2) < 1e-8);
    assert.ok(Math.abs(boat.group.position.y + 6.5 - waveHeight(boat.x, boat.z, river.time)) < 1e-8);
    assert.ok(Math.abs(boat.group.rotation.z) <= 0.02);
    assert.ok(boat.wake.position.z < -boat.length / 2);
    assert.ok(Math.abs(boat.x) > 20);
  }
  river.update(10000);
  assert.equal(river.boats.length, 8);
  assert.ok(river.boats.every(boat => boat.z >= river.minZ && boat.z < river.maxZ));
});

test('pause freezes river, lobby animates once per update and waterfront buildings sit on banks', () => {
  app.startChapter(1);
  const river = app.world.river;
  app.fsm.changeState('PAUSED');
  app.world.updateEnvironment(2);
  assert.equal(river.time, 0);
  app.fsm.changeState('LOBBY');
  const lobby = app.world.river;
  app.world.updateEnvironment(0.1);
  assert.equal(lobby.time, 0.1);
  for (const building of app.worldGroup.children.filter(node => node.name === '滨水建筑')) {
    assert.ok(Math.abs(building.position.x) >= 79);
    assert.ok(Math.abs(building.position.y - building.geometry.parameters.height / 2 + 5.5) < 1e-8);
  }
  assert.equal(lobby.root.children.filter(node => node.name === '河岸').length, 2);
});

test('changing chapters releases the reflection render target and boat geometry exactly once', () => {
  app.startChapter(1);
  const river = app.world.river;
  let targets = 0, geometry = 0;
  river.water.getRenderTarget().addEventListener('dispose', () => targets++);
  river.boats[0].group.children[0].geometry.addEventListener('dispose', () => geometry++);
  app.startChapter(2);
  assert.equal(river.disposed, true);
  assert.equal(app.world.river, null);
  assert.equal(targets, 1);
  assert.equal(geometry, 1);
  const time = river.time;
  river.update(5);
  assert.equal(river.time, time);
  for (const chapter of [3, 4, 5, 6, 7, 8, 300]) {
    app.startChapter(chapter);
    assert.equal(app.world.river, null, `chapter ${chapter} must keep its own terrain`);
  }
  app.startChapter(9);
  assert.ok(app.world.river);
  assert.notEqual(app.world.river, river);
});
