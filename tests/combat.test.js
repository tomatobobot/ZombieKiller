import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { BreakableProp } from '../src/entities/prop.js';
import { BuffGate } from '../src/entities/gate.js';

installBrowser();
const app = new GameApp({ persist: false, autoStartLoop: false });

function emptyArena() {
  app.startChapter(1);
  for (const group of ['gates', 'doors', 'props', 'enemies']) {
    for (const entity of app[group]) entity.dispose();
    app[group].length = 0;
  }
  app.boss = null;
}

test('bullet collision awards the kill, gold and skill energy through the combat system', () => {
  emptyArena();
  const enemy = app.levels.spawnEnemy('LittleEnemy', 0, 10);
  app.bullets.spawn({ x: 0, y: 0.8, z: 8, vz: 100, dmg: 100 });
  app.combat.updateBullets(0.05);
  assert.equal(enemy.dead, true);
  assert.equal(app.kills, 1);
  assert.equal(app.runGold, 5);
  assert.equal(app.skillEnergy, 4);
  assert.equal(app.bullets.pool.active.length, 0);
});

test('shooting a crate grants its weapon through interactions and updates the UI', () => {
  emptyArena();
  const crate = new BreakableProp(app.scene, { kind: 'weaponCrate', x: 0, z: 10, hp: 1, rewardType: 'weapon', weaponId: 'BingNanBingQiang' });
  app.props.push(crate);
  app.bullets.spawn({ x: 0, y: 0.8, z: 8, vz: 100, dmg: 10 });
  app.combat.updateBullets(0.05);
  assert.equal(crate.dead, true);
  assert.equal(app.player.weaponId, 'BingNanBingQiang');
  app.ui.interface.render();
  assert.match(app.ui.dom.topHud.ariaLabel, /极寒冰枪/);
});

test('a colliding gain gate is consumed only once', () => {
  emptyArena();
  app.player.z = 5;
  const gate = new BuffGate(app.scene, { x: 0, z: 5, width: 2, op: 'addUnit', value: 3 });
  app.gates.push(gate);
  const before = app.player.count;
  app.interactions.update(0.05, 5.6);
  app.interactions.update(0.05, 5.6);
  assert.equal(gate.consumed, true);
  assert.equal(app.player.count, before + 3);
});

test('orbital skill queues delayed strikes and consumes its energy', () => {
  emptyArena();
  app.skillEnergy = 100;
  app.combat.activateSkill();
  assert.equal(app.skillEnergy, 0);
  assert.equal(app.pendingAirstrikes.length, 4);
  for (let frame = 0; frame < 45; frame++) app._updatePlaying(1 / 60);
  assert.equal(app.pendingAirstrikes.length, 0);
});

test('all eight modes advance actual gameplay and the orbital boss runs its locked meteor pattern', () => {
  for (let chapter = 1; chapter <= 8; chapter++) {
    app.startChapter(chapter);
    app.player.addUnits(100);
    app.player.addShield(8);
    for (let frame = 0; frame < 180; frame++) app._updatePlaying(1 / 60);
    assert.ok(app.runTime > 2.9);
    assert.ok(app.player.z > 10);
    assert.ok(Number.isFinite(app.camera.position.z));
  }
  app.startChapter(8);
  app.player.z = app.boss.z - 12;
  app.bosses.cooldown=0;app.bosses.weaponNext=false;
  app._updatePlaying(1 / 60);
  assert.equal(app.boss.theme,'orbital_deck');assert.equal(app.bosses.phase.kind,'meteor');
  assert.equal(app.bosses.phase.shots.length,app.bosses.phase.zones.length);
  assert.ok(app.bosses.phase.shots.every(shot=>shot.overhead && shot.projectile.userData.atlas===app.bossFxArt));
  app.destroy();
});
