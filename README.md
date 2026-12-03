# ZombieKiller · 桥梁突围

Three.js r147 游戏，包含 100 关、8 种地图主题和三类可救援 NPC。使用原生 ES 模块；第三方引擎和图片随项目提供，运行时无需 CDN。

## 开发与构建

需要 Node.js 20 或更新版本，无需安装 npm 依赖。

```sh
npm run dev                         # 开发服务，默认 127.0.0.1:8765
npm run dev -- --port 8766           # 端口被占用时指定其他端口
npm run check                       # 语法、模块依赖、资源与关卡配置检查
npm test                            # 行为与资源回归测试
npm run build                       # 生成独立静态站点 dist/
npm run preview -- --port 8766       # 预览 dist/ 构建结果
npm run validate                    # 检查、测试和构建
```

游戏地址：http://127.0.0.1:8765/ 。美术验收页：http://127.0.0.1:8765/tools/art-review.html 。验收页可切换主题、检查竖屏布局、测试救援和查看自爆尸，并使用不读写正式存档的预览模式。

也可继续用 `python3 -m http.server 8765` 运行。ES 模块需要通过 HTTP 访问，不使用 `file://` 直接打开。将 `dist/` 的内容上传到静态托管服务即可，无需服务器端程序。

## 代码结构

```text
src/
  main.js           启动入口、启动错误提示
  app/              游戏状态和逐帧调度
  data/             地图、武器、敌人、难度、战役配置
  levels/           关卡生成器；chapters/ 保存前八关的独立布局
  systems/          射击与技能、场景交互、NPC 救援
  entities/         玩家、敌人、门、道具、子弹和幸存者
  world/            地图构建、相机、灯光、沿途景物和天气
  rendering/        模型、纹理、图集、特效、资源释放
  assets/           资源清单及异步加载仓库
  ui/               DOM 界面与 Canvas HUD
  platform/         输入、音效、事件订阅、存档
  core/             状态机、事件总线、对象池
assets/             本地 Three.js、PNG、生成提示词
tests/              回归测试、无 GPU 测试环境及旧版行为快照
tools/              浏览器美术验收工具
scripts/            零依赖开发服务、检查和构建脚本
```

模块通过 `import` 声明依赖，`index.html` 只加载一个入口。旧的全局 `DLY` 和依赖脚本顺序的 `js/` 结构已移除。模块职责、资源归属及常见修改位置见 [架构与维护说明](docs/architecture.md)。

## 资源与回归验证

资源路径、默认比例和图集信息集中在 [manifest.js](src/assets/manifest.js)。八种远景、沿途景物、三类幸存者与防化自爆尸的原始 PNG、图集顺序和完整生成提示词保留在 [generated-art.json](assets/generated-art.json)。

测试保留真实 Three.js 场景对象，用渲染器和 Canvas 替身验证逻辑。覆盖 100 关救援位置、奖励上限、跳跃与失败状态、暂停重开、存档兼容、事件清理、延迟加载、透明通道，并与重构前的 **100 关 × 3 种难度**布局和敌人数值快照对比。GPU 显示效果通过浏览器验收页检查；自动测试不能代替视觉验收。

GitHub Actions 在 Node.js 20、22 上运行 `npm run validate`。CI 配置随仓库提供，本地验证不会自动提交或部署项目。
