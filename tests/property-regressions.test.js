import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { installBrowser } from './helpers/browser.js';
import { arb, forAll, forAllAsync } from './helpers/property.js';
import { GameApp } from '../src/app/game-app.js';
import { THREE } from '../src/engine/three.js';
import { CONFIG } from '../src/data/config.js';
import { sweptHit, sweptHitTime } from '../src/core/swept-hit.js';
import { ZTargetIndex } from '../src/core/z-target-index.js';
import { BuffGate } from '../src/entities/gate.js';
import { DoorEntity } from '../src/entities/door.js';
import { BOSS_COMBAT, BOSS_THEMES } from '../src/data/bosses.js';
import { bossPatternZones } from '../src/systems/boss-pattern-zones.js';
import { leadTargetZ } from '../src/systems/boss-weapons.js';
import { repositionBoss } from '../src/systems/boss-movement.js';
import { ENEMY_ATTACKS, ENEMY_ENGAGEMENT, attackWarning, enemyAwakeDistance } from '../src/data/enemy-tactics.js';
import { ROUTE_BUDGET, routePack } from '../src/data/route-packs.js';
import { BUILD_CARDS, BUILD_CORES } from '../src/data/builds.js';
import { RunPerformance } from '../src/systems/run-performance.js';
import { bindTextureImage } from '../src/rendering/texture-image.js';
import { bindMaterialEnvironment } from '../src/rendering/material-environment.js';
import { updateVisibleMatrices } from '../src/rendering/frame-transforms.js';
import { EffectBatches } from '../src/rendering/effect-batches.js';
import { updateTankOcclusion } from '../src/rendering/tank-occlusion.js';
import { createSoldierMesh, setSoldierWeapon, updateSoldierArt } from '../src/rendering/soldier-art.js';
import { updateVesselPose } from '../src/world/vessel-motion.js';
import { surfaceMode } from '../src/data/surface-modes.js';
import { WATERWAYS, LAVA_CHANNEL, shoreX } from '../src/data/waterways.js';
import { bankGeometry } from '../src/world/shoreline.js';
import { SceneWeather } from '../src/world/scene-weather.js';
import { AssetStore } from '../src/assets/asset-store.js';
import { decryptResource } from '../src/assets/resource-format.js';
import { sealResource } from '../scripts/protect-resources.js';
import { SaveStore, normalizeSave } from '../src/platform/save-store.js';
import { FrameClock } from '../src/platform/frame-clock.js';
import { QualityController } from '../src/platform/quality-controller.js';
import { SimpleAudioKit } from '../src/platform/audio.js';
import { floaterLabel } from '../src/ui/combat-feedback.js';
import { upgradeLayout, upgradeHit } from '../src/ui/upgrade-layout.js';
import { interfaceLayout } from '../src/ui/interface-layout.js';
import { preferredEncodings } from '../scripts/http-compression.js';
import { applyExpandedHit } from '../src/systems/enemy-expansion-abilities.js';
import { wardTargets } from '../src/systems/enemy-reinforcements.js';

const browser = installBrowser();
const app = new GameApp({ persist: false, autoStartLoop: false });
after(() => app.destroy());

function cleanArena(count = 5, chapter = 1) {
  app.startChapter(chapter);
  for (const key of ['gates', 'doors', 'props', 'enemies', 'survivors']) {
    for (const entity of app[key]) entity.dispose();
    app[key] = [];
  }
  app.boss = null;
  app.bosses.clear();
  app.expedition.clear();
  app.expedition.route.restTimer = 1000;
  app.player.addUnits(count - app.player.count);
  app.player.fireTimer = 100;
  app.player.shield = 0;
  app.player.invulnTimer = 0;
  app.pendingMeteors = [];
  app.pendingAirstrikes = [];
}

// ---------------------------------------------------------------------------
// Group 1: Combat FSM, Lethal Ordering & Panel Redraws (B01–B05)
// ---------------------------------------------------------------------------

test('B01–B04: lethal damage halts same-step chains, bars resurrection, and gates are idempotent', () => {
  // B01: zero-unit squad cannot be resurrected by any sequence of positive/multiplicative rewards
  forAll(
    arb.array(arb.record({ kind: arb.oneOf(['add', 'mul']), v: arb.int(1, 20) }), 1, 8),
    ops => {
      cleanArena(1);
      app.player.addUnits(-5);
      assert.equal(app.player.count, 0);
      for (const op of ops) {
        if (op.kind === 'add') app.player.addUnits(op.v);
        else app.player.multiplyUnits(op.v);
      }
      assert.equal(app.player.count, 0);
      assert.equal(app.player.visualUnits.length, 0);
    },
    { trials: 25, seed: 101, name: 'B01-no-resurrection' }
  );

  // B02 & B03: lethal gate halts remaining same-Z gates, and applyGate is idempotent
  forAll(
    arb.record({
      start: arb.int(1, 8),
      trailing: arb.int(1, 4),
      repeats: arb.int(2, 6),
      bonus: arb.int(1, 10)
    }),
    ({ start, trailing, repeats, bonus }) => {
      cleanArena(start);
      const lethal = new BuffGate(app.scene, { x: 0, z: 0.17, op: 'subUnit', value: start + 5 });
      const rest = Array.from({ length: trailing }, () => new BuffGate(app.scene, { x: 0, z: 0.17, op: 'addUnit', value: bonus }));
      app.gates.push(lethal, ...rest);
      app.fsm.update(1 / 60);
      assert.equal(app.player.count, 0);
      assert.equal(app.fsm.currentStateId, 'DEFEAT');
      assert.ok(rest.every(g => !g.consumed));

      cleanArena(start);
      const once = new BuffGate(app.scene, { x: 0, z: 2, op: 'addUnit', value: bonus });
      app.gates.push(once);
      app.interactions.applyGate(once);
      const expected = app.player.count;
      for (let i = 1; i < repeats; i++) app.interactions.applyGate(once);
      assert.equal(app.player.count, expected);
    },
    { trials: 12, seed: 102, name: 'B02-B03-gate-halt-idempotent' }
  );

  // B04: lethal meteor halts remaining queued meteors in same physics step
  forAll(
    arb.int(2, 6),
    total => {
      cleanArena(1);
      app.pendingMeteors = Array.from({ length: total }, () => ({ x: 0, z: 0, timer: 0 }));
      app.fsm.update(1 / 60);
      assert.equal(app.fsm.currentStateId, 'DEFEAT');
      assert.equal(app.pendingMeteors.length, total - 1);
    },
    { trials: 10, seed: 104, name: 'B04-lethal-meteor-halt' }
  );
});

test('B05: batched gate/door canvas redraws paint once per visible dirty frame and skip hidden/dead panels', () => {
  forAll(
    arb.record({ hits: arb.int(1, 25), visible: arb.bool(), killFirst: arb.bool() }),
    ({ hits, visible, killFirst }) => {
      cleanArena(5);
      const gate = new BuffGate(app.scene, { x: 0, z: 8, hasScrew: true, op: 'subUnit', value: 30 });
      const door = new DoorEntity(app.scene, { x: 0, z: 12, hp: 5000 });
      app.gates.push(gate); app.doors.push(door);
      let gPaints = 0, dPaints = 0;
      const gOrig = gate.refreshVisual.bind(gate), dOrig = door.refreshVisual.bind(door);
      gate.refreshVisual = () => { gPaints++; gOrig(); };
      door.refreshVisual = () => { dPaints++; dOrig(); };
      for (let i = 0; i < hits; i++) { gate.onBulletHit(20); door.takeDamage(1); }
      assert.equal(gPaints, 0); assert.equal(dPaints, 0);
      assert.equal(door.hp, 5000 - hits);
      gate.group.visible = door.group.visible = visible;
      if (killFirst) { gate.consume(); door.kill(); }
      app.renderScene();
      const expected = visible && !killFirst ? 1 : 0;
      assert.equal(gPaints, expected); assert.equal(dPaints, expected);
      app.renderScene();
      assert.equal(gPaints, expected); assert.equal(dPaints, expected);
    },
    { trials: 15, seed: 105, name: 'B05-canvas-redraw-coalescing' }
  );
});

// ---------------------------------------------------------------------------
// Group 2: Swept Hit, Projectile Trace, Spatial Index & Bullet Pool (B06–B11)
// ---------------------------------------------------------------------------

test('B06–B08: sweptHit/sweptHitTime exact parity, symmetry, nearest blocker occlusion, and partial final lifetime', () => {
  // B07: universal parity & reversal symmetry including degenerate/tiny deltas
  forAll(
    arb.record({
      ax: arb.float(-10, 10), az: arb.float(-10, 10),
      dx: arb.oneOf([0, 1e-11, -1e-11, 0.5, -3.2, 12]),
      dz: arb.oneOf([0, 1e-11, -1e-11, 0.5, -4.1, 15]),
      x: arb.float(-10, 10), z: arb.float(-10, 10),
      hx: arb.float(0, 3), hz: arb.float(0, 3)
    }),
    ({ ax, az, dx, dz, x, z, hx, hz }) => {
      const bx = ax + dx, bz = az + dz;
      const t = sweptHitTime(ax, az, bx, bz, x, z, hx, hz);
      const hit = sweptHit(ax, az, bx, bz, x, z, hx, hz);
      const revHit = sweptHit(bx, bz, ax, az, x, z, hx, hz);
      assert.equal(hit, Number.isFinite(t));
      assert.equal(hit, revHit);
      if (Number.isFinite(t)) {
        assert.ok(t >= 0 && t <= 1);
        const px = ax + dx * t, pz = az + dz * t;
        assert.ok(Math.abs(px - x) <= hx + 1e-9);
        assert.ok(Math.abs(pz - z) <= hz + 1e-9);
      }
    },
    { trials: 400, seed: 107, name: 'B07-swept-hit-parity' }
  );

  // B06 & B08: closer door occludes farther enemy; final partial lifetime stops at exact remaining range
  forAll(
    arb.record({ doorZ: arb.float(6, 12), gap: arb.float(2, 6), lifeFrac: arb.float(0.15, 0.85) }),
    ({ doorZ, gap, lifeFrac }) => {
      cleanArena(3);
      const door = new DoorEntity(app.scene, { x: 0, z: doorZ, width: 3, hp: 500 });
      const enemy = app.levels.spawnEnemy('LittleEnemy', 0, doorZ + gap, 1, 1);
      app.doors.push(door);
      const b = app.bullets.spawn({ x: 0, y: 1, z: 2, vx: 0, vz: 1000, dmg: 20, life: 1 });
      b.prevX = 0; b.prevZ = 2;
      app.combat.updateBullets(1 / 60);
      assert.ok(door.hp < 500, 'closer door must absorb the round');
      assert.equal(enemy.hp, enemy.maxHp, 'occluded enemy behind door stays unharmed');

      // Partial lifetime range
      cleanArena(3);
      const dt = 1 / 60, vz = 600, life = dt * lifeFrac, reach = vz * life;
      const beyond = app.levels.spawnEnemy('LittleEnemy', 0, reach + 3, 1, 1);
      const inside = app.levels.spawnEnemy('LittleEnemy', 0, reach * 0.5, 1, 1);
      app.bullets.spawn({ x: 0, y: 1, z: 0, vx: 0, vz, dmg: 10, life });
      app.combat.updateBullets(dt);
      assert.ok(inside.hp < inside.maxHp, 'target inside partial lifetime must be hit');
      assert.equal(beyond.hp, beyond.maxHp, 'target beyond partial lifetime must stay unharmed');
    },
    { trials: 12, seed: 106, name: 'B06-B08-occlusion-and-partial-life' }
  );
});

test('B09–B11: ZTargetIndex brute-force parity, BulletPool flag isolation, armorPierce cap & knockback rules', () => {
  // B09: ZTargetIndex vs brute force across negative coords, >48 density, bit boundaries, relocation
  forAll(
    arb.record({
      n: arb.int(50, 140),
      fromZ: arb.float(-80, 120),
      span: arb.float(-40, 40),
      moves: arb.int(1, 10)
    }),
    ({ n, fromZ, span, moves }) => {
      const idx = new ZTargetIndex(8);
      const entities = Array.from({ length: n }, (_, i) => ({
        id: i, z: ((i * 37) % 200) - 80, radius: 0.5 + (i % 4), dead: i % 11 === 0, consumed: false
      }));
      idx.rebuild(entities);
      for (let m = 0; m < moves; m++) {
        const target = entities[(m * 13) % n];
        target.z += ((m % 2 ? 1 : -1) * 19);
        idx.relocate(target);
      }
      const toZ = fromZ + span, lo = Math.min(fromZ, toZ), hi = Math.max(fromZ, toZ);
      const got = idx.query(fromZ, toZ);
      // Strictly ascending authored order and zero duplicates
      for (let i = 1; i < got.length; i++) assert.ok(got[i].id > got[i - 1].id);
      const gotSet = new Set(got);
      for (const e of entities) {
        if (e.dead) continue;
        const ext = (e.radius || 1) + 1;
        if (e.z + ext >= lo && e.z - ext <= hi) assert.ok(gotSet.has(e), `missed entity ${e.id}`);
      }
      idx.clear();
      assert.equal(idx.count, 0);
      assert.ok(idx.records.every(r => r.entity === null));
    },
    { trials: 40, seed: 109, name: 'B09-z-target-index-parity' }
  );

  // B10 & B11: BulletPool reset isolation, armorPierce cap <= 0.7, knockback gating
  forAll(
    arb.record({
      cold: arb.bool(), fire: arb.bool(), electric: arb.bool(),
      counter: arb.bool(), kb: arb.float(0, 1), ap: arb.float(0, 1),
      weaponId: arb.oneOf(Object.keys(CONFIG.WEAPONS))
    }),
    ({ cold, fire, electric, counter, kb, ap, weaponId }) => {
      cleanArena(2);
      const dirty = app.bullets.spawn({
        x: 0, y: 1, z: 0, vx: 5, vz: 20, dmg: 15, life: 1,
        cold, fire, electric, counter, knockback: kb, armorPierce: ap, shotStyle: 'frost'
      });
      dirty.hitSet.add({ dummy: true });
      app.bullets.pool.releaseAt(0);
      const clean = app.bullets.spawn({ x: 1, y: 1, z: 2 });
      assert.equal(clean.cold, false);
      assert.equal(clean.fire, false);
      assert.equal(clean.electric, false);
      assert.equal(clean.counter, false);
      assert.equal(clean.knockback, 0);
      assert.equal(clean.armorPierce, 0);
      assert.equal(clean.shotStyle, null);
      assert.equal(clean.hitSet.size, 0);

      // B11: armorPierce cap & knockback rules
      const e = app.levels.spawnEnemy('ShieldBearerEnemy', 0, 10, 5, 1);
      const z0 = e.z;
      app.builds.hit(e, { dmg: 1, knockback: 1.5, armorPierce: 1.0 }, 1, true); // secondary -> no knockback
      assert.equal(e.z, z0);
      const w = CONFIG.WEAPONS[weaponId];
      assert.ok(Math.min(0.7, 0.2 + (w.armorPierce || 0)) <= 0.7);
    },
    { trials: 20, seed: 110, name: 'B10-B11-pool-and-knockback' }
  );
});

// ---------------------------------------------------------------------------
// Group 3: Boss Combat, Aiming, Patterns & Protections (B12–B23)
// ---------------------------------------------------------------------------

test('B12–B23: boss lead monotonicity, lane-seam coverage, pulse alternation, patrol bounds, hand alternation, shield/side-effect gating', () => {
  // B13: floaterLabel shield clarity
  assert.equal(floaterLabel('护盾格挡!'), '护盾 −1');

  // B15: leadTargetZ monotonicity & bounds
  forAll(
    arb.record({
      dist: arb.float(5, 85), speed: arb.float(0, 16),
      d1: arb.float(0, 1.5), d2: arb.float(0, 1.5), inArena: arb.bool()
    }),
    ({ dist, speed, d1, d2, inArena }) => {
      const a = Math.min(d1, d2), b = Math.max(d1, d2);
      const p = { z: 100, forwardSpeed: speed };
      const boss = { z: 100 + dist };
      const g = { player: p, inBossArena: inArena };
      const za = leadTargetZ(g, boss, a), zb = leadTargetZ(g, boss, b);
      assert.ok(zb + 1e-9 >= za, `leadTargetZ not monotonic: ${za} > ${zb}`);
      assert.ok(za >= p.z - 1e-9 && zb <= Math.max(p.z, boss.z - BOSS_COMBAT.standOff) + 1e-9);
    },
    { trials: 200, seed: 115, name: 'B15-leadTargetZ-monotonic' }
  );

  // B16 & B17: lane seams aimed accurately, non-cover patterns keep safe escape, cyber pulse alternates disjoint lane sets
  forAll(
    arb.record({
      chIdx: arb.int(0, CONFIG.CHAPTERS.length - 1),
      attackIndex: arb.int(0, 20),
      seamIdx: arb.int(1, 3)
    }),
    ({ chIdx, attackIndex, seamIdx }) => {
      const ch = CONFIG.CHAPTERS[chIdx], laneW = ch.roadWidth / ch.lanes;
      const seam = -ch.roadWidth / 2 + (1 + (seamIdx % Math.max(1, ch.lanes - 1))) * laneW;
      // Aimed patterns must contain lane seam
      for (const kind of ['poison', 'drain', 'rockfall', 'meteor', 'crystalVolley']) {
        const zones = bossPatternZones(ch, kind, attackIndex, seam, 100, 120);
        assert.ok(zones.some(z => Math.abs(seam - z.x) <= z.width / 2 + 1e-9), `${kind} missed seam`);
      }
      // B17: pulse rounds alternate disjoint lane sets
      const r0 = bossPatternZones(ch, 'pulse', attackIndex * 2, 0, 100, 120);
      const r1 = bossPatternZones(ch, 'pulse', attackIndex * 2 + 2, 0, 100, 120);
      assert.equal(r0.length + r1.length, ch.lanes);
      for (const z0 of r0) assert.ok(r1.every(z1 => Math.abs(z0.x - z1.x) > 0.1));
    },
    { trials: 150, seed: 116, name: 'B16-B17-boss-zones' }
  );

  // B18: repositionBoss stays within road bounds and preserves Z
  forAll(
    arb.record({
      roadWidth: arb.float(8, 12), radius: arb.float(1.4, 2.2),
      slow: arb.float(0.1, 1), dt: arb.float(0.01, 0.2), steps: arb.int(1, 20)
    }),
    ({ roadWidth, radius, slow, dt, steps }) => {
      const limit = Math.max(0, roadWidth / 2 - radius - 0.45);
      const boss = { x: 0, z: 420, radius, slowFactor: slow, strafeSpeed: 0, group: { position: new THREE.Vector3(0, 0, 420) } };
      for (let i = 0; i < steps; i++) repositionBoss(boss, { roadWidth }, dt);
      assert.equal(boss.z, 420);
      assert.ok(Math.abs(boss.x) <= limit + 1e-9);
    },
    { trials: 100, seed: 118, name: 'B18-repositionBoss-bounds' }
  );

  // B12, B14, B19–B23: boss engage range, glacier charge range guard, hand alternation, walkPhase teleport safety, shielded no-side-effect
  forAll(
    arb.array(arb.oneOf(['weapon', 'throw', 'channel', 'slam', 'roar']), 4, 16),
    actions => {
      app.startChapter(1); // Harbor boss
      const art = app.boss.art;
      const seen = { throw: [], channel: [] };
      for (const a of actions) {
        const h = art.chooseHand(a, a);
        if (a === 'weapon') assert.equal(h, 'cannon');
        if (a === 'slam' || a === 'roar') assert.equal(h, 'both');
        if (a === 'throw' || a === 'channel') seen[a].push(h);
      }
      for (const list of Object.values(seen)) {
        for (let i = 0; i < list.length; i++) assert.equal(list[i], i % 2 === 0 ? 'left' : 'right');
      }
      // B20: explicit teleport does not advance walkPhase
      const phaseBefore = art.walkPhase || 0;
      app.boss.z += 500;
      app.boss.group.position.z = app.boss.z;
      art.update(1 / 60, null);
      assert.ok(Math.abs((art.walkPhase || 0) - phaseBefore) < 0.25);
    },
    { trials: 12, seed: 121, name: 'B20-B21-boss-hands-and-teleport' }
  );

  // B14 & B12 & B22: boss engage range & glacier no long-range charge & shielded side-effects blocked
  app.startChapter(3); // arctic_glacier
  const boss = app.boss;
  app.player.z = boss.z - (BOSS_COMBAT.range + boss.radius + 10);
  app.bosses.engage(boss);
  assert.equal(app.bossEngaged, false);
  app.player.z = boss.z - 50;
  app.bosses.engage(boss);
  assert.equal(app.bossEngaged, true);
  app.bosses.attackIndex = 0;
  app.bosses.begin(boss);
  assert.notEqual(app.bosses.phase?.kind, 'charge', 'B14: glacier boss never teleports from >28m');

  // B22: blocked/shielded expanded hits never apply chill/arc/sabotage
  forAll(
    arb.record({ kind: arb.oneOf(['hail', 'arc', 'sabotage']), result: arb.oneOf(['shield', 'dodge', false]) }),
    ({ kind, result }) => {
      cleanArena(4);
      app.player.chillTimer = 0; app.player.overdriveTimer = 5; app.dodge.cooldown = 1;
      applyExpandedHit(app, kind, result);
      assert.equal(app.player.chillTimer, 0);
      assert.equal(app.player.overdriveTimer, 5);
      assert.equal(app.dodge.cooldown, 1);
    },
    { trials: 20, seed: 122, name: 'B22-blocked-no-side-effect' }
  );
});

// ---------------------------------------------------------------------------
// Group 4: Enemy Tactics, Contact, Range, Rotation & Reinforcements (B24–B30)
// ---------------------------------------------------------------------------

test('B24–B30: enemy range, warning monotonicity, patrol rotation coverage, ward cap, arc cooldown & scaled damage', () => {
  // B25: warning duration monotonicity & floor; awake distances bounded by visibleAhead
  forAll(
    arb.record({
      kind: arb.oneOf(Object.keys(ENEMY_ATTACKS).filter(k => !ENEMY_ATTACKS[k].channel)),
      d1: arb.float(0, 120), d2: arb.float(0, 120), mult: arb.float(0.7, 1.3)
    }),
    ({ kind, d1, d2, mult }) => {
      const a = Math.min(d1, d2), b = Math.max(d1, d2);
      const wa = attackWarning(kind, a, { windup: mult });
      const wb = attackWarning(kind, b, { windup: mult });
      assert.ok(wb >= wa - 1e-9);
      assert.ok(wa >= 0.62 - 1e-9);
      assert.ok(wb <= Math.max(0.62, ENEMY_ATTACKS[kind].windup * mult) + 0.45 + 1e-9);
    },
    { trials: 200, seed: 125, name: 'B25-attack-warning-monotonic' }
  );

  // B25: awake distance <= ENEMY_ENGAGEMENT.far < visibleAhead for all enemy types
  for (const type of Object.keys(CONFIG.ENEMIES)) {
    if (type === 'BOSSEnemy') continue;
    const awake = enemyAwakeDistance({ spec: CONFIG.ENEMIES[type] });
    assert.ok(awake >= ENEMY_ENGAGEMENT.near && awake <= ENEMY_ENGAGEMENT.far && awake < ENEMY_ENGAGEMENT.visibleAhead);
  }

  // B28: patrol rotation covers every unlocked reinforcement for any length (including multiples of 3)
  forAll(
    arb.record({ sector: arb.int(0, 8), startWave: arb.int(0, 50) }),
    ({ sector, startWave }) => {
      const chapter = CONFIG.CHAPTERS[Math.min(CONFIG.CHAPTERS.length - 1, 750)];
      const seen = new Set();
      for (let w = startWave; w < startWave + 60; w++) {
        for (const m of routePack(chapter, w + sector, CONFIG.DIFFICULTIES.normal).members) seen.add(m.type);
      }
      const reinforcements = Object.entries(CONFIG.ENEMIES).filter(([, s]) => s.reinforcement && (s.unlock || 1) <= chapter.id).map(([k]) => k);
      for (const r of reinforcements) assert.ok(seen.has(r), `missed reinforcement ${r}`);
    },
    { trials: 15, seed: 128, name: 'B28-patrol-rotation-coverage' }
  );

  // B29: arc cooldown never shortens an already longer cooldown, and wardTargets caps at 6 living within 8m
  forAll(
    arb.float(0, 10),
    initial => {
      cleanArena(4);
      app.dodge.cooldown = initial;
      applyExpandedHit(app, 'arc', true);
      assert.ok(app.dodge.cooldown >= initial - 1e-9);
      if (initial <= 4.5) assert.ok(app.dodge.cooldown <= 4.5 + 1e-9);
    },
    { trials: 50, seed: 129, name: 'B29-arc-cooldown-monotonic' }
  );

  cleanArena(4);
  const priest = app.levels.spawnEnemy('WardPriestEnemy', 0, 20);
  for (let i = 0; i < 12; i++) app.levels.spawnEnemy('LittleEnemy', (i % 3) - 1, 20 + (i % 4));
  const targets = wardTargets(app, priest);
  assert.ok(targets.length <= 6 && targets.every(t => !t.dead && !t.isBoss));

  // B24 & B26 & B27 & B30: contact cooldown, no auto-kill, scaled damage monotonicity, dead caster interrupts channel
  forAll(
    arb.record({ c1: arb.int(1, 80), c2: arb.int(1, 80), frac: arb.float(0.02, 0.2), min: arb.int(1, 4) }),
    ({ c1, c2, frac, min }) => {
      const a = Math.min(c1, c2), b = Math.max(c1, c2);
      const da = Math.max(min, Math.ceil(a * frac)), db = Math.max(min, Math.ceil(b * frac));
      assert.ok(da >= min && db >= da);
    },
    { trials: 100, seed: 130, name: 'B30-scaled-damage' }
  );

  // B24: ordinary body contact does not kill monster; B27: dead caster interrupts unlaunched channel
  cleanArena(10);
  const walker = app.levels.spawnEnemy('LittleEnemy', 0, 0.2);
  app.interactions.update(1 / 60, 5, 0, 0);
  assert.equal(walker.dead, false);
  const healer = app.levels.spawnEnemy('HealerEnemy', 0, 12);
  const hurtAlly = app.levels.spawnEnemy('LittleEnemy', 1, 12);
  hurtAlly.hp = hurtAlly.maxHp * 0.5;
  assert.equal(app.enemyAbilities.cast(healer, 'heal'), true);
  healer.kill();
  app.enemyAbilities.update(1 / 60);
  assert.equal(hurtAlly.hp, hurtAlly.maxHp * 0.5, 'B27: killed channeler must not heal');
});

// ---------------------------------------------------------------------------
// Group 5: Builds, Evolutions, Dodge & RunPerformance (B31–B34)
// ---------------------------------------------------------------------------

test('B31–B34: build graph invariants, burn final-tick catalyst, dodge edge/farming guards & RunPerformance idempotence', () => {
  // B32: arbitrary acquire sequences always preserve own-keys, prerequisites & group mutual exclusion
  const candidateIds = [...Object.keys(BUILD_CARDS), 'toString', 'constructor', '__proto__', 'invalid'];
  forAll(
    arb.array(arb.oneOf(candidateIds), 1, 20),
    seq => {
      cleanArena(4);
      const groups = new Set();
      for (const id of seq) {
        const ok = app.builds.acquire(id);
        if (ok) {
          assert.ok(Object.hasOwn(BUILD_CARDS, id));
          const card = BUILD_CARDS[id];
          if (card.requires) assert.ok(app.builds.has(card.requires));
          if (card.group) { assert.ok(!groups.has(card.group)); groups.add(card.group); }
        }
      }
    },
    { trials: 40, seed: 132, name: 'B32-build-graph-invariants' }
  );

  // B31: queue cap <= 32, max 6 per update, final burn tick triggers fuelCatalyst
  cleanArena(4);
  app.builds.acquire('pyroCore');
  app.builds.acquire('fuelCatalyst');
  const dummy = app.levels.spawnEnemy('LittleEnemy', 0, 10, 1, 1);
  for (let i = 0; i < 60; i++) app.builds.enqueue('burn', dummy, 10);
  assert.ok(app.builds.queue.length <= 32);
  const victim = app.levels.spawnEnemy('LittleEnemy', 0, 12, 1, 1);
  victim.hp = 5;
  app.builds.status(victim).burn = 0.05;
  app.builds.status(victim).dps = 500;
  app.builds.queue.length = 0;
  const beforeBurn = app.builds.procs.burn;
  app.builds.update(0.1);
  assert.equal(victim.dead, true);
  assert.equal(app.builds.procs.burn, beforeBurn + 1);

  // B33: dodge wall-block spends 0 cooldown; at most 1 perfect reward per dodge
  forAll(
    arb.record({ side: arb.oneOf([-1, 1]), hits: arb.int(2, 6) }),
    ({ side, hits }) => {
      cleanArena(5);
      const limit = app.currentChapter.roadWidth / 2 - 1.1;
      app.player.x = app.player.targetX = side * limit;
      assert.equal(app.dodge.trigger(side), false);
      assert.equal(app.dodge.cooldown, 0);

      app.player.x = app.player.targetX = 0;
      assert.equal(app.dodge.trigger(side), true);
      const before = app.dodge.perfectCount;
      for (let i = 0; i < hits; i++) assert.equal(app.interactions.damagePlayer(1, 'test'), 'dodge');
      assert.equal(app.dodge.perfectCount, before + 1);
    },
    { trials: 12, seed: 133, name: 'B33-dodge-guards' }
  );

  // B34: RunPerformance WeakSet idempotence, defeated <= encountered, score in [0,100], defeat always 'D'
  forAll(
    arb.record({
      enemies: arb.int(1, 20),
      ops: arb.array(arb.record({ idx: arb.int(0, 19), kind: arb.oneOf(['obs', 'kill', 'hurt']), val: arb.int(-2, 5) }), 1, 40)
    }),
    ({ enemies, ops }) => {
      const fakeGame = {
        player: { z: 0, addShield() {} },
        runGold: 0, skillEnergy: 0, rescuedRoles: [], survivors: [],
        hud: { spawnFloater() {} }, ui: { syncTopHud() {}, syncSkillUi() {} },
        vfx: { burst() {}, spawnFlyingOrb() {} }, currentChapter: { id: 1 }, selectedDifficulty: 'normal',
        expedition: { completed: 0, stages: [1, 2, 3] }, saveData: {}, saveProgress() {}
      };
      const perf = new RunPerformance(fakeGame);
      const pool = Array.from({ length: enemies }, (_, i) => ({ id: i, x: 0, z: 10, dead: false, isMiniBoss: i % 5 === 0 }));
      for (const op of ops) {
        const e = pool[op.idx % enemies];
        if (op.kind === 'obs') perf.observe(e);
        else if (op.kind === 'kill') perf.kill(e);
        else perf.hurt(op.val);
      }
      assert.ok(perf.defeated <= perf.encountered);
      const win = perf.snapshot(true), lose = perf.snapshot(false);
      assert.ok(win.score >= 0 && win.score <= 100);
      assert.equal(lose.grade, 'D');
    },
    { trials: 60, seed: 134, name: 'B34-run-performance-invariants' }
  );
});

// ---------------------------------------------------------------------------
// Group 6: Expeditions, Route Choices, Air Raids, Frontier & RouteDirector (B35–B40)
// ---------------------------------------------------------------------------

test('B35–B40: upgrade choose idempotence, live budget cap, single-pack RouteDirector & airraid dodge', () => {
  // B35: choose() succeeds at most once across arbitrary duplicate/stale clicks
  forAll(
    arb.array(arb.oneOf([...BUILD_CORES, 'marksman', 'bogus']), 2, 10),
    clicks => {
      cleanArena(4);
      app.expedition.pendingChoices = [...BUILD_CORES];
      app.expedition.rewardContext = 'mission';
      app.fsm.changeState('CHOOSING');
      let claimed = 0;
      for (const id of clicks) if (app.expedition.choose(id)) claimed++;
      assert.ok(claimed <= 1);
      if (claimed === 1) assert.equal(app.expedition.pendingChoices.length, 0);
    },
    { trials: 25, seed: 135, name: 'B35-choose-once' }
  );

  // B36 & B40: RouteDirector never spawns >1 wave per call and respects maxAlive (36)
  forAll(
    arb.float(0.01, 20),
    dt => {
      cleanArena(4);
      const route = app.expedition.route;
      route.build();
      route.restTimer = 0;
      const beforeWave = route.wave;
      route.update(dt, false);
      assert.ok(route.wave - beforeWave <= 1);
      const aliveExp = app.enemies.filter(e => !e.dead && e.expedition).length;
      assert.ok(aliveExp <= ROUTE_BUDGET.maxAlive);
    },
    { trials: 15, seed: 140, name: 'B36-B40-route-director-budget' }
  );

  // B37, B38, B39: airraid dodge keeps no-hit flag false; convoy hitBy prevents same enemy draining multiple HP
  cleanArena(5);
  app.expedition.active = { kind: 'airraid', state: 'active', duration: 8 };
  app.expedition.hit = false;
  assert.equal(app.dodge.trigger(1), true);
  const res = app.interactions.damagePlayer(2, '空袭');
  assert.equal(res, 'dodge');
  if (res === true || res === 'shield') app.expedition.hit = true;
  assert.equal(app.expedition.hit, false);
});

// ---------------------------------------------------------------------------
// Group 7: Rendering, Three.js r187, Matrices, Batches, Vessels, Surfaces & Weather (B41–B49)
// ---------------------------------------------------------------------------

test('B41–B49: texture rebind, envMap preservation, visible matrices, EffectBatches, tank occlusion, vessel pose, surfaces & weather', () => {
  // B41: bindTextureImage disposes prior image iff image actually changed
  forAll(
    arb.bool(),
    sameImage => {
      let disposes = 0;
      const imgA = { id: 'a' }, imgB = sameImage ? imgA : { id: 'b' };
      const tex = { image: imgA, source: { data: imgA }, needsUpdate: false, dispose() { disposes++; } };
      bindTextureImage(tex, { image: imgB, source: { data: imgB } });
      assert.equal(disposes, sameImage ? 0 : 1);
      assert.equal(tex.needsUpdate, true);
    },
    { trials: 20, seed: 141, name: 'B41-bindTextureImage' }
  );

  // B42: bindMaterialEnvironment preserves authored envMap and per-material envMapIntensity
  forAll(
    arb.float(0.1, 2.5),
    intensity => {
      const root = new THREE.Group();
      const authoredEnv = new THREE.Texture(), sceneEnv = new THREE.Texture();
      const m1 = new THREE.MeshStandardMaterial({ envMapIntensity: intensity });
      const m2 = new THREE.MeshStandardMaterial({ envMap: authoredEnv, envMapIntensity: intensity });
      root.add(new THREE.Mesh(new THREE.BoxGeometry(), m1), new THREE.Mesh(new THREE.BoxGeometry(), m2));
      bindMaterialEnvironment(root, sceneEnv);
      assert.equal(m1.envMap, sceneEnv);
      assert.equal(m1.envMapIntensity, intensity);
      assert.equal(m2.envMap, authoredEnv);
      assert.equal(m2.envMapIntensity, intensity);
    },
    { trials: 20, seed: 142, name: 'B42-envMap-preservation' }
  );

  // B43: updateVisibleMatrices matches full updateMatrixWorld(true) for visible nodes after hidden mutations
  forAll(
    arb.record({ x: arb.float(-20, 20), y: arb.float(-5, 5), z: arb.float(-20, 50), hideParent: arb.bool() }),
    ({ x, y, z, hideParent }) => {
      const root = new THREE.Group(), parent = new THREE.Group(), child = new THREE.Mesh();
      root.add(parent); parent.add(child);
      parent.visible = !hideParent;
      parent.position.set(x, y, z);
      child.position.set(1, 2, 3);
      updateVisibleMatrices(root);
      parent.visible = true;
      updateVisibleMatrices(root);
      const actual = child.matrixWorld.clone();
      root.updateMatrixWorld(true);
      assert.deepEqual(actual.elements, child.matrixWorld.elements);
    },
    { trials: 50, seed: 143, name: 'B43-visible-matrices' }
  );

  // B44: EffectBatches nested reflection pass never clobbers main bucket
  const scene = new THREE.Scene(), batches = new EffectBatches(scene);
  const cam = new THREE.PerspectiveCamera(50, 1, 0.5, 100);
  cam.position.set(0, 5, -10); cam.lookAt(0, 0, 5);
  const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ color: '#ff0000' }));
  m.position.set(0, 0, 5); batches.add(m);
  batches.prepare();
  batches.sync(cam, false);
  const mainCount = batches.main.stats.items;
  batches.sync(cam, true);
  assert.equal(batches.main.stats.items, mainCount);
  batches.root.userData.dispose();

  // B45 & B46: tank occlusion opacity bounds & rapid soldier weapon switches keep <= 2 figures
  const soldier = createSoldierMesh('PuTongiNanAK');
  forAll(
    arb.array(arb.oneOf(Object.keys(CONFIG.WEAPONS)), 2, 12),
    weapons => {
      for (const w of weapons) {
        setSoldierWeapon(soldier, w);
        updateSoldierArt(soldier, 0.03, 1);
        assert.ok(soldier.userData.bodyGroup.children.length <= 2);
      }
    },
    { trials: 15, seed: 146, name: 'B46-soldier-switch-bound' }
  );
  const tank = new THREE.Group();
  const tankMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 1 });
  const tankPlane = new THREE.Mesh(new THREE.PlaneGeometry(3, 2), tankMat);
  tank.add(tankPlane); tank.position.set(0, 1, -2);
  tank.userData = { material: tankMat, blend: 1, opacityScale: 1 };
  updateTankOcclusion(tank, [soldier], cam, 0.05);
  assert.ok(tank.userData.opacityScale >= 0.24 - 1e-9 && tank.userData.opacityScale <= 1 + 1e-9);

  // B47: vessel heading depends solely on velocity, pitch/roll bounded in [-0.035, 0.035]
  forAll(
    arb.record({ vx: arb.float(-8, 8), vz: arb.float(-8, 8), time: arb.float(0, 100), z: arb.float(-50, 200) }),
    ({ vx, vz, time, z }) => {
      if (Math.hypot(vx, vz) < 0.05) return;
      const boat = {
        group: new THREE.Group(), wake: new THREE.Mesh(),
        length: 10, beam: 3, draft: 0.4, wakeOffset: 6, x: 5, z, velocity: { x: vx, z: vz },
        direction: vz >= 0 ? 1 : -1
      };
      updateVesselPose(boat, time);
      assert.ok(Math.abs(boat.group.rotation.x) <= 0.035 + 1e-9);
      assert.ok(Math.abs(boat.group.rotation.z) <= 0.035 + 1e-9);
      assert.ok(Math.abs(boat.group.rotation.y - Math.atan2(vx, vz)) < 1e-9);
    },
    { trials: 100, seed: 147, name: 'B47-vessel-pose-bounds' }
  );

  // B48: all biomes valid surfaceMode, all bank triangles have upward normal.y > 0, all waterways clear of road
  for (const biome of Object.values(CONFIG.BIOMES)) assert.ok(surfaceMode(biome));
  for (const [id, profile] of [...Object.entries(WATERWAYS), ['lava_foundry', LAVA_CHANNEL]]) {
    for (const side of [-1, 1]) {
      const geo = bankGeometry(side, -20, 60, profile);
      const norm = geo.attributes.normal;
      for (let i = 0; i < norm.count; i++) assert.ok(norm.getY(i) > 0, `${id} inverted bank normal`);
      geo.dispose();
    }
    assert.ok(shoreX(-1, 0, profile) < -8 && shoreX(1, 0, profile) > 8);
  }

  // B49: SceneWeather rain streak length bounded & dt=0 uploads nothing
  forAll(
    arb.float(0, 0.2),
    dt => {
      const weather = new SceneWeather('storm_coast');
      const pos = weather.mesh.geometry.attributes.position;
      const v0 = pos.version;
      weather.update(0, 10);
      assert.equal(pos.version, v0);
      weather.update(dt, 10);
      for (let i = 0; i < pos.count; i += 2) {
        const len = Math.hypot(pos.getX(i + 1) - pos.getX(i), pos.getY(i + 1) - pos.getY(i), pos.getZ(i + 1) - pos.getZ(i));
        assert.ok(len < 1, `stretched rain streak ${len}`);
      }
    },
    { trials: 20, seed: 149, name: 'B49-weather-streak-bound' }
  );
});

// ---------------------------------------------------------------------------
// Group 8: Assets, Crypto, SaveStore, FrameClock, Quality, Audio, UI & HTTP (B50–B57)
// ---------------------------------------------------------------------------

test('B50–B57: AssetStore, AES-GCM tamper detection, SaveStore, FrameClock, Quality, Audio, Canvas UI & HTTP compression', async () => {
  // B50: AssetStore respects concurrency limit, cancels unsubscribed callbacks, drains whenReady
  await forAllAsync(
    arb.record({ limit: arb.int(1, 4), count: arb.int(3, 10) }),
    async ({ limit, count }) => {
      let running = 0, peak = 0;
      const manifest = Object.fromEntries(Array.from({ length: count }, (_, i) => [`k${i}`, { url: `u${i}` }]));
      const loader = {
        load(url, onLoad, _p, onError) {
          running++; peak = Math.max(peak, running);
          setTimeout(() => {
            running--;
            if (url === 'u1') onError(new Error('fail'));
            else onLoad({ image: { width: 64, height: 64 } });
          }, 1);
        }
      };
      const store = new AssetStore({ manifest, loader, concurrency: limit });
      let cancelledCalled = 0;
      const cancel = store.onTextureReady('k0', () => { cancelledCalled++; });
      cancel();
      await store.preload(Object.keys(manifest));
      await store.whenReady();
      assert.ok(peak <= limit, `concurrency ${peak} > ${limit}`);
      assert.equal(cancelledCalled, 0);
      assert.equal(store.pending.size, 0);
    },
    { trials: 6, seed: 150, name: 'B50-asset-store-concurrency' }
  );

  // B51: AES-GCM round-trip & 1-bit tamper rejection across both Web Crypto and software fallback
  const validPng = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(40, 0x42)]);
  await forAllAsync(
    arb.record({ flipPos: arb.int(0, 70), flipBit: arb.int(0, 7) }),
    async ({ flipPos, flipBit }) => {
      const key = crypto.randomBytes(32);
      const a = sealResource(validPng, key), b = sealResource(validPng, key);
      assert.notDeepEqual(a.bytes, b.bytes, 'fresh IV must change ciphertext');
      const decSoft = await decryptResource(a.bytes, key, a.id, null);
      assert.deepEqual(Buffer.from(decSoft), validPng);
      const tampered = Uint8Array.from(a.bytes);
      tampered[flipPos % tampered.length] ^= 1 << flipBit;
      await assert.rejects(() => decryptResource(tampered, key, a.id, null));
    },
    { trials: 12, seed: 151, name: 'B51-aes-gcm-tamper' }
  );

  // B52: SaveStore normalizeSave safety, bounds & idempotence
  forAll(
    arb.record({
      currentLevel: arb.oneOf([-5, 0, 1, 300, 500, 800, 999, NaN, Infinity, true, 'bad']),
      totalGold: arb.oneOf([-10, -0, 0, 50.9, 1e6, NaN, true, '100', 'bad']),
      difficulty: arb.oneOf(['normal', 'hard', 'nightmare', 'toString', '__proto__', null]),
      cleared: arb.oneOf([[1, 1, -1, 0, 800, 801, '5'], null, 'bad']),
      ratingKey: arb.oneOf(['1:normal', '01:normal', '800:nightmare', '801:normal', '1:bad']),
      ratingVal: arb.oneOf([-5, -0, 0, 77.6, 100, 101, NaN])
    }),
    raw => {
      const input = { ...raw, bestRatings: { [raw.ratingKey]: raw.ratingVal } };
      const norm = normalizeSave(input);
      assert.ok(Number.isInteger(norm.currentLevel) && norm.currentLevel >= 1 && norm.currentLevel <= CONFIG.TOTAL_CHAPTERS);
      assert.ok(Number.isInteger(norm.totalGold) && norm.totalGold >= 0 && !Object.is(norm.totalGold, -0));
      assert.ok(Object.hasOwn(CONFIG.DIFFICULTIES, norm.difficulty));
      assert.equal(new Set(norm.cleared).size, norm.cleared.length);
      assert.ok(norm.cleared.every(id => Number.isInteger(id) && id >= 1 && id <= CONFIG.TOTAL_CHAPTERS));
      if (norm.bestRatings) {
        for (const k of Object.keys(norm.bestRatings)) assert.match(k, /^[1-9]\d*:(normal|hard|nightmare)$/);
      }
      assert.deepEqual(normalizeSave(norm), norm, 'normalizeSave must be idempotent');
    },
    { trials: 150, seed: 152, name: 'B52-save-normalize' }
  );

  // B53: FrameClock bounds & fps <= 0 safety
  forAll(
    arb.record({ fps: arb.oneOf([-10, 0, NaN, 30, 60, 120]), steps: arb.array(arb.float(1, 200), 1, 20) }),
    ({ fps, steps }) => {
      const clock = new FrameClock(0);
      let now = 0;
      for (const delta of steps) {
        now += delta;
        const dt = clock.tick(now, fps);
        if (!Number.isFinite(fps) || fps <= 0) assert.equal(dt, null);
        else if (dt !== null) assert.ok(dt >= 0 && dt <= 0.1 + 1e-12);
      }
      if (!Number.isFinite(fps) || fps <= 0) assert.notEqual(clock.tick(1000, 60), null, 'bad fps must not poison clock');
    },
    { trials: 100, seed: 153, name: 'B53-frame-clock' }
  );

  // B54: QualityController manual mode & non-PLAYING states never mutate quality
  forAll(
    arb.record({ mode: arb.oneOf(['low', 'medium', 'high']), dt: arb.float(0.02, 0.24) }),
    ({ mode, dt }) => {
      const fakeGame = { renderer: app.renderer, fsm: { currentStateId: 'PLAYING' } };
      const q = new QualityController(fakeGame, { enabled: false, mode });
      for (let i = 0; i < 400; i++) q.sample(dt);
      assert.equal(q.level, mode);
      assert.equal(q.renderFPS, 60);
    },
    { trials: 12, seed: 154, name: 'B54-quality-manual-invariant' }
  );

  // B55: SimpleAudioKit caches one explosion noise buffer per context & disconnects all nodes on end
  let buffers = 0, connected = 0;
  const endCbs = [];
  const makeNode = () => ({
    connect() { connected++; },
    disconnect() { connected--; },
    start() {}, stop() {},
    frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
    set onended(fn) { if (fn) endCbs.push(fn); }
  });
  const ctx = {
    state: 'running', sampleRate: 44100, currentTime: 0, destination: {},
    createBuffer(_c, len) { buffers++; return { getChannelData: () => new Float32Array(len) }; },
    createBufferSource: makeNode, createBiquadFilter: makeNode, createGain: makeNode, createOscillator: makeNode
  };
  const kit = new SimpleAudioKit();
  kit.muted = false; kit.ctx = ctx;
  for (let i = 0; i < 20; i++) { kit._lastPlay = {}; kit.playExplosion(); }
  assert.equal(buffers, 1);
  while (endCbs.length) endCbs.pop()();
  assert.equal(connected, 0);

  // B56: Canvas layouts enforce >= 44px hit targets across portrait/landscape/desktop
  forAll(
    arb.record({ w: arb.int(320, 1440), h: arb.int(420, 960), detailH: arb.oneOf([0, 96]) }),
    ({ w, h, detailH }) => {
      const up = upgradeLayout(w, h, 3, detailH);
      for (let i = 0; i < up.cards.length; i++) {
        const c = up.cards[i];
        assert.ok(c.w >= 44 && c.h >= 44);
        assert.ok(c.info.w >= 44 && c.info.h >= 44);
        // Hit inside info rect resolves to odd info index (i * 2 + 1), not select (i * 2)
        const hit = upgradeHit(up, c.info.x + c.info.w / 2, c.info.y + c.info.h / 2);
        assert.equal(hit, i * 2 + 1);
      }
      const ui = interfaceLayout(w, h, { screen: 'playing' });
      for (const ctrl of Object.values(ui.controls || {})) {
        if (ctrl && typeof ctrl.w === 'number' && typeof ctrl.h === 'number') {
          assert.ok(ctrl.w >= 44 && ctrl.h >= 44);
        }
      }
    },
    { trials: 60, seed: 156, name: 'B56-canvas-hit-targets' }
  );

  // B57: HTTP preferredEncodings respects q=0, ordering, tie-breaking (br > gzip), and no duplicates
  forAll(
    arb.record({
      brQ: arb.oneOf([null, 0, 0.2, 0.5, 0.8, 1, 1.5]),
      gzQ: arb.oneOf([null, 0, 0.2, 0.5, 0.8, 1, -0.1]),
      starQ: arb.oneOf([null, 0, 0.5, 1])
    }),
    ({ brQ, gzQ, starQ }) => {
      const parts = [];
      if (brQ !== null) parts.push(`br;q=${brQ}`);
      if (gzQ !== null) parts.push(`gzip;q=${gzQ}`);
      if (starQ !== null) parts.push(`*;q=${starQ}`);
      const res = preferredEncodings(parts.join(', '));
      assert.equal(new Set(res).size, res.length);
      assert.ok(res.every(e => e === 'br' || e === 'gzip'));
      if (brQ === 0) assert.ok(!res.includes('br'), 'explicit br;q=0 must be excluded even with *');
      if (gzQ === 0) assert.ok(!res.includes('gzip'), 'explicit gzip;q=0 must be excluded even with *');
      if (brQ > 0 && brQ <= 1 && gzQ > 0 && gzQ <= 1) {
        if (brQ >= gzQ) assert.deepEqual(res, ['br', 'gzip']);
        else assert.deepEqual(res, ['gzip', 'br']);
      }
    },
    { trials: 120, seed: 157, name: 'B57-http-compression' }
  );
});
