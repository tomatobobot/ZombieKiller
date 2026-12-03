import { roles } from '../src/data/survivors.js';
import { SUPPORT_ITEMS } from '../src/data/support-items.js';
import { ENEMIES } from '../src/data/enemies.js';
import { VESSELS } from '../src/data/vessels.js';

const frame = document.getElementById('game');
const selector = document.getElementById('chapter');
const status = document.getElementById('status');
let app;
let previewPickup;
let previewBoat = null;
let demoFrame = null;

function stopDemo() {
  if (demoFrame !== null) cancelAnimationFrame(demoFrame);
  demoFrame = null;
  document.getElementById('river-demo').textContent = '播放河流动态';
}

function animateDemo(update) {
  stopDemo();
  let previous = performance.now();
  const loop = now => {
    const dt = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    if (update(dt) === false) { stopDemo(); return; }
    // The iframe's own render loop draws these updated scene objects.
    demoFrame = requestAnimationFrame(loop);
  };
  demoFrame = requestAnimationFrame(loop);
}

function prepare() {
  stopDemo();
  previewPickup = null;
  previewBoat = null;
  app.startChapter(Number(selector.value));
  app.fsm.changeState('PAUSED');
  app.ui.dom.pauseModal.classList.add('hidden');
}

function render() {
  if (previewBoat) {
    app.camera.position.set(-6, 7, -1);
    app.camera.lookAt(-22, -4, 32);
  } else {
    app.camera.position.set(0, 7.6, -9.2);
    app.camera.lookAt(0, 1.15, 12);
  }
  app.skyGroup.position.z = app.camera.position.z;
  app.world.river?.update(0);
  app.scenery.update(0, 0, 0);
  app.renderer.render(app.scene, app.camera);
  const image = app.survivors[0]?.texture.image;
  document.getElementById('asset-state').textContent = `资源 ${app.assets.status} · ${Object.keys(app.assets.loadedKeys).length}/${Object.keys(app.assets.manifest).length} · NPC ${image?.width || 0}×${image?.height || 0}${Object.keys(app.assets.errors).length ? ' · 失败：' + Object.keys(app.assets.errors).join(', ') : ''}`;
}

function preview() {
  prepare();
  render();
  status.textContent = `已暂停：${app.currentChapter.name} · ${app.survivors.length} 位幸存者`;
}

function initialize(game) {
  if (app === game) return;
  app = game;
  app.audio.muted = true;
  selector.replaceChildren();
  for (const chapter of app.config.CHAPTERS) {
    selector.add(new Option(chapter.name, chapter.id));
  }
  const requestedChapter = Number(new URLSearchParams(location.search).get('chapter'));
  if (app.config.CHAPTERS.some(chapter => chapter.id === requestedChapter)) selector.value = String(requestedChapter);
  for (const [id, spec] of Object.entries(roles)) document.getElementById('npc').add(new Option(`${spec.name} · 第 ${spec.unlock} 关解锁`, id));
  for (const [id, spec] of Object.entries(SUPPORT_ITEMS)) document.getElementById('pickup').add(new Option(spec.name, id));
  for (const [id, spec] of Object.entries(ENEMIES)) document.getElementById('enemy').add(new Option(spec.name, id));
  for (const [id, spec] of Object.entries(VESSELS)) document.getElementById('vessel').add(new Option(spec.name, id));
  document.getElementById('enemy').value = 'BomberEnemy';
  preview();
  for (const key of ['biome_horizons_v1', 'harbor_horizon_v2', 'roadside_props_v1', 'survivors_sheet_v1', 'specialists_sheet_v1', 'zombie_variants_v1', 'marine_painted_metal_v1', 'marine_teak_deck_v1', 'marine_cabin_windows_v1', 'vessel_wake_v1']) {
    app.assets.onTextureReady(key, render);
  }
  app.assets.preload().then(render);
  const requestedVessel = new URLSearchParams(location.search).get('vessel');
  if (Object.hasOwn(VESSELS, requestedVessel)) {
    document.getElementById('vessel').value = requestedVessel;
    previewVessel();
  }
  const requestedEnemy = new URLSearchParams(location.search).get('monster');
  if (Object.hasOwn(ENEMIES, requestedEnemy)) {
    document.getElementById('enemy').value = requestedEnemy;
    previewEnemy();
  }
}

function connect() {
  if (frame.contentWindow.gameApp) initialize(frame.contentWindow.gameApp);
  else frame.contentWindow.addEventListener('game:ready', event => initialize(event.detail.app), { once: true });
}

frame.addEventListener('load', connect);
if (frame.contentDocument?.readyState === 'complete') connect();

document.getElementById('scene').onclick = () => app && preview();
selector.onchange = () => app && preview();
document.getElementById('mobile').onclick = () => document.body.classList.toggle('mobile');
document.getElementById('rescue').onclick = () => {
  if (!app) return;
  prepare();
  const before = app.player.count;
  for (const npc of app.survivors) {
    app.rescues.rescue(npc);
    npc.update(0.8, app.runTime, app.player);
  }
  const rewardState = () => JSON.stringify([app.player.count, app.player.shield, app.player.droneCount, app.player.damageMult, app.player.fireRateMult, app.skillEnergy, app.runGold, app.pendingAirstrikes.length]);
  const once = rewardState();
  for (const npc of app.survivors) app.rescues.rescue(npc);
  const ok = app.rescuedRoles.length === app.survivors.length && once === rewardState();
  status.textContent = ok ? `通过：${app.survivors.length} 类救援各发放一次；+${app.player.count - before} 人 / ${app.player.shield} 盾 / ${app.player.droneCount} 无人机 / ${app.skillEnergy} 充能` : '救援测试失败';
  render();
};
document.getElementById('preview-npc').onclick = () => {
  if (!app) return;
  prepare();
  const old = app.survivors.shift();
  old?.dispose();
  const role = document.getElementById('npc').value;
  const npc = app.rescues.spawn(role, 0, 7);
  app.ui.renderSupportRoster();
  app.ui.showRadio(npc, false);
  app.ui.syncTopHud();
  status.textContent = `${npc.spec.name}：${npc.spec.reward}`;
  render();
};
document.getElementById('preview-pickup').onclick = () => {
  if (!app) return;
  prepare();
  const kind = document.getElementById('pickup').value;
  previewPickup = app.levels.spawnProp(kind, 0, 7);
  status.textContent = `${SUPPORT_ITEMS[kind].name}：${SUPPORT_ITEMS[kind].reward}`;
  render();
};
document.getElementById('collect-pickup').onclick = () => {
  if (!previewPickup) return;
  const collected = app.interactions.collectSupportItem(previewPickup);
  status.textContent = collected ? `已拾取 ${SUPPORT_ITEMS[previewPickup.kind].name}，效果已生效` : '该道具已拾取，不会重复发奖';
  render();
};
function previewEnemy() {
  if (!app) return;
  prepare();
  for (const npc of app.survivors) npc.group.visible = false;
  app.ui.dom.supportRoster.classList.add('hidden');
  const id = document.getElementById('enemy').value;
  const enemy = app.levels.spawnEnemy(id, 0, 10);
  enemy.update(0.01, 0.1, 0, 0, 5, app.vfx);
  render();
  status.textContent = `${enemy.spec.name}：${enemy.spec.description || '四帧行走动作与近战攻击'}`;
  return enemy;
}
document.getElementById('bomber').onclick = previewEnemy;
document.getElementById('enemy-demo').onclick = () => {
  const enemy = previewEnemy();
  if (!enemy) return;
  enemy.z = 21;
  enemy.abilityCooldown = 0.2;
  app.player.addUnits(10);
  app.ui.syncTopHud();
  if (enemy.spec.ability === 'heal') {
    const ally = app.levels.spawnEnemy('LittleEnemy', 1.8, 24);
    ally.hp *= 0.3;
  }
  animateDemo(dt => {
    app.runTime += dt;
    app.player.update(dt, app.runTime, app.currentChapter.roadWidth / 2, 0);
    app.interactions.update(dt, app.currentChapter.roadWidth / 2);
    app.enemyAbilities.update(dt);
    app.vfx.update(dt);
    return !enemy.dead && app.player.count > 0 && app.runTime < 20;
  });
};
document.getElementById('river-demo').onclick = () => {
  if (!app) return;
  if (demoFrame !== null) { stopDemo(); return; }
  if (!app.world.river) {
    status.textContent = '海港主题关卡提供动态河流，可选择第 1 或第 9 关';
    return;
  }
  animateDemo(dt => app.world.river?.update(dt));
  document.getElementById('river-demo').textContent = '暂停河流动态';
  status.textContent = '河流动态：波纹、高光、场景倒影；8 种船型、12 艘船双向航行、随波摇摆并留下尾流';
};
function previewVessel() {
  if (!app) return;
  if (!app.world.river) selector.value = '1';
  prepare();
  const river = app.world.river;
  if (!river) return;
  const type = document.getElementById('vessel').value;
  const boat = river.boats.find(vessel => vessel.type === type);
  for (const other of river.boats) other.z = river.maxZ - 20;
  boat.x = -22; boat.z = 28;
  previewBoat = boat;
  // Fixed oblique camera shows real hull depth while the vessel follows its lane.
  render();
  status.textContent = `${boat.spec.name} · 船首与航向一致，可播放河流动态检查连续运动`;
}
document.getElementById('preview-vessel').onclick = previewVessel;
document.getElementById('play').onclick = () => {
  if (!app) return;
  stopDemo();
  app.startChapter(Number(selector.value));
  status.textContent = '试玩中，A / D 或拖动移动；P 暂停；不保存进度';
};
