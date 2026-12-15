import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { CONFIG } from '../src/data/config.js';
import { roles, chapterRoles, survivorArt } from '../src/data/survivors.js';
import { SUPPORT_ITEMS } from '../src/data/support-items.js';
import { Assets } from '../src/assets/asset-store.js';
import {chapterArt} from '../src/assets/scene-assets.js';
import {PLAYER_LOADOUTS} from '../src/data/player-art.js';
import { normalizeSave, SaveStore } from '../src/platform/save-store.js';

installBrowser();
const app = new GameApp({ persist: false, autoStartLoop: false });
after(() => app.destroy());

function emptyArena() {
  app.selectedDifficulty = 'normal';
  app.startChapter(1);
  for (const group of ['gates', 'doors', 'props', 'enemies', 'survivors']) {
    app[group].forEach(entity => entity.dispose());
    app[group].length = 0;
  }
  app.boss = null;
}

function rewardState() {
  const p = app.player;
  return [p.count, p.shield, p.damageMult, p.fireRateMult, p.droneCount, p.droneDamageMult,
    p.hasTank, p.hasBulldozer, p.overdriveTimer, p.magnetTimer, app.skillEnergy, app.runGold, app.pendingAirstrikes.length];
}

test('all 1000 chapters generate in three difficulties with bounded enemies, valid rescues and unlocked pickups', () => {
  assert.equal(CONFIG.TOTAL_CHAPTERS, 1000);
  assert.equal(CONFIG.CHAPTERS.length, CONFIG.TOTAL_CHAPTERS);
  const foundRoles = new Set(), foundItems = new Set(), foundMonsters = new Set(),foundWeapons=new Set();
  for (const difficulty of Object.keys(CONFIG.DIFFICULTIES)) {
    app.selectedDifficulty = difficulty;
    for (const chapter of CONFIG.CHAPTERS) {
      app.startChapter(chapter.id);
      assert.equal(app.currentChapter.id, chapter.id);
      // The selected chapter must be playable immediately after the lobby
      // reaches 100%, with no speculative preloads from a different route.
      const required=new Set(app.enemies.map(enemy=>enemy.sheetKey));
      for(const npc of app.survivors) required.add(npc.art.asset);
      if(chapter.startingWeapon) required.add(PLAYER_LOADOUTS[chapter.startingWeapon].key);
      app.expedition.crossing.view?.root.traverse(node=>{
        for(const material of [node.material].flat()) {
          const key=material?.map?.userData.asset;
          if(key && key!=='passage_fx_v1') required.add(key);
        }
      });
      assert.deepEqual(chapterArt(chapter),required,`lobby art for chapter ${chapter.id}/${difficulty}`);
      assert.equal(app.enemies.filter(enemy => enemy.isBoss).length, 1);
      assert.ok(app.boss.maxHp > 0 && Number.isFinite(app.boss.maxHp));
      assert.ok(app.enemies.length < 850, `chapter ${chapter.id}/${difficulty}: ${app.enemies.length} enemies`);
      const caches=app.props.filter(prop=>prop.arsenalCache);
      assert.equal(caches.length,chapter.id>=75?1:0,`chapter ${chapter.id}/${difficulty} weapon cache`);
      for(const prop of app.props.filter(prop=>prop.rewardType==='weapon')) {
        assert.ok(Object.hasOwn(CONFIG.WEAPONS,prop.weaponId));
        const weapon=CONFIG.WEAPONS[prop.weaponId];
        assert.ok(!weapon.unlock || weapon.unlock<=chapter.id);
        foundWeapons.add(prop.weaponId);
      }
      for (const enemy of app.enemies.filter(enemy => enemy.spec.variant)) {
        assert.ok(enemy.spec.unlock <= chapter.id);
        assert.ok(!enemy.spec.through || chapter.id<=enemy.spec.through);
        foundMonsters.add(enemy.typeId);
      }
      assert.deepEqual(app.survivors.map(npc => npc.role), chapterRoles(chapter));
      for (const npc of app.survivors) {
        assert.ok(npc.spec.unlock <= chapter.id);
        assert.equal(npc.texture.image, Assets.textures[survivorArt(npc.role).asset].image);
        foundRoles.add(npc.role);
      }
      const pickups = app.props.filter(prop => SUPPORT_ITEMS[prop.kind]);
      if (chapter.id >= 9) assert.ok(pickups.length >= 1 && pickups.length <= 8, `chapter ${chapter.id} support pickups`);
      for (const pickup of pickups) {
        foundItems.add(pickup.kind);
        assert.ok(SUPPORT_ITEMS[pickup.kind].unlock <= chapter.id);
        assert.equal(pickup.isShootable(), false);
        assert.ok(pickup.z >= 35 && pickup.z <= chapter.length - 45);
        if (chapter.mode === 'GP2003') assert.ok(pickup.z <= 96 || pickup.z >= 178);
        const blocked = [...app.gates, ...app.doors, ...app.props.filter(p => p !== pickup)].some(b =>
          Math.abs(b.z - pickup.z) < 7 && Math.abs(b.x - pickup.x) < (b.width ? b.width / 2 + 0.9 : (b.radius || 0.8) + 0.9));
        assert.equal(blocked, false, `chapter ${chapter.id}/${pickup.kind} is blocked`);
      }
    }
  }
  assert.deepEqual(foundRoles, new Set(Object.keys(roles)));
  assert.deepEqual(foundItems, new Set(Object.keys(SUPPORT_ITEMS)));
  assert.ok(Object.values(CONFIG.WEAPONS).filter(w=>w.unlock).every(w=>foundWeapons.has(w.id)));
  assert.equal(foundMonsters.size, 30);
  for (let id=100;id<=500;id+=100) assert.equal(CONFIG.CHAPTERS[id - 1].mode, 'GPOrbital');
  for(const id of [600,700,800,900]) assert.match(CONFIG.CHAPTERS[id-1].name,/战区决战/);
  assert.ok(CONFIG.CHAPTERS.at(-1).name.includes('最终决战'));
  assert.ok(CONFIG.CHAPTERS.slice(0,-1).every(ch=>!ch.name.includes('最终决战')));
});

test('support layouts and initial bonuses are repeatable across late chapter restarts', () => {
  for (const id of [9, 25, 65, 101, 200, 299, 300, 301, 400, 499, 500, 501, 600, 700, 799, 800, 801, 900, 901, 1000]) {
    app.startChapter(id);
    const layout = () => [app.survivors.map(npc => [npc.role, npc.x, npc.z]), app.props.filter(p => p.supportSpec).map(p => [p.kind, p.x, p.z])];
    const expected = layout();
    app.player.addShield(8);
    app.player.triggerOverdrive(10);
    app.player.damageMult += 3;
    app.startChapter(id);
    assert.deepEqual(layout(), expected);
    assert.equal(app.player.shield, 0);
    assert.equal(app.player.overdriveTimer, 0);
    assert.equal(app.player.damageMult, CONFIG.CHAPTERS[id - 1].startingDamage || 1);
  }
});

test('15 new specialists each grant their advertised support exactly once', () => {
  const cases = {
    sniper: [2, p => assert.equal(p.damageMult, 1.25)],
    gunner: [2, p => assert.equal(p.fireRateMult, 1.25)],
    grenadier: [1, () => assert.ok(app.pendingAirstrikes.length > 0)],
    quartermaster: [4, () => assert.equal(app.runGold, 120)],
    armorer: [2, p => assert.equal(p.shield, 3)],
    dronePilot: [1, p => { assert.equal(p.droneCount, 1); assert.equal(app.skillEnergy, 15); }],
    tankDriver: [1, p => assert.equal(p.hasTank, true)],
    sapper: [2, p => assert.equal(p.hasBulldozer, true)],
    cryoSpecialist: [2, () => assert.equal(app.enemies[0].slowTimer, 6)],
    chemist: [3, p => { assert.equal(p.shield, 1); assert.equal(p.magnetTimer, 8); }],
    signaler: [1, () => assert.equal(app.skillEnergy, 60)],
    mechanic: [2, p => { assert.equal(p.droneCount, 1); assert.equal(p.shield, 1); }],
    ranger: [3, p => { assert.equal(p.magnetTimer, 15); assert.equal(p.fireRateMult, 1.1); }],
    captain: [5, p => { assert.equal(p.damageMult, 1.15); assert.equal(p.overdriveTimer, 6); }],
    scientist: [2, p => { assert.equal(p.damageMult, 1.2); assert.equal(app.skillEnergy, 35); }]
  };
  assert.equal(Object.keys(roles).length, 28);
  assert.equal(Object.keys(cases).length, 15);
  for (const [role, [units, check]] of Object.entries(cases)) {
    emptyArena();
    app.levels.spawnEnemy('LittleEnemy', 0, 8);
    const npc = app.rescues.spawn(role, 0, 0);
    const before = app.player.count;
    const { x, y } = npc.texture.offset;
    npc.update(0.05, 0.8, app.player);
    assert.equal(npc.texture.offset.x, x);
    assert.equal(npc.texture.offset.y, y);
    assert.equal(npc.texture.repeat.x, 1 / 5);
    app.rescues.rescue(npc);
    assert.equal(app.player.count, before + units, role);
    check(app.player);
    const once = rewardState();
    app.rescues.rescue(npc);
    assert.deepEqual(rewardState(), once, role);
    assert.deepEqual(app.rescuedRoles, [role]);
  }
});

test('all eight new pickups grant effects through real collisions and cannot be collected twice', () => {
  const checks = {
    energyCell: () => assert.equal(app.skillEnergy, 40),
    reinforcementRadio: () => assert.equal(app.player.count, 10),
    armorPlate: () => assert.equal(app.player.shield, 4),
    damageChip: () => assert.equal(app.player.damageMult, 1.25),
    rapidFireModule: () => assert.equal(app.player.fireRateMult, 1.25),
    droneBeacon: () => assert.equal(app.player.droneCount, 1),
    cryoCapsule: () => assert.equal(app.enemies[0].slowTimer, 6 - 0.01),
    supplyCache: () => { assert.equal(app.player.count, 6); assert.equal(app.player.shield, 2); assert.equal(app.player.overdriveTimer, 4); }
  };
  assert.equal(Object.keys(SUPPORT_ITEMS).length, 8);
  for (const [kind, check] of Object.entries(checks)) {
    emptyArena();
    const enemy = app.levels.spawnEnemy('LittleEnemy', 0, 15);
    const pickup = app.levels.spawnProp(kind, 0, 0);
    app.interactions.update(0.01, 5.6);
    assert.equal(pickup.dead, true, kind);
    check();
    const once = rewardState();
    app.interactions.update(0.01, 5.6);
    assert.equal(app.interactions.collectSupportItem(pickup), false);
    assert.deepEqual(rewardState(), once, kind);
    assert.equal(enemy.dead, false);
  }
});

test('new pickups respect flight height, defeat, magnet collection, caps and freeze range', () => {
  emptyArena();
  const cell = app.levels.spawnProp('energyCell', 0, 0);
  app.player.y = 3;
  app.interactions.update(0.05, 5.6);
  assert.equal(cell.dead, false);
  app.player.y = 0;
  app.skillEnergy = 95;
  app.interactions.update(0.05, 5.6);
  assert.equal(app.skillEnergy, 100);
  app.player.shield = 7;
  app.interactions.collectSupportItem(app.levels.spawnProp('armorPlate', 0, 0));
  assert.equal(app.player.shield, 8);
  app.player.fireRateMult = 2.5;
  app.interactions.collectSupportItem(app.levels.spawnProp('rapidFireModule', 0, 0));
  assert.equal(app.player.fireRateMult, 2.6);
  const near = app.levels.spawnEnemy('LittleEnemy', 0, 12);
  const far = app.levels.spawnEnemy('LittleEnemy', 0, 40);
  app.interactions.collectSupportItem(app.levels.spawnProp('cryoCapsule', 0, 0));
  assert.equal(near.slowTimer, 6);
  assert.equal(far.slowTimer, 0);
  const pickup = app.levels.spawnProp('energyCell', 0, -8);
  app.player.triggerMagnet(10);
  for (let i = 0; i < 12; i++) app.interactions.update(0.05, 5.6);
  assert.equal(pickup.dead, true);
  app.player.count = 0;
  const rejected = app.levels.spawnProp('reinforcementRadio', 0, 0);
  assert.equal(app.interactions.collectSupportItem(rejected), false);
  assert.equal(rejected.dead, false);
});

test('legacy saves advance beyond former finales and new saves round trip at the campaign limit', () => {
  const legacy = { cleared: [1, 99, 100], totalGold: 1200, difficulty: 'hard', currentLevel: 100 };
  assert.deepEqual(normalizeSave(legacy), legacy);
  const data = new Map([[CONFIG.STORAGE_KEY, JSON.stringify(legacy)]]);
  const store = new SaveStore({ storage: { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) } });
  const saved = store.load();
  saved.currentLevel = CONFIG.TOTAL_CHAPTERS;
  saved.cleared.push(200, 299, 300, 400, 499, 500, 600, 700, 799, 800, 900, 999, 1000);
  assert.equal(store.write(saved), true);
  assert.deepEqual(store.load(), saved);
  for (const id of [100, 200, 299, 300, 301, 400, 499, 500, 501, 600, 700, 799, 800, 899, 900, 999, 1000]) {
    app.startChapter(id);
    app.saveData.currentLevel = id;
    app.fsm.changeState('VICTORY');
    assert.equal(app.saveData.currentLevel, Math.min(CONFIG.TOTAL_CHAPTERS, id + 1));
    assert.equal(app.ui.dom.btnNextLevel.textContent, id === CONFIG.TOTAL_CHAPTERS ? '重玩第 1 关' : '下一关');
  }
});
