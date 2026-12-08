import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { ENEMIES } from '../src/data/enemies.js';
import { Assets } from '../src/assets/asset-store.js';

installBrowser();
const app = new GameApp({ persist: false, autoStartLoop: false });
after(() => app.destroy());

function arena() {
  app.startChapter(1);
  for (const kind of ['enemies', 'props', 'doors', 'gates', 'survivors']) {
    app[kind].forEach(entity => entity.dispose());
    app[kind].length = 0;
  }
  app.boss = null;
  app.player.addUnits(20);
}

test('twenty-six monster variants animate within their own four-frame atlas cells', () => {
  arena();
  const variants = Object.values(ENEMIES).filter(spec => spec.variant);
  assert.equal(variants.length, 26);
  for (const spec of variants) {
    const enemy = app.levels.spawnEnemy(spec.id, 0, 22);
    assert.equal(enemy.sheetTex.image, Assets.textures[spec.atlas.key].image);
    assert.equal(enemy.sheetTex.repeat.x, 1 / spec.atlas.columns);
    assert.equal(enemy.sheetTex.repeat.y,spec.atlas.frameRects?spec.atlas.frameRects[0][3]/spec.atlas.sourceSize[1]:1/spec.atlas.rows);
    const row = enemy.sheetTex.offset.y;
    for (let frame = 0; frame < 120; frame++) {
      enemy.update(1 / 60, frame / 60, 0, 0, 5.6, app.vfx);
      assert.equal(enemy.sheetTex.offset.y, row);
      assert.ok(enemy.sheetTex.offset.x >= spec.atlas.column / spec.atlas.columns);
      assert.ok(enemy.sheetTex.offset.x <= (spec.atlas.column + 3) / spec.atlas.columns);
      assert.ok(Math.abs(enemy.x) <= 5.6 - enemy.radius);
    }
  }
});

test('shield armor absorbs damage, can be broken, and collision/crushing still kills it once', () => {
  arena();
  const enemy = app.levels.spawnEnemy('ShieldEnemy', 0, 10);
  const hp = enemy.hp, armor = enemy.armor;
  enemy.takeDamage(10);
  assert.equal(enemy.hp, hp - 3.5);
  assert.equal(enemy.armor, armor - 6.5);
  enemy.takeDamage(0, 0.25, 3);
  assert.equal(enemy.armor, armor - 6.5);
  assert.equal(enemy.slowTimer, 3);
  app.combat.damageEnemy(enemy, enemy.hp + enemy.armor + 1);
  assert.equal(enemy.dead, true);
  assert.equal(enemy.armor, 0);
  const gold = app.runGold;
  app.combat.damageEnemy(enemy, 1000);
  assert.equal(app.runGold, gold);
  const collision = app.levels.spawnEnemy('ShieldEnemy', 0, 0);
  app.player.enableBulldozer();
  app.interactions.update(0.01, 5.6);
  assert.equal(collision.dead, true);
});

test('runners sprint and chargers telegraph before a committed, bounded dash', () => {
  arena();
  const runner = app.levels.spawnEnemy('RunnerEnemy', 0, 12);
  const normal = app.levels.spawnEnemy('LittleEnemy', 0, 12);
  runner.update(0.05, 0, 0, 0, 5.6);
  normal.update(0.05, 0, 0, 0, 5.6);
  assert.ok(runner.z < normal.z);
  const charger = app.levels.spawnEnemy('ChargerEnemy', 0, 20);
  app.player.x=1;app.enemyAbilities.clear();
  assert.equal(app.enemyAbilities.cast(charger,'rush'),true);
  assert.equal(charger.chargeState, 'windup');
  assert.equal(charger.z, 20);
  const cast=app.enemyAbilities.pending[0],lockedX=cast.x;
  app.player.x=-4;app.enemyAbilities.update(cast.total+.01);
  assert.equal(charger.chargeState, 'dash');
  assert.equal(cast.x,lockedX,'dash must not retarget after warning');
  const before = charger.z;
  app.enemyAbilities.update(.05);
  assert.ok(before - charger.z > charger.speed * 0.05 * 2);
});

test('ranged attacks warn at a fixed point, can be dodged and cannot hit airborne players', () => {
  for (const dodge of ['sidestep', 'airborne', 'hit']) {
    arena();
    const enemy = app.levels.spawnEnemy('SpitterEnemy', 0, 20);
    enemy.abilityCooldown = 100;
    assert.equal(app.enemyAbilities.cast(enemy, 'spit'), true);
    const cast = app.enemyAbilities.pending[0];
    assert.ok(cast.projectile);assert.equal(cast.marker,undefined);
    app.player.z = cast.z;
    if (dodge === 'sidestep') app.player.x = cast.x + 3;
    if (dodge === 'airborne') app.player.y = 3;
    const before = app.player.count;
    app.enemyAbilities.update(1.11);
    assert.equal(app.player.count, before - (dodge === 'hit' ? 2 : 0));
    assert.equal(app.enemyAbilities.pending.length, 0);
    assert.equal(app.enemyAbilities.hazards.length,1,'the warned impact leaves a short-lived poison pool');
    app.enemyAbilities.update(2.3);
    assert.equal(app.enemyAbilities.root.children.length,0);
  }
});

test('frost briefly slows fire rate, shields block the status and restart clears it', () => {
  for (const shield of [false, true]) {
    arena();
    const enemy = app.levels.spawnEnemy('FrostEnemy', 0, 20);
    enemy.abilityCooldown = 100;
    if (shield) app.player.addShield(1);
    app.enemyAbilities.cast(enemy, 'frost');
    app.player.z = app.enemyAbilities.pending[0].z;
    app.enemyAbilities.update(1.11);
    assert.equal(app.player.chillTimer, shield ? 0 : 3);
    assert.equal(app.player.getEffectiveFireRateMult(), shield ? 1 : 0.7);
    app.player.update(3.1, 3.1, 5.6);
    assert.equal(app.player.getEffectiveFireRateMult(), 1);
    app.startChapter(1);
    assert.equal(app.player.chillTimer, 0);
  }
});

test('ranged aim leads automatic forward motion, so a straight run does not bypass every attack', () => {
  arena();
  const enemy = app.levels.spawnEnemy('SpitterEnemy', 0, 24);
  enemy.abilityCooldown = 100;
  app.player.update(0.01, 0, 5.6, 11);
  app.enemyAbilities.cast(enemy, 'spit');
  const cast = app.enemyAbilities.pending[0];
  assert.equal(cast.z, 11 * cast.total);
  const before = app.player.count;
  for (let frame = 0; frame < 23; frame++) {
    app.player.z += 11 * 0.05;
    app.enemyAbilities.update(0.05);
  }
  assert.equal(app.player.count, before - 2);
});

test('healers only heal living nearby allies and killing a caster interrupts its channel', () => {
  for (const interrupt of [false, true]) {
    arena();
    const healer = app.levels.spawnEnemy('PlagueMedicEnemy', 0, 20);
    healer.abilityCooldown = 100;
    const ally = app.levels.spawnEnemy('LittleEnemy', 0, 23);
    const far = app.levels.spawnEnemy('LittleEnemy', 0, 45);
    const dead = app.levels.spawnEnemy('LittleEnemy', 0, 23);
    ally.hp = far.hp = 20;
    dead.kill();
    app.enemyAbilities.cast(healer, 'heal');
    if (interrupt) healer.kill();
    app.enemyAbilities.update(1.3);
    assert.equal(ally.hp, interrupt ? 20 : 20 + ally.maxHp * 0.1);
    assert.equal(far.hp, 20);
    assert.equal(dead.hp, 0);
    assert.equal(app.enemyAbilities.pending.length, 0);
  }
});

test('summons have per-caster and scene limits; pause and restart freeze/clear all casts', () => {
  arena();
  const summoner = app.levels.spawnEnemy('SummonerEnemy', 0, 22);
  summoner.abilityCooldown = 100;
  for (let pulse = 0; pulse < 5; pulse++) {
    app.enemyAbilities.cast(summoner, 'summon');
    app.enemyAbilities.update(1.3);
    app.enemyAbilities.update(.5);
  }
  assert.equal(summoner.summons, 6);
  assert.equal(app.enemies.length, 7);
  app.enemyAbilities.cast(summoner, 'summon');
  const pending = app.enemyAbilities.pending[0];
  app.fsm.changeState('PAUSED');
  app.fsm.update(0.5);
  assert.equal(pending.timer, pending.total);
  app.startChapter(2);
  assert.equal(app.enemyAbilities.pending.length, 0);
  assert.equal(app.enemyAbilities.root.children.length, 0);
  assert.equal(summoner.casting, false);
});
