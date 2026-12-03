# ZombieKiller · 桥梁突围

Three.js r147 游戏，包含 300 关、8 种地图主题、18 种可救援 NPC、12 类怪物（含 Boss），并在原有道具上新增 8 种战术补给。海港关卡有动态反射水面与船舶交通。使用原生 ES 模块；Three.js 通过 npm 包管理，图片保存在项目内，运行时无需 CDN。

## 开发与构建

需要 Node.js 20 或更新版本。首次使用执行 `npm ci`，按锁文件安装 Three.js 和构建工具；游戏运行时无需 CDN 或 npm 服务。

```sh
npm run dev                         # 开发服务，默认 127.0.0.1:8765
npm run dev -- --port 8766           # 端口被占用时指定其他端口
npm run check                       # 语法、模块依赖、资源与关卡配置检查
npm test                            # 行为与资源回归测试
npm run build                       # 生成压缩混淆后的独立静态站点 dist/
npm run preview -- --port 8766       # 预览 dist/ 构建结果
npm run validate                    # 检查、测试和构建
```

游戏地址：http://127.0.0.1:8765/ 。美术验收页：http://127.0.0.1:8765/tools/art-review.html 。验收页可选择全部 300 关、18 种 NPC 和 8 种新增道具，检查竖屏布局、救援奖励与道具拾取，并使用不读写正式存档的预览模式。

验收页支持 `?chapter=300` 直接打开指定关卡，以及 `?chapter=1&monster=SpitterEnemy` 预览指定怪物。选择怪物后可演示技能；海港关卡可单独播放河流动态，在暂停战斗时检查船只与倒影。新增船型选择器，也可用 `?chapter=1&vessel=sail` 直接预览帆船（cargo / tug / ferry / fishing / rescue / sail / tanker / yacht）。

也可继续用 `python3 -m http.server 8765` 运行。ES 模块需要通过 HTTP 访问，不使用 `file://` 直接打开。将 `dist/` 的内容上传到静态托管服务即可，无需服务器端程序。

## 发布打包

`npm run build` 使用 esbuild 合并模块并压缩代码，再用 javascript-obfuscator 混淆游戏与验收工具的标识符和字符串。Three.js 从 npm 包的 ESM 入口单独打包压缩，保留许可证信息。HTML、外部 CSS 和验收页内联 CSS 同时压缩；源码目录、source map、测试及生图提示词不会复制到 `dist/`。

JS、CSS、PNG 文件名包含内容哈希，构建过程自动更新页面、CSS 和资源清单中的引用，支持子目录托管。PNG 内容与透明通道保持原样。混淆策略集中在 [build-config.js](scripts/build-config.js)，使用固定种子，不启用属性改名、控制流平坦化或反调试逻辑。

每个 HTML/CSS/JS 还生成 `.gz` 与 `.br` 预压缩文件。`npm run preview` 会按浏览器的 `Accept-Encoding` 自动选择，未使用预压缩文件的静态服务器仍可直接加载普通压缩混淆文件。部署时如需使用这些预压缩文件，应在服务器/CDN 开启对应支持，并返回正确的 `Content-Encoding` 和 `Vary: Accept-Encoding`。

构建先在临时目录完成，成功后替换 `dist/`，编译失败会保留上一份构建。构建工具只安装在开发环境，`node_modules/` 不进入发布产物。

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
assets/             PNG、生成提示词
tests/              回归测试、无 GPU 测试环境及旧版行为快照
tools/              浏览器美术验收工具
scripts/            开发服务、检查和生产构建脚本
```

模块通过 `import` 声明依赖，`index.html` 只加载一个入口。`src/engine/three.js` 统一导入 npm 的 `three@0.147.0`，开发页面用 import map 解析到已安装的 ESM 文件；生产构建移除 import map 并打包引擎。旧的全局 `DLY` 和依赖脚本顺序的 `js/` 结构已移除。模块职责、资源归属及常见修改位置见 [架构与维护说明](docs/architecture.md)。

## 资源与回归验证

战役分为三个百关战区，第 100、200 关为战区决战，第 300 关为最终决战。前八关保留教学布局；第 9 关起逐步解锁新 NPC，第 65 关前解锁全部角色。每关救援人数为前期 3 人、第 25 关起 4 人、第 101 关起 5 人，按关卡轮换且同局不重复。百关后的起始兵力和伤害增加，敌人密度设上限。旧存档继续沿用，第 100 关通关后可进入 101 关。

新增 NPC：狙击手、重机枪手、掷弹兵、军需官、装甲兵、无人机飞手、坦克驾驶员、工兵、冰冻专家、生化专家、通讯员、维修师、游骑兵、突击队长、能源科学家。奖励覆盖伤害、射速、队员、护盾、无人机、坦克、铲车、减速、技能充能、空袭和资源回收。

新增道具：能源电池、增援电台、复合护甲、火力芯片、速射模组、无人机信标、冰冻胶囊、战术补给舱。第 9～37 关逐步解锁，直接靠近拾取，可被磁铁吸附。每关生成 2～8 个补给，避开门、障碍与跳跃走廊；原有射击开箱规则保留。

怪物在原有疾行丧尸、自爆毒尸、重甲狂尸和 Boss 之外增加：狂奔感染者、盾卫丧尸、腐蚀喷吐者、攻城蛮尸、疫病巫医、尸群唤者、霜蚀行者、潜行猎手。第 1～14 关逐步引入，后续战役混合编组。新怪物拥有独立四帧动作，分别带来近距离加速、可破坏护甲、预警毒液、蓄力定向冲锋、附近治疗、可打断召唤、冰弹减射速和蛇形移动。召唤数量与投射物均有上限。

海港水面使用动态波纹、视角反射和太阳高光；两岸加入岸堤，建筑移到岸上。船只包括沿海货船、港口拖轮、双层渡轮、拖网渔船、海事救援艇、远航帆船、液货油轮和休闲游艇，共 8 种、12 艘，沿双向航道移动。船体采用曲面三维模型，配有栏杆、缆索、轮胎护舷、救生圈、吊机、帆具或储罐等不同细节，并使用生成的高清船漆、柚木甲板和舷窗材质。船头和尾流始终沿实际速度方向，俯仰与横摇取样自水面波浪；镜头只控制可见度。大厅会持续播放，暂停战斗会冻结环境。远船渐隐，避免浓雾将其变成纯色剪影；桌面倒影为 1024×1024，窄屏保持 512×512。

资源路径、默认比例和图集信息集中在 [manifest.js](src/assets/manifest.js)。八种远景、沿途景物、幸存者与防化自爆尸的原始 PNG、图集顺序和完整生图/透明背景编辑提示词保留在 [generated-art.json](assets/generated-art.json)。新增 15 个角色使用内置 image_gen 生成的 [specialists_sheet_v1.png](assets/specialists_sheet_v1.png)，道具采用 Three.js 几何模型。

新增怪物图集 [zombie_variants_v1.png](assets/zombie_variants_v1.png) 与无船港口背景 [harbor_horizon_v2.png](assets/harbor_horizon_v2.png) 同样由内置 image_gen 生成，提示词记录在同一元数据文件中。河流着色器、素材摆放和航行动画由项目代码实现。

船舶使用内置 image_gen 生成的[船漆金属](assets/marine_painted_metal_v1.png)、[柚木甲板](assets/marine_teak_deck_v1.png)、[舷窗](assets/marine_cabin_windows_v1.png)和[泡沫尾流](assets/vessel_wake_v1.png)。旧版三套多视角船图保留为美术参考，并标记 archived，不再预加载或打进 dist。原始素材与完整提示词保存在 [generated-art.json](assets/generated-art.json)。

测试保留真实 Three.js 场景对象，用渲染器和 Canvas 替身验证逻辑。覆盖 **300 关 × 3 种难度**生成、救援与补给位置、奖励上限、跳跃与失败状态、暂停重开、100→101 与 299→300 进度、存档兼容、事件清理、延迟加载、透明通道、新怪物技能和打断、船只航行及反射资源释放；前 100 关仍与重构前的 **100 关 × 3 种难度**原始战斗布局和敌人数值快照对比，新增编组单独验证。GPU 显示效果通过浏览器验收页检查；自动测试不能代替视觉验收。

GitHub Actions 在 Node.js 20、22 上运行 `npm run validate`。CI 配置随仓库提供，本地验证不会自动提交或部署项目。
