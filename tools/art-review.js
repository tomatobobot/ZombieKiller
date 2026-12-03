const frame = document.getElementById('game');
const selector = document.getElementById('chapter');
const status = document.getElementById('status');
let app;

function prepare() {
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
  status.textContent = '已暂停，可检查远景、路边素材与医疗兵';
}

function initialize(game) {
  if (app === game) return;
  app = game;
  app.audio.muted = true;
  selector.replaceChildren();
  for (const chapter of [...app.config.CHAPTERS.slice(0, 8), app.config.CHAPTERS[99]]) {
    selector.add(new Option(chapter.name, chapter.id));
  }
  preview();
  for (const key of ['biome_horizons_v1', 'roadside_props_v1', 'survivors_sheet_v1']) {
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
    app.rescues.rescue(npc);
    npc.update(0.8, app.runTime, app.player);
  }
  const ok = app.rescuedRoles.length === 3 && app.player.count === before + 6
    && app.player.shield === 2 && app.player.droneCount === 1 && app.skillEnergy === 20;
  status.textContent = ok ? '通过：三类救援各发放一次；+6 人 / 2 盾 / 1 无人机 / 20 充能' : '救援测试失败';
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
