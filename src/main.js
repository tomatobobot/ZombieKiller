document.getElementById('reload-game').addEventListener('click',()=>globalThis.location.reload());
// Dynamic import keeps dependency / WebGL failures inside the startup error UI.
try {
  const { GameApp } = await import('./app/game-app.js');
  const preview = new URLSearchParams(globalThis.location.search).has('preview');
  const app = new GameApp({ persist: !preview });
  // Build-time constant removes the inspection branch from the release bundle.
  if(typeof __ART_REVIEW__==='undefined' || __ART_REVIEW__) {
    globalThis.gameApp = app;
    globalThis.dispatchEvent(new CustomEvent('game:ready', { detail: { app } }));
  } else globalThis.dispatchEvent(new CustomEvent('game:ready',{detail:{ready:true}}));
} catch (error) {
  console.error('Game startup failed', error);
  const banner = document.getElementById('three-error-banner');
  banner.querySelector('h2').textContent = '游戏启动失败';
  banner.querySelector('p').textContent = /WebGL|WeakRef|FinalizationRegistry/i.test(String(error))
    ? '当前浏览器无法初始化图形引擎，请使用支持 WebGL2 的新版 Safari、Chrome 或 Edge 后重试。'
    : '请通过本地服务器或部署地址打开游戏，并检查资源是否完整。';
  banner.classList.remove('hidden');
}
