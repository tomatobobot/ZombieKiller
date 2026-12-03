// Dynamic import keeps dependency / WebGL failures inside the startup error UI.
try {
  const { GameApp } = await import('./app/game-app.js');
  const preview = new URLSearchParams(globalThis.location.search).has('preview');
  const app = new GameApp({ persist: !preview });
  // One inspection handle for the local art-review page; runtime modules never read it.
  globalThis.gameApp = app;
  globalThis.dispatchEvent(new CustomEvent('game:ready', { detail: { app } }));
} catch (error) {
  console.error('Game startup failed', error);
  const banner = document.getElementById('three-error-banner');
  banner.querySelector('h2').textContent = '游戏启动失败';
  banner.querySelector('p').textContent = '请通过本地服务器或部署地址打开游戏，并检查资源是否完整。';
  banner.classList.remove('hidden');
}
