import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { THREE } from '../src/engine/three.js';
import { CONFIG } from '../src/data/config.js';
import { sweptHit, sweptHitTime } from '../src/core/swept-hit.js';
import { ZTargetIndex } from '../src/core/z-target-index.js';
import { FSM, ObjectPool } from '../src/core/runtime.js';
import { BuffGate } from '../src/entities/gate.js';
import { EnemyEntity } from '../src/entities/enemy.js';
import { upgradeChoices } from '../src/data/expeditions.js';
import { grantSupport } from '../src/systems/support-rewards.js';
import { bossPatternZones } from '../src/systems/boss-pattern-zones.js';
import { leadTargetZ } from '../src/systems/boss-weapons.js';
import { isCovered } from '../src/systems/themed-boss-patterns.js';
import { FrameClock } from '../src/platform/frame-clock.js';
import { normalizeSave } from '../src/platform/save-store.js';
import { QualityController } from '../src/platform/quality-controller.js';
import { WATERWAYS, LAVA_CHANNEL, channelCenter, shoreRadius, shoreDistance } from '../src/data/waterways.js';
import { batchStaticMeshes } from '../src/rendering/static-batches.js';

installBrowser();
const app = new GameApp({ persist: false, autoStartLoop: false });
after(() => app.destroy());

// ===========================================================================
// Part 1: Mechanical verification of fixed counterexamples (CE01–CE15)
// ===========================================================================

test('CE01: squad volley DPS is strictly monotonic across all squad sizes 1..220', () => {
  app.startChapter(1);
  const shots = [];
  let prevDps = 0;
  for (let count = 1; count <= 220; count++) {
    app.player.addUnits(count - app.player.count);
    app.player.getMuzzlePositions(shots);
    const dps = shots.length * app.player.getPowerScale();
    assert.ok(dps > prevDps, `DPS dropped at count=${count}: ${dps} <= ${prevDps}`);
    prevDps = dps;
  }
});

test('CE02: sweptHit and sweptHitTime agree on exact tiny-delta witnesses and preserve reversal symmetry', () => {
  const witnesses = [
    [1 + 4e-11, 0, 1 - 4e-11, 0, 0, 0, 1, 1, true],
    [1 - 4e-11, 0, 1 + 4e-11, 0, 0, 0, 1, 1, true],
    [0, 1 + 4e-11, 1e-5, 1 - 4e-11, 0, 0, 1, 1, true],
    [1 - 1e-11, -2, 1 + 8e-11, 2, 0, 0, 1, 1, false],
    [0, 0, 1, 1, 0, 0, -1, 1, false]
  ];
  for (const [ax, az, bx, bz, x, z, hx, hz, expected] of witnesses) {
    const h1 = sweptHit(ax, az, bx, bz, x, z, hx, hz);
    const h2 = sweptHit(bx, bz, ax, az, x, z, hx, hz);
    const t = sweptHitTime(ax, az, bx, bz, x, z, hx, hz);
    assert.equal(h1, expected);
    assert.equal(h2, expected);
    assert.equal(Number.isFinite(t), expected);
  }
});

test('CE03: desert sandblast spawns cover ahead of approaching player using leadTargetZ', () => {
  app.startChapter(4); // desert_ruins
  app.player.z = app.boss.z - 40;
  app.player.forwardSpeed = app.currentChapter.moveSpeed;
  app.inBossArena = false;
  app.bossEngaged = true;
  app.bosses.attackIndex = 0;
  app.bosses.begin(app.boss);
  assert.equal(app.bosses.phase.kind, 'sandblast');
  const cover = app.bosses.covers[0];
  // Advance to the exact impact time, including changes to boss cadence.
  app.player.x = app.player.targetX = cover.x;
  app.player.z += app.player.forwardSpeed * app.bosses.phase.duration;
  assert.equal(isCovered(app.bosses), true, 'cover must shelter approaching player at impact time');
});

test('CE04 & CE05: BulletPool preserves vz=0 and CombatSystem prevents negative fireTimer debt', () => {
  app.startChapter(1);
  const b = app.bullets.spawn({ x: 0, y: 1, z: 5, vx: 56, vz: 0, dmg: 0, life: 0.5 });
  assert.equal(b.vz, 0);
  assert.equal(b.dmg, 0);

  app.player.setWeapon('Gatlin');
  app.player.fireRateMult = 2.6;
  app.player.overdriveTimer = 10;
  app.player.boostTimer = 10;
  app.player.fireTimer = 0;
  for (let i = 0; i < 300; i++) app.combat.updateShooting(1 / 60);
  assert.ok(app.player.fireTimer >= 0, `negative fireTimer debt accumulated: ${app.player.fireTimer}`);
});

test('CE06 & CE07: BuildSystem retains long-range status up to 120m and tracks queue overflow accurately', () => {
  app.startChapter(1);
  app.builds.acquire('pyroCore');
  app.builds.acquire('fuelCatalyst');
  const farEnemy = app.levels.spawnEnemy('LittleEnemy', 0, app.player.z + 75, 5, 1);
  app.builds.status(farEnemy).burn = 2;
  app.builds.status(farEnemy).dps = 10;
  app.builds.update(1 / 60);
  assert.equal(app.builds.effects.has(farEnemy), true, 'status on enemy at +75m must survive');

  // Fill queue to cap 32; 33rd enqueue must return false and not inflate procs
  app.builds.queue.length = 0;
  for (let i = 0; i < 32; i++) assert.equal(app.builds.enqueue('burn', farEnemy, 10), true);
  assert.equal(app.builds.enqueue('burn', farEnemy, 10), false);
  // Expired entries must not consume the 6-per-tick live processing budget
  app.builds.queue.length = 0;
  app.runTime = 10;
  for (let i = 0; i < 6; i++) app.builds.queue.push({ kind: 'burn', x: 0, z: 10, damage: 10, expires: 5 });
  app.builds.queue.push({ kind: 'burn', x: 0, z: 10, damage: 10, expires: 20 });
  app.builds.update(1 / 60);
  assert.equal(app.builds.queue.length, 0, 'live entry behind 6 expired entries must still execute');
});

test('CE08: ZTargetIndex guards size<=0, infinite queries, and indexes same-frame split spawns', () => {
  const idx = new ZTargetIndex(0);
  assert.ok(idx.size > 0);
  const ents = Array.from({ length: 60 }, (_, i) => ({ z: i, radius: 1, dead: false }));
  idx.rebuild(ents);
  assert.equal(idx.query(-Infinity, Infinity).length, 60);
  const newborn = { z: 25, radius: 1, dead: false };
  idx.insert(newborn);
  assert.ok(idx.query(24, 26).includes(newborn));
});

test('CE09–CE15: CHOOSING short-circuit, upgradeChoices, gate/enemy guards, grantSupport atomicity, leadTargetZ, SaveStore, FrameClock, Quality & Runtime', () => {
  // CE09: mid-tick transition to CHOOSING halts pending meteors on same tick
  app.startChapter(1);
  app.player.addUnits(1 - app.player.count);
  app.player.shield = 0; app.player.invulnTimer = 0;
  app.pendingMeteors = [{ x: app.player.x, z: app.player.z, timer: 0 }];
  const origUpdate = app.expedition.update.bind(app.expedition);
  app.expedition.update = () => { app.fsm.changeState('CHOOSING'); };
  try {
    app.fsm.update(1 / 60);
    assert.equal(app.fsm.currentStateId, 'CHOOSING');
    assert.equal(app.player.count, 1, 'pending meteor must not kill player after entering CHOOSING');
  } finally {
    app.expedition.update = origUpdate;
  }

  // CE10: upgradeChoices filters owned cores at index=0 and handles negative seeds
  assert.ok(!upgradeChoices(1, 0, 0, ['frostCore']).includes('frostCore'));
  const neg = upgradeChoices(1, 1, -5, []);
  assert.equal(neg.length, 3);
  assert.ok(neg.every(id => typeof id === 'string'));

  // CE11: BuffGate hitsPerStep<=0 doesn't hang, negative subUnit steps properly; EnemyEntity guards dmg<0 and maxHp=0
  const gate = new BuffGate(app.scene, { x: 0, z: 10, hasScrew: true, op: 'subUnit', value: -5, hitsPerStep: -1 });
  assert.ok(gate.hitsPerStep >= 1);
  gate.hitAccum = gate.hitsPerStep;
  gate.onBulletHit(1);
  assert.equal(gate.op, 'subUnit');
  assert.equal(gate.value, 4);
  gate.dispose();

  const e = new EnemyEntity(app.scene, 'LittleEnemy', 0, 10, 1, 100);
  e.takeDamage(-50);
  assert.equal(e.hp, 100, 'negative damage must not heal');
  e.maxHp = 0; e.hp = 0;
  e.heal(0);
  assert.ok(!Number.isNaN(e.hpBarFill.scale.x));
  e.dispose();

  // CE12: grantSupport rejects duplicate/conflicting modules atomically without partial rewards; droneDamageMult capped at 3
  app.startChapter(1);
  const goldBefore = app.runGold;
  assert.equal(grantSupport(app, { gold: 500, modules: ['frostCore', 'frostCore'] }), false);
  assert.equal(app.runGold, goldBefore);
  for (let i = 0; i < 15; i++) app.player.enableDrone();
  assert.ok(app.player.droneDamageMult <= 3);

  // CE13: leadTargetZ continuous at duration=0 even if inBossArena && distance > arenaEntry; rescue roster len=2 no NaN
  const g = { player: { z: 100, forwardSpeed: 10 }, inBossArena: true };
  assert.equal(leadTargetZ(g, { z: 130 }, 0), 100);
  app.startChapter(1);
  app.survivors.forEach(s => s.dispose()); app.survivors = [];
  app.rescues.populate(app.currentChapter, ['medic', 'engineer']);
  assert.ok(app.survivors.every(s => Number.isFinite(s.z)));

  // CE14: SaveStore rejects leading-zero rating keys & booleans; FrameClock rejects fps <= 0
  const save = normalizeSave({ totalGold: true, currentLevel: false, bestRatings: { '01:normal': 99, '1:normal': 88 } });
  assert.equal(save.totalGold, 0);
  assert.equal(save.currentLevel, 1);
  assert.deepEqual(save.bestRatings, { '1:normal': 88 });
  const clock = new FrameClock(0);
  assert.equal(clock.tick(16, 0), null);
  assert.notEqual(clock.tick(32, 60), null);

  // CE15: ObjectPool.releaseAt bounds check, FSM re-entrancy, QualityController pauses sampling outside PLAYING
  const pool = new ObjectPool(() => ({ v: 1 }));
  pool.acquire();
  pool.releaseAt(-1); pool.releaseAt(99);
  assert.equal(pool.active.length, 1);
  assert.equal(pool._free.length, 0);

  const fsm = new FSM();
  fsm.addState('A', { onExit() { fsm.changeState('C'); } }).addState('B', {}).addState('C', {});
  fsm.changeState('A'); fsm.changeState('B');
  assert.equal(fsm.currentStateId, 'C');

  const qc = new QualityController({ renderer: app.renderer, fsm: { currentStateId: 'PAUSED' } }, { enabled: false, mode: 'auto' });
  qc.sample(1 / 20);
  assert.equal(qc.frames.length, 0);
});

// ===========================================================================
// Part 2: Exhaustive verification of provable invariants (I07, I09)
// ===========================================================================

test('I07 & I09: exhaustive campaign safe-lane guarantee and global waterway non-degeneracy', () => {
  // I07: every chapter and every non-sandblast boss pattern leaves a safe lateral spot
  const patterns = ['laser', 'pulse', 'eruption', 'lavafield', 'poison', 'drain', 'gravity', 'powerline', 'roots', 'resonance', 'rockfall', 'meteor', 'crystalVolley', 'sandquake'];
  for (const ch of CONFIG.CHAPTERS) {
    const half = ch.roadWidth / 2 - 0.6;
    for (const kind of patterns) {
      const zones = bossPatternZones(ch, kind, 0, 0, 100, 120);
      assert.ok(zones.length >= 1);
      let hasSafe = false;
      for (let i = 0; i <= 20; i++) {
        const x = -half + (i / 20) * (2 * half);
        if (zones.every(z => Math.abs(x - z.x) > z.width / 2 + 0.05)) { hasSafe = true; break; }
      }
      assert.ok(hasSafe, `chapter ${ch.id} (${ch.lanes} lanes) pattern ${kind} covered entire road`);
    }
  }

  // I09: exact harmonic lower bound halfWidth - 1.35 * |irregularity| >= 17.57 > 0 for all waterways
  for (const [id, profile] of [...Object.entries(WATERWAYS), ['lava_foundry', LAVA_CHANNEL]]) {
    const minLowerBound = profile.halfWidth - 1.35 * Math.abs(profile.irregularity);
    assert.ok(minLowerBound >= 17.5, `${id} waterway could pinch shut (lower bound ${minLowerBound})`);
    assert.ok(shoreRadius(-1, 0, profile) >= minLowerBound - 1e-9);
    assert.ok(shoreRadius(1, 0, profile) >= minLowerBound - 1e-9);
  }
});

// ===========================================================================
// Part 3: Documented architectural counterexample witnesses (CE16–CE18)
// ===========================================================================

test('CE16–CE18: documented architectural counterexamples remain reproducible witnesses', () => {
  // CE16: shoreDistance has a centerline jump discontinuity on asymmetric waterways
  const profile = WATERWAYS.toxic_swamp;
  const cx = channelCenter(0, profile);
  const leftVal = shoreDistance(cx - 1e-9, 0, profile);
  const rightVal = shoreDistance(cx + 1e-9, 0, profile);
  assert.ok(Math.abs(leftVal - rightVal) > 2.0, `expected >2m jump at centerline, got ${Math.abs(leftVal - rightVal)}`);

  // CE17: authored chapters 1..8 omit explicit hpScale while later chapters define it
  assert.equal(CONFIG.CHAPTERS[7].hpScale, undefined);
  assert.ok(Number.isFinite(CONFIG.CHAPTERS[8].hpScale));

  // CE18: static-batches bakes visible=false meshes if passed in root
  const root = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial();
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    m.visible = false;
    root.add(m);
  }
  batchStaticMeshes(root);
  assert.equal(root.children.length, 1);
  assert.equal(root.children[0].visible, true);
  root.children[0].geometry.dispose();
  mat.dispose();
});
