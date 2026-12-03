import { roles } from '../src/data/survivors.js';
import { SUPPORT_ITEMS } from '../src/data/support-items.js';

const frame = document.getElementById('game');
const selector = document.getElementById('chapter');
const status = document.getElementById('status');
let app;
let previewPickup;

function prepare() {
  previewPickup = null;
  app.startChapter(Number(selector.value));
  app.fsm.changeState('PAUSED');
  app.ui.dom.pauseModal.classList.add('hidden');
}

function render() {
  app.camera.position.set(0, 7.6, -9.2);
  app.camera.lookAt(0, 1.15, 12);
  app.skyGroup.position.z = app.camera.position.z;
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
  preview();
  for (const key of ['biome_horizons_v1', 'roadside_props_v1', 'survivors_sheet_v1', 'specialists_sheet_v1']) {
    app.assets.onTextureReady(key, render);
  }
  app.assets.preload().then(render);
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
document.getElementById('bomber').onclick = () => {
  if (!app) return;
  prepare();
  const enemy = app.levels.spawnEnemy('BomberEnemy', 0, 6);
  enemy.update(0.01, 0.1, 0, 0, 5, app.vfx);
  render();
  status.textContent = '橙色防化服、毒液背包、独立四帧动作';
};
document.getElementById('play').onclick = () => {
  if (!app) return;
  app.startChapter(Number(selector.value));
  status.textContent = '试玩中，A / D 或拖动移动；P 暂停；不保存进度';
};
