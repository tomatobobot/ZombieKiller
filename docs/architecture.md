# 架构与维护说明

## 模块边界

`main.js` 负责启动，`GameApp` 负责组合各服务、保存局内状态、切换状态机和调度一帧内的执行顺序。模块加载本身不会创建游戏或注册浏览器事件，因此测试可以直接导入类。

```mermaid
flowchart TD
  Main[main.js] --> App[GameApp：状态与调度]
  App --> Levels[LevelBuilder：关卡布局]
  App --> Combat[CombatSystem：射击、伤害与技能]
  App --> Interactions[InteractionSystem：碰撞与奖励]
  App --> Rescues[RescueSystem：救援流程]
  App --> World[WorldRenderer：地图与相机]
  App --> UI[GameUI / InterfaceCanvas / HudCanvas]
  App --> Platform[InputController / SaveStore / Audio]
  Levels --> Entities[独立实体类]
  Combat --> Entities
  Interactions --> Entities
  Rescues --> Entities
  Entities --> Render[模型、图集与纹理]
  Render --> Assets[AssetStore / manifest]
```

服务通过构造函数获得同一个 `game` 运行上下文，显式读取其中的玩家、实体数组和统计值。这是当前的状态边界；跨服务调用写出服务名，例如 `game.combat.damageEnemy()`、`game.ui.syncTopHud()`，不使用原型混入或动态挂载方法。依赖检查会拒绝循环导入。

资源发布边界：开发 `manifest.js` 指向原图，生产构建替换为 AES-GCM 二进制描述和构建级客户端解码密钥。`scripts/protect-resources.js` 负责封装，`resource-format.js` 共享格式和认证规则，`ProtectedTextureLoader` 限制三路并发、解密并撤销临时 Blob URL；原生 Web Crypto 不可用时使用随包编译的 AES-GCM 实现，HTTP／HTTPS 保持相同认证规则；AssetStore 仍统一发布共享纹理，实体不访问密文或密钥。默认发布包移除验收工具与应用对象调试入口；`dist-review/` 独立保留本地检查。该边界避免直接公开 PNG，不构成对可运行客户端的保密保证，部署限制与已公开资源清理见[验收与发布指南](review-and-release.md)。

DOM 引用归 `GameUI.dom` 管理。实体类负责自身状态和显示对象；它们不查询页面控件或存档。`engine/three.js` 是唯一的引擎边界，通过 `import` 加载 npm 包 `three@0.187.0` 的 ESM 入口，再导出可替换浏览器适配器的统一对象供游戏和测试使用。引擎不依赖全局 `THREE`，版本由 `package.json` 与锁文件固定。

## 一帧与生命周期

战斗状态依次执行：输入和前进 → 玩家动画 → 自动射击 → 子弹碰撞 → 场景交互 → 救援 → 延迟打击 → 特效 → 相机 → 胜负判断。暂停状态不执行这些战斗更新，结算与大厅保留原有展示行为。

`startChapter()` 清理旧局、构建地图、重置统计、创建玩家和关卡实体，然后进入战斗。前八关集中在 `levels/authored-chapters.js`，第 9～1000 关复用 `levels/procedural.js`；难度仍来自原来的三套倍率。前五个百关固定轨道决战，后续百关使用各自战区的地图与首领主题。第 100～900 关继续解锁下一战区，第 1000 关为最终决战。百关后血量增长放缓、初始火力逐步提高，尸潮密度限制在第 140 关的水平。

`levels/support-pickups.js` 在战斗布局生成后追加新补给，再由 `RescueSystem` 安置本关幸存者；两者都绕开已有静态障碍和滑翔走廊。NPC 配置保存在 `data/survivors.js`，补给配置在 `data/support-items.js`，共有奖励由 `systems/support-rewards.js` 执行。新增角色或补给优先扩展配置；新增奖励机制在共享服务中实现。原有射击箱与机关仍由 `InteractionSystem` 处理。

`levels/enemy-variety.js` 在原有尸潮后追加小规模特色编组，按 `data/enemies.js` 的解锁级别选择怪物，不修改既有基础波次。`EnemyEntity` 管理护甲、冲锋、蛇形移动与图集帧；`EnemyAbilitySystem` 管理毒液/冰弹、治疗、召唤的预警、延迟命中、打断与释放。远程攻击锁定预警位置，可以横移或腾空躲避；治疗/召唤在施法者死亡时取消。单名唤者最多召唤 6 个敌人，场景敌人和待命技能均有预算。霜蚀只影响射速，护盾格挡时不施加状态。

`destroy()` 是应用的终止操作：取消动画帧、移除输入和 UI 事件、释放关卡对象、释放渲染器及环境贴图目标。需要再次挂载时创建新的 `GameApp`。输入在窗口失焦时清除按键与拖动状态，防止返回页面后继续移动。

## 资源归属

| 资源 | 归属与释放时机 |
| --- | --- |
| PNG 源纹理、图集切片、公共程序纹理 | 页面级仓库/缓存，跨关卡复用 |
| 公共实体几何体 | 标记 `userData.shared`，实体销毁时保留 |
| 关卡几何体、材质、天空和决战台贴图 | 关卡切换时由 `disposeBranch()` 释放 |
| 河流反射目标、船体、尾流 | 河流归 `WorldRenderer.river` 所有；反射、私有材质和尾流按关释放，船型库的共享几何体/模板材质在应用销毁时释放 |
| 怪物技能预警与投射物 | `EnemyAbilitySystem.clear()` 在切关/重开时取消，命中或打断时立即释放 |
| 私有动画纹理和独立标签 | 标记 `userData.levelOwned`，实体销毁时释放 |
| 资源加载订阅 | 保留 `onTextureReady()` 返回的取消函数，销毁实体时取消 |
| DOM / 窗口事件 | 使用 `EventScope`，界面重新生成或应用销毁时清理 |

所有源图片通过 `assets/manifest.js` 和 `AssetStore` 加载。URL 相对于清单模块解析，适配子目录托管和 `dist/` 预览。构建场景时，`assets/scene-assets.js` 收集纹理订阅。`chapterArt()` 根据当前关卡布局、变体波次、救援名单和路段类型，在大厅阶段一并加载关卡基础图片。直接切关使用实际场景订阅，只等待缺少的必需资源。进入游戏后，动作、特效和可拾取装备继续在后台加载，默认使用三个并发槽中的两个，不再按距离切换回加载状态。切关取消原场景尚未发出的后台请求。源图跨关缓存，路段切片与材质在离开路段后释放。

船身材质、船尾浪花和水岸细节使用基础材质或着色器占位，列在 `SceneAssets` 的 `DETAIL_ART` 中。这些贴图在大厅或关卡就绪后再请求，缺失时不阻止进入游戏。武器图集迟到时保留上一张人物图，资源到达后才交叉淡入。

`load(key)` 共享同一资源的请求。单次加载超时为 25 秒，临时故障最多追加两次尝试，分别等待 400 毫秒和 1400 毫秒。后台预取只追加一次。等待期间释放并发名额。正式包重试时重新从网络获取资源，并再次校验资源身份与内容。明确的 HTTP 404 等客户端错误直接报告，408 和 429 允许重试。

`GameApp` 只在当前场景的必需资源最终失败时进入 `LOAD_FAILED`。点击「继续加载」或收到浏览器的 `online` 事件，会用 `requestForScene()` 重新请求失败项，复用成功项和进行中的请求。原场景的订阅继续接收恢复的贴图，已销毁的实体应取消订阅。等待期间不推进战斗，应用销毁或场景切换后忽略旧场景的完成回调。

`preload(keys)` 显式预取子集，空参 `preload()` 请求完整清单，供美术验收与导出使用。`whenReady()` 等待所有已请求依赖及发布回调新增的依赖。全局 `ready/status` 包含可选资源，判断能否开局请使用场景状态。失败原因记录在 `errors`，请求以带有 `status` 的结果结算。

图集使用前先检查格数、行列顺序及透明通道。角色在源图到达前使用透明占位纹理；替换大图统一调用 `bindTextureImage()`，先释放占位图的 GPU 分配，避免 r187 在延迟加载时出现角色透明的问题。

新增角色使用 `specialists_sheet_v1.png` 的 5×3 独立人物图集，保留原始 RGBA 像素；源图边长带像素舍入，因此声明 `fractionalCells` 并使用归一化 UV。原三种角色继续使用四帧动作。头像与世界角色共用 `survivorArt()` 元数据，支援栏按本关 3～5 人动态生成。道具使用 `rendering/prop-art.js` 定义的图片区域。场景直接共享 `AssetStore` 的原图纹理，通过 `WorldSurfaceLibrary` 缓存每种道具的 UV 几何体，销毁单个道具时保留共享资源。门板底图由 `gate-textures.js` 读取，命中后按帧合并数值更新。第 9 关起支援图集随所选章节加载，前 8 关仅在出现充能事件时后台预取。

新增怪物共用 `zombie_variants_v1.png` 的 8×4 图集，每行两个角色、每个角色连续四帧。`createSheetCloneTexture()` 支持列、行和帧组起点，避免动画越入其他怪物。`harbor_horizon_v2.png` 只含无船港口背景，替换海港旧图格；水面上的可见船舶用模型独立渲染。

`world/river.js` 用于海港、峡谷、冰川、沙海、风暴海岸及生化禁区；熔岩由独立的 `world/lava.js` 管理；赛博与轨道主题保留各自地形。反射依赖 npm Three.js 的 `Reflector` addon，经统一引擎边界打包；本地 `rendering/river-shader.js` 负责波纹、菲涅耳反射和高光，桌面反射目标为 1024×1024、窄屏为 512×512。12 艘、8 种船型在固定航道内循环，波浪高度与船体浮动共用同一函数。`WorldRenderer.updateEnvironment()` 在大厅/游戏状态每帧调用一次，暂停时不推进。验收页通过显式动态预览单独推进河流。

`data/vessels.js` 配置 8 种船的尺寸、吃水、配色和航道。`rendering/vessel-geometry.js` 构建曲面船壳并将静态部件按材质合并；`vessel-details.js` 提供驾驶舱、桅杆和甲板设备，`vessel-designs.js` 组装每种船型。`vessel-library.js` 按船型缓存几何体和模板材质，各船克隆材质以独立渐隐；生成的船漆、柚木、舷窗纹理由 AssetStore 共享。章节切换保留模型缓存，应用销毁统一释放；延迟加载回调随私有材质销毁而取消。

`world/vessel-motion.js` 统一姿态与尾流：模型局部 +Z 为船首，航向用速度向量的 atan2 计算，YXZ 欧拉顺序维持船首投影与位移一致；船首、船尾及两舷波高差决定小幅俯仰/横摇。模型不会面向镜头或切换离散角度图，因此相机移动不会改变航向。旧多视角图及原始提示词仅归档，不进入运行时清单与 dist。

泡沫来自独立透明素材，沿水面展开并在着色器中渐隐，不跟随船体俯仰穿入水面。近处保留原图颜色，远处按距离降低透明度直至隐藏，避免雾色实心剪影。8 种模型、斜向速度对齐、镜头环绕、逐帧姿态连续、帧率一致、纹理归档、窄屏反射上限与释放行为由 `tests/river.test.js` 和 `tests/vessel-art.test.js` 验证。

## 常见修改位置

| 修改内容 | 入口 |
| --- | --- |
| 武器伤害、射速与弹道参数 | `src/data/weapons.js` |
| 敌人基础属性 | `src/data/enemies.js` |
| 新怪物编组、解锁 | `src/levels/enemy-variety.js` |
| 新怪物技能与预警 | `src/systems/enemy-abilities.js` |
| 河流反射、航道与船体 | `src/world/river.js`、`src/rendering/river-shader.js`、`src/rendering/boat-models.js` |
| 船型尺寸、造型与材质 | `src/data/vessels.js`、`src/rendering/vessel-designs.js`、`src/rendering/vessel-library.js` |
| 航向、浮动与尾流姿态 | `src/world/vessel-motion.js` |
| 难度倍率 | `src/data/difficulties.js` |
| 地图主题颜色与地形 | `src/data/biomes.js`、`src/world/world-renderer.js` |
| 战役长度、速度、起始人数和 Boss 血量 | `src/data/campaign.js` |
| 前八关某个门、道具或尸潮的位置 | `src/levels/authored-chapters.js` |
| 后续关卡的生成规则 | `src/levels/procedural.js` |
| 救援位置与奖励流程 | `src/systems/rescue-system.js` |
| NPC 名称、图集行与无线电文案 | `src/data/survivors.js` |
| 新补给名称、解锁关卡与奖励 | `src/data/support-items.js` |
| NPC / 新补给共有奖励机制 | `src/systems/support-rewards.js` |
| 新补给摆放与贴图 | `src/levels/support-pickups.js`、`src/rendering/prop-art.js` |
| 子弹碰撞与技能 | `src/systems/combat-system.js` |
| 道具碰撞、破坏与奖励 | `src/systems/interaction-system.js` |
| HUD、弹窗和控件事件 | `src/ui/game-ui.js`、`src/ui/hud-canvas.js` |
| 资源路径与图集元数据 | `src/assets/manifest.js` |

增加一个实体时创建独立模块，通过关卡生成器实例化，并实现 `update()`、`dispose()`。增加手工关卡时在 `LevelBuilder` 的显式注册表中登记；不要恢复以字符串查找 `GameApp` 方法的方式。

## 存档与测试

`SaveStore` 保持 `dly_minigame_1022_save_v1` 键名与原有字段，校验非法关卡、难度、金币和已通关列表；读取受限或 JSON 损坏时使用默认值。`GameApp({ persist: false })` 不读取或写入正式存档；美术验收页通过 `?preview=1` 启用此模式，无需覆盖内部保存方法。

`tests/helpers/browser.js` 提供浏览器替身；测试直接导入生产模块，不读取源码字符串再通过 VM 执行。`loading.test.js` 使用延迟完成的加载器覆盖素材到达前重开关卡的情况。

`tests/fixtures/campaign-layouts.json` 在此次重构前从旧版本采集，记录 300 组实体数量与布局/数值摘要；排除了随机出生偏移和纯装饰相位。计划调整玩法数值时，应同时审查并更新相关基线，不能为让测试通过而直接用当前实现覆盖它。视觉变化仍应通过美术验收页检查。

扩展战役保留原快照文件。回归快照时排除新增补给与特色怪物编组，并用原三人救援配置重建原始摘要，继续验证前百关原有门、箱、尸潮和 Boss 数值；新的 NPC、道具与怪物解锁由 `tests/expansion.test.js` 覆盖全部 1000 关、三种难度。`tests/enemy-variety.test.js` 验证护甲、冲锋、投射预警、治疗/召唤及打断；`tests/river.test.js` 验证双向航行、状态冻结、循环预算、岸边建筑和反射目标释放。

## 生产构建

源码仍使用原生 ES 模块，开发服务直接提供源码；`index.html` 的 import map 将 `three` 映射到 `node_modules/three/build/three.module.js`，将 `three/addons/` 映射到安装包的 `examples/jsm/`，Node 测试直接解析 npm 包。首次开发也需执行 `npm ci`。只有 `npm run build` 生成的发布文件会被合并、压缩和混淆。

`scripts/build.js` 先将运行时图片编码、加密并按密文哈希写入临时目录，再从 npm 包打包独立的 Three.js ESM 压缩模块，以及游戏和验收工具的两个混淆包。构建插件将引擎引用指向同一个打包模块，并替换资源清单，将资源 URL 相对于最终游戏包解析。发布 HTML 移除开发 import map，发布文件包含引擎代码与许可证，可独立部署。

混淆参数由 `scripts/build-config.js` 管理。DOM、Three.js 和验收页通过属性名交互，因此不重命名对象属性；标识符与字符串仍会混淆。固定随机种子支持重复构建相同内容哈希。控制流平坦化、垃圾代码注入、反调试与自保护均关闭，避免额外影响游戏更新和诊断。

HTML/CSS 压缩后引用最终哈希文件名。JS/HTML/CSS 生成 gzip 与 Brotli 文件，预览服务通过 `scripts/http-compression.js` 协商编码，并保留原始 MIME 类型；不支持压缩编码时使用普通压缩混淆文件。`scripts/encode-texture.js` 在发布构建时比较 WebP 与源 PNG 大小，保留较小版本，保持图集像素尺寸及透明通道。验收构建保留 PNG 原始字节。

发布目录不复制 `src/`、测试、文档、`node_modules/`、source map 或 `generated-art.json`。编译及资源处理成功后才替换原来的 `dist/`。首次使用构建工具需运行 `npm ci`，CI 使用相同锁文件。

`tests/build.test.js` 构建临时发布目录，检查哈希和资源引用、排除源码与映射文件、验证压缩数据及 PNG 内容，并实际启动混淆入口、测试救援。`tests/http-compression.test.js` 覆盖编码优先级、禁用编码及缺少压缩副本时的回退。

## 远征扩展与山地场景

`data/campaign.js` 保留原始开局长度与难度数据。`data/expeditions.js` 的 `expeditionChapter()` 生成本局运行时章节，额外增加移动速度 × 75 秒的路程。`startChapter()` 使用运行时章节构建完整桥梁，用原始章节生成开局敌人、门、补给和救援，再将 Boss 移到新终点。原始战斗布局快照继续验证开局内容；新增路程单独做集成测试。

`systems/expedition-system.js` 管理三次遭遇、波次、空袭预警和奖励，并委托 `RouteDirector` 管理行进敌群；任务与 21 种强化候选分配在 `data/expeditions.js`。每局从 6 种排列中抽取遭遇顺序，首轮提供三个核心，后续优先匹配尚未拥有的组合，组合完成后提供对应的两张进阶卡和生存选择。三种遭遇均保持行进。连续突围和精英猎杀按时限与实际击杀判定，超时或漏敌时继续前进并跳过该次奖励。任务完成进入独立的 `CHOOSING` 状态，冻结战斗与环境时间，选择一次后清空候选，复用 `grantSupport()` 应用奖励并回到 PLAYING。键盘选择和卡片点击都经过同一个奖励校验入口。重开、回大厅、销毁均复用关卡清理路径。

`systems/route-choice-system.js` 由远征系统持有，在新增路程的 28% 与 60% 位置布置分支门，与三场遭遇错开。世界 +X 对应屏幕左侧补给，-X 对应右侧精英；按玩家实际位置过门，只结算一次。第 2 关起，队伍居中会跳过分支。补给复用 `grantSupport()`，巡逻继续。精英和护卫均被真实击败后通过 `offerBonus()` 打开同一选卡面板。`rewardContext` 将三次任务选择 `selected` 与精英奖励 `bonusSelected` 分开。分支门属于 `worldGroup`，标签纹理标记 `levelOwned`，与关卡一起释放；不加入原始 `gates`，避免污染战役布局快照。`tests/route-choices.test.js` 覆盖位置、一次结算、精英阻挡、额外奖励、状态冻结与两次精英分支完整通关。

`systems/dodge-system.js` 管理 3.2 秒冷却、0.24 秒平滑位移、0.2 秒无敌与前 0.12 秒精准判定；`PlayerEntity.dodgeX` 在闪避时覆盖原有横移插值。`InteractionSystem.damagePlayer()` 在伤害入口返回独立的 `dodge` 结果，空袭不会将其计作受伤，接触怪也不会因闪避直接死亡。真实攻击只触发一次充能奖励；已有受击无敌、滑翔、边界无有效位移不会刷奖励。键盘 Shift 和手机按钮调用同一入口，`tests/dodge.test.js` 覆盖方向、边界、暂停、奖励和伤害交互。前进动画使用实际位移速度，原地防守时不再持续跑步。

山地主题由 `world/terrain-scenery.js` 使用四格透明素材构建固定 16 块岩壁，离开玩家后方才循环到远处；各块独立材质按距离渐隐，避免浓雾产生实心剪影。`rendering/atlas.js` 为四个山地主题选择独立的 2172×724 全景，使用前方宽面板保留自然中央山谷构图，取消旧的圆锥地标；其他主题保持原有全景环。素材通过统一清单按需加载，并由生产构建哈希命名打包。

`tests/expedition.test.js` 覆盖全部 1000 关的长度与任务边界、波次门控、空袭固定落点和飞行判定、奖励幂等、选择冻结、键盘选卡、重开清理、巡逻预算，以及真实战斗循环完成三项任务和最终 Boss。`tests/terrain.test.js` 检查原始透明像素、边缘杂色、完整格子、原始远景分辨率、无圆锥山体、循环池预算和释放。

## 连续岸线与拍岸波浪

`data/waterways.js` 定义水位、河宽、弯曲、岸线起伏、颜色与流速，并提供 CPU 侧的河心、岸线与有符号距离函数。`world/shoreline.js` 使用同一形状构建连续岸坡：水下砾石、水线、湿润滩地、干岸和低矮山麓。水网格在两岸附近加密，避免对整个宽水面使用高密度网格；每个水面控制在约两万顶点内。湿石使用两组 InstancedMesh。

`rendering/shoreline-shader.js` 提供岸线距离和双波峰的高度/坡度采样，浪峰从深处进入岸边并消散。`river-shader.js` 在同一波峰上绘制生成的泡沫密度素材；浅水显示生成砾石，深水增加反射与吸收。岸坡材质在编译时注入同一波高与时间引用，让水位和湿润边界同步；源纹理共享、订阅按关取消。`TerrainScenery` 根据岸线摆放山体，山脚渐隐并压暗，消除悬浮的硬底边。

`tests/shoreline.test.js` 验证全部水域、岸坡与水面水线重合、法线朝向、剖面顺序、道路净空、山脚落在干岸、共享时钟/暂停/选卡冻结，以及反射和实例几何的单次释放。延迟纹理加载测试还验证旧岸坡已取消订阅，新河道仍能接收素材。验收页通过近景及动态预览检查实际 GPU 效果，正式游戏每帧仅推进一次环境。


## 战斗组合与首领

`data/builds.js` 定义六张核心／联动卡与六张进阶卡；进阶通过 `requires` 指定前置组合、`group` 锁定互斥方向。`BuildSystem.canAcquire()` 统一验证已拥有、前置、分组和合法自有键，候选生成与奖励发放复用该校验。`systems/build-system.js` 管理本局模块、冰霜／灼烧状态、伤害事件队列和组合提示。普通弹、溅射和弹链经同一个命中入口，持续伤害、爆炸复用 `CombatSystem.damageEnemy()`，因此击杀奖励、护甲和首领死亡规则保持一致。元素标记在对象池每次取出时重置。事件队列最多 32 条、每帧消费 6 条，每次最多伤害 6 个目标；暂停／选卡不推进，重开清理。`tests/evolutions.test.js` 验证全部 1000 关的进阶候选、互斥/前置条件、真实范围伤害与减速、持续灼烧，以及无人机弹幕、击杀充能和八次击杀护盾。

`data/skill-visuals.js` 定义 UI 图片格、主题色、简短效果与代价，数值执行仍由战斗系统负责。`GameUI.showUpgrades()` 委托 `ui/upgrade-picker.js` 的 `UpgradeCanvas`；所有可见的卡牌、图片、边框、文字、详情和动效都通过 Canvas 2D 绘制，不创建可见 DOM 卡片。图片直接使用 AssetStore 已加载的技能图集，同图集仍供任务图标与通知使用，生产资源继续哈希命名。画布内的后备 HTML 仅向读屏暴露完整规则和六个选择／详情操作。

`ui/upgrade-layout.js` 统一计算逻辑像素卡片与 44px 详情命中区，绘制和输入复用同一几何。输入按画布边界换算 CSS 缩放坐标，不把 DPR 当成命中比例；分辨率最多使用 2 倍 DPR。Pointer Events 管理单个主指针，松开时仍在同一个操作区且移动不超过 12px 才激活；取消、丢失捕获和 resize 都清除按压。`InputController` 在 CHOOSING 状态将键盘交给 Canvas：数字键直接领取、方向键定位卡片、Tab 遍历卡片与详情、Enter／空格激活、I／Escape 开关说明。所有领取继续经过 `ExpeditionSystem.choose()`，不会产生第二套奖励逻辑。

Canvas 入场使用 180ms 透明度与 10px 位移，仅推进 UI 时间；减少动态效果时直接显示。展开详情重新测量换行和布局，21 种技能的完整规则与进阶代价保持可读；图片迟到时通过同一个 AssetStore 图像更新。静止后停止重绘，只有入场、资源改变、尺寸或交互变化时重新绘制；隐藏、重开、退出时释放该次选择的监听器并清空画布和按压。背景 HUD 在选择期间保持 `inert`。`tests/upgrade-canvas.test.js` 验证缩放、高 DPR、手机与桌面布局、真实触摸命中、拖动／取消／多指、键盘领取、模拟时间冻结与重绘及资源清理。

`ui/combat-feedback.js` 集中管理通知去重和飘字缩写，重复的流派/威胁介绍/强化完成等通知不再弹出；拾取与救援共用左侧提示位置，互斥显示并缩短持续时间。任务 HUD 接收结构化 `kind/selected`，显示图片、简短指标和当前分支；完整任务指令保留在提示属性。`HudCanvas.spawnFloater()` 合并近距离快速命中的数字，最多 6 条伤害/14 条总反馈，清理和暂停沿用原有生命周期。`tests/visual-feedback.test.js` 验证 21 种强化图片覆盖、代价可见、展开与领取分离、键盘访问和单次领取、通知互斥/冻结及飘字预算。

`data/skill-effects.js` 根据已选模块、武器元素与无人机来源选择实际 `shotStyle`；`BuildSystem.projectile()` 一并返回状态标记、表现类型和颜色。`CombatSystem` 不再用武器颜色覆盖这些结果，枪口与弹体保持一致。`BulletPool` 在原始弹体与生成贴图之间切换，复用时重置样式；纹理尚未加载时显示对应颜色的原弹体，加载完成自动切换。伤害、弹丸、穿透和碰撞仍走原有武器及元素入口，不为表现创建第二套伤害逻辑。

`rendering/skill-fx-art.js` 每局游戏实例拥有一张共享像素的 4×4 透明特效图集与 16 份 UV 几何；所有实时子弹共用材质，不逐弹克隆纹理。`systems/skill-effects.js` 处理命中贴图、目标附着冰霜/灼烧、进阶爆发及两种无人机换装。临时效果使用对象池，低/中/高最多 12/24/32 份、附着状态最多 10/20/20 个，暂停与选卡冻结，关卡重置清空，程序销毁时由图集所有者单次释放共享资源。`tests/skill-effects.test.js` 覆盖素材透明度、全部流派实际弹幕、正式任务奖励到下一轮射击、换枪/重开、冰火双状态、无人机外观与独立弹束、低档预算、暂停、延迟加载和资源释放。

`data/bosses.js` 定义海港、冰川首领的名称、素材和配色；`systems/boss-system.js` 管理锁定预警、攻击、归位、反击窗口、冻土和通用首领逻辑。`EnemyEntity` 支持独立美术覆盖，不修改全局敌人数值。主题首领的位移由 BossSystem 管理，通用追击和接触伤害不会叠加到冲锋。首领预警拥有独立场景节点与资源生命周期，不受装饰粒子预算影响。`tests/builds.test.js` 和 `tests/bosses.test.js` 验证实弹联动、最后一跳灼烧、护盾状态、固定瞄准、安全区域、连续归位、暂停、死亡打断和释放。

主题首领的恢复期走位由 `systems/boss-movement.js` 管理：横向受桥宽和自身半径约束，不修改战圈 Z 位置；蓄力、发射和冲锋锁定后停止侧移，冰冻仅减慢恢复期移动。`rendering/boss-art.js` 将已有生成帧与步幅、蓄力压身、发射后坐连接，避免恢复期停在最后一帧。毒沼首领的毒池／汲取锁定施法时的角色横向位置，车道分界线也在瞄准范围内；后续横移不会改变预警。毒团复用技能图集和敌方弹道，汲取连接仅在领域命中判定时出现，回血仍要求实际伤害。`tests/boss-movement.test.js` 覆盖第七关完整推进、真实战斗／绘制循环、分界线瞄准、走位边界、暂停、减速和资源释放。验收工具 `?chapter=7&bossAudit=1&mobile=1&quality=high` 从正常调度自动执行三种攻击，不调用手动 `begin()`。

`systems/boss-pattern-zones.js` 统一主题技能与舰炮／冰川技能的预警几何。瞄准类技能锁定角色施法时的位置，第二落点保留原有车道编排；固定车道领域覆盖整条车道，消除各地图宽度下的分界线漏判。双轨激光、高压放电和引力场锁定施法时的小队车道及相隔半幅的车道，预警后可移到其他车道。岩浆／共振保留指定安全车道，沙海风暴仍通过掩体应对。交错脉冲按完整攻击轮次交替，避免每隔两个攻击取奇偶值导致永远落在同一组车道。`tests/boss-audit.test.js` 检查全部 1000 关的瞄准／边界与可用躲避空间，另以 11 种主题 × 3 种难度各运行 30 秒战斗／绘制循环，验证走位、四帧动作、武器与两种技能、实际扣血，并单独验证分界线命中和横移闪避。`?bossAudit=all&mobile=1&quality=high` 可逐一执行 11 种代表主题的 Safari GPU 验收；低档使用 `quality=low`。

## 性能档位与静态设施

`data/quality.js` 提供三档渲染预算和初始设备判断；`platform/quality-controller.js` 保存独立偏好并即时应用像素比、阴影目标、水面反射、天气与特效预算。连续 120 帧为一个窗口，记录平均 FPS 和 P95；自动模式连续三个低于 42 FPS 的窗口才降一档，随后冷却 15 秒，忽略隐藏页面和超过 250ms 的异常间隔。手动档位不自动改变。偏好存储失败可继续游戏，`persist:false` 完全隔离真实偏好。

`rendering/static-batches.js` 将世界根节点的静态不透明设施按材质、阴影标记、顶点属性和 64 米空间区段合并。动态传送门、透明物体、实例网格和有自定义清理的节点保持独立。合并后释放不再被引用的原几何体，材质继续共享，最终通过原关卡清理路径释放。`tests/static-batches.test.js` 验证世界包围盒、UV、阴影、分段与几何体生命周期；`tests/quality.test.js` 验证存档隔离、动态切档、装饰预算和自动降档。


## 玩家动作素材与行进战斗

`data/player-art.js` 为十六种武器分别配置动作图和行号，两张 4×5 图集与两张 4×3 图集包含十六个四帧持枪动作。`rendering/soldier-art.js` 创建士兵图面、接触阴影和动作状态；`PlayerGroupController` 按路程推进帧，保留阵形、枪口、伤害与射速计算。换武器复用士兵节点，最多保留前后两个图面交叉渐变；被后续切换打断时保留占主导的图面，并释放弃用的私有材质、纹理和订阅。增员渐入，已有队员向新阵形平滑移动。`rendering/player-models.js` 仅负责支援装备图集、枪口光效与渐入，不再拼装士兵和枪体。

`bindTextureImage()` 在替换占位纹理前释放其旧 GPU 分配，再共享源 `Texture.source`。各实例保持自己的 UV 偏移和采样配置，相同图像／采样配置可复用 GPU 像素存储。私有 UV 纹理仍按实体生命周期释放，源图由 AssetStore 保留。`tests/player-art.test.js` 验证十六种武器覆盖、原图透明度、动作格、增员与换装、连续打断、节点复用、共享像素与释放。

`rendering/tank-occlusion.js` 在镜头更新后、渲染前投影坦克和士兵图面，按屏幕重叠比例及前后深度判断遮挡。遮挡时透明度系数渐变至 0.24，离开后恢复到 1，并用进入／退出阈值抑制镜头抖动造成的闪烁。系数与装备加载渐入相乘，换装时仍检测旧图面；坦克关闭深度写入，避免半透明图面留下挡住队员的深度遮罩。计算复用临时向量与边界数据，不改变战斗状态。`tests/tank-occlusion.test.js` 覆盖人数、两种阵形、桌面／竖屏／滑翔镜头、解除遮挡、换装和状态保持。

`data/route-packs.js` 定义五类敌群、主题偏好、解锁过滤和存活上限。`systems/route-director.js` 默认从 28 米开始补兵，第 2 关从 70 米开始。常规巡逻以前方 55 米内的敌人数决定是否增援，距开局路段结束 64 米时，目标数由 8 提高到 16。第 1 关教学、初始步枪开局和百人军团另有规则。巡逻与遭遇等动态敌人共享 36 个存活名额。每 4 波补给一次，第 2 关每 6 波一次。巡逻补给与精英医疗箱合计最多存留 3 份，拾取或落后 14 米后释放。

普通疾行丧尸在 12 米内受到完整射击伤害。超过 12 米时，`BuildSystem.hit()` 为每只丧尸单独计算集火伤害。初始可按全额结算其最大生命值的 32%，每秒恢复 34% 的全额结算额度，超过额度的部分随距离衰减。多发弹丸、溅射和电弧共用同一目标的额度，燃烧与霜电联动根据本次结算后的伤害计算。精准闪避反击、主动技能、精英和首领沿用原有伤害。遭遇战的普通近战队列从前方 34～38 米进入，后排从 40～42 米进入。相关测试见 `tests/ordinary-fire.test.js`。

主动战术配置集中在 `data/enemy-tactics.js`：攻击范围、蓄力、冷却、冲刺时间、波及队伍比例与三种难度的进攻名额。`EnemyAbilitySystem` 在自动射击之前处理攻击决策，普通怪使用挥击、拦截、扑击、冲锋、重击或自爆，远程和支援技能复用同一调度器。近处威胁先获得名额，按难度错峰发起并限制进攻数；入场缓冲、恢复期和已开始的施法阻止重复发起。小队前进时，疾行丧尸按速度预测相遇点，短扑距离最多 5 米，且不超过半幅路宽。蓄力后落点固定，全场疾行丧尸共享拦截冷却，普通难度下间隔至少 2.6 秒。短扑结束后有 0.9 秒的身体碰撞冷却。普通怪身体接触按配置扣员并使用独立撞击冷却，冲锋仍由扫描技能判定，铲车可碾压，接触不触发自动击杀。

攻击记录保存锁定落点，扑击/冲锋使用连续线段碰撞检测，开始后不追踪横移；击杀可打断近战和治疗/召唤，已经抛出的远程弹继续飞行。毒液危险区最多 4 份，入场标记最多 8 份，所有预警和残留区归 `EnemyAbilitySystem.root` 释放；暂停、选卡和死亡冻结，重开清空。`leavesEscape()` 在新攻击发起前检查近似同时落地的区域和仍存活的毒液区，保留至少一个横移位置。`EnemyEntity.update()` 负责侧翼趋近、远程侧移/后撤及恢复后的近身间距，伤害调度与移动相互独立；Boss 继续由 BossSystem 管理。

夹击与突袭编组的前两名快怪标记 `entry:'flank'`，从玩家前方 24 米以上的边缘车道进入，由 `armEntry()` 提供 0.9 秒预警与攻击缓冲，仍受 36 个存活怪预算约束。第 3 关起每波配置一种已解锁的远程怪，优先主题兵种；这些运行时变更不改前百关开局布局快照。攻击的 `squadFraction` 对应范围内多名逻辑队员受损，保留最低伤害、护盾/无敌/精准闪避和飞行判定，避免大队伍将固定 1～3 人伤害完全忽略。`stats` 记录发动、命中、闪避、打断、类型和实际减员，重开重置；不参与难度自适应。

`tests/enemy-tactics.test.js` 覆盖首次远程攻击、持续近战、固定瞄准/连续冲锋碰撞、精准闪避与打断、侧移后撤、侧翼入场、三档进攻预算、安全位置、范围伤害、护盾、冻结/释放，以及同装备实际战斗中静止与避开预警的减员差异。

防守、猎杀和精英分支暂停行进增刷，空袭穿越保持行进刷怪，接近任务点不再预留大段无人区域。补给分支不会中断巡逻。首领接战或最后 62 米停刷，最后一批敌群生成位置最远为终点前 32 米，避免补给强化后过早清空末段。暂停／选卡不会推进调度器，重开清空调度状态、统计与补给。`tests/route-director.test.js` 检查 1000 关、三种难度的类型解锁与预算、原路段衔接、任务点接近、暂停／重置，以及真实战斗循环的命中间隔和 2～3 分钟通关节奏。

玩家朝向和枪口：`data/player-art.js` 的 v2 素材为正后方持枪。`frameRects` 按原图像素登记四帧区域，`muzzleFrames` 是区域内归一化枪口点；运行时只改变 UV，保留生图原始 PNG。`soldier-art.js` 在当前占主导的图面上放置每名队员的枪口光，`getSoldierMuzzle()` 将该点变换到世界坐标；`CombatSystem` 用同一组点生成实弹与闪光。横移只改变位置，上身不再额外偏航或倾斜。换枪交叉渐变、阵形插值、滑板、飞行和升级缩放都沿用真实节点变换。`tests/player-aim.test.js` 检查全部 64 帧的完整轮廓、枪管像素、十六种武器在两种阵形及三种移动状态下的发射坐标、换枪打断和最多 16 名实际射手的闪光。


## 熔岩河与玄武岩岸坡

`world/lava.js` 替换熔岩主题原来的全幅滚动平面，`LAVA_CHANNEL` 保留独立河宽、弯曲与岸线起伏，复用解析河心与有符号距离。`bankGeometry()` 支持专用剖面和确定性的微起伏，熔岩岸坡从液面下延伸到干燥玄武岩地面；两组实例网格承载岸边熔渣。`TerrainScenery` 也读取这条岸线，将现有火山岩壁池摆在干岸上，回收后仍保持衔接。

`rendering/lava-shader.js` 使用原始生成的 `lava_flow_v1.png` 与 `basalt_bank_v1.png`，流场沿河道推进，近岸速度降低。生成纹理内的热裂缝控制发光，结壳保留暗色细节，岸边逐渐冷却；岸坡从相同流场采样热光并按高度／裂缝混合，避免硬切边缘。液面只有小幅缓慢起伏，岸线处归零，不复用拍岸泡沫、船只或反射渲染通道。

`WorldRenderer.updateEnvironment()` 在 PLAYING／LOBBY 中推进一次独立熔岩时钟；岸坡与液面持有同一 time 引用，暂停和选卡都会冻结。关卡私有几何、材质与订阅通过标准 `disposeBranch()` 释放一次，两个源图保持共享。`tests/lava.test.js` 检查所有火山关卡的通道净空、生成图资源、岸线法线与接合、缓流高度上限、帧率独立性、冻结、山体回收与资源释放。验收页第 6 关支持常规镜头、近岸镜头与显式动态播放。


## 常用界面画布化

`index.html` 不再包含可见大厅、HUD、技能按钮、暂停和结算布局；`interface-accessibility.js` 在 `interface-canvas` 内挂载后备语义节点，保留原 `GameUI` 的按钮事件、状态镜像和读屏信息。常用界面的所有图片、面板、按钮、数字、冷却与选中状态由 Canvas 2D 绘制；唯一可见 DOM 备用面板是引擎启动失败提示。

`interface-canvas.js` 管理绘制缓存、焦点、指针捕获和当前操作区；`interface-layout.js` 按逻辑像素、方向及安全区计算布局，绘图和命中使用同一组矩形。`interface-battle.js` 绘制战斗状态、任务、救援与技能；`interface-screens.js` 绘制大厅、固定档位、暂停与结算；`canvas-paint.js` 共享字体、切角面板及原始图集采样。升级选择继续使用独立的 `UpgradeCanvas`。现有 `HudCanvas` 保留场景投影的伤害、连击、小队气泡与首领条，首领条位置改为读取画布 HUD 高度。

物理指针坐标通过画布边界换算，不乘 DPR；控件最小命中尺寸为 44px。点击控件时拦截事件，空白战场继续由原 InputController 处理拖动。移动与按钮分别记录 pointerId，按钮松开不结束另一个移动指针；位移超过 12px、取消、捕获丢失、缩放或切换界面都会取消旧按压。所有奖励、技能、存档和设置仍调用既有入口。重开时同步闪避禁用状态，避免上一局冷却残留到首帧。

缓存键包含必要游戏数据、整数量化的路程进度、十分之一秒冷却、资源状态、通知显示和焦点变化，静态界面不重复绘制。后备按钮供读屏使用，Tab 在当前可用操作区内循环，菜单方向键定位，Enter／空格调用同一操作。画质按钮更新原 QualityController，不重开战斗。验收工具隐藏暂停语义面板时，画布也不绘制暂停遮罩，避免影响既有素材快照。`tests/interface-canvas.test.js` 验证入口简化、手机／桌面／横屏布局、真实菜单与战斗操作、两指配合、缩放与 DPR、键盘和第 1000 关回到第 1 关、取消与缓存。

## 战术与结算边界

`data/formations.js` 集中维护阵形参数与精准反击数值。玩家控制器管理阵形冷却和布局，CombatSystem 在真实齐射时应用散布／护甲穿透并消耗 DodgeSystem 的一次反击机会，BulletPool 复用弹体时重置这些标志，BuildSystem 沿原命中入口传递破甲和击退。

`RunPerformance` 只观察真实遇敌、击杀及实际减员，负责精英额外金币、充能与结算评级。增援与护盾由 `CombatSystem` 结算，巡逻精英优先调用 `RouteDirector.dropEliteKit()` 生成可拾取的医疗箱。过期回收不调用击杀入口。胜败状态进入时冻结结果，最佳分数作为 SaveStore 的可选字段保存，不改变原进度和难度键。

`themed-boss-patterns.js` 承担六个新增主题的攻击布局、掩体和持续领域，BossSystem 统一管理锁定预警、反击窗口及释放。`skill-preview.js` 只读取当前武器／模块和共享图集，Canvas 的一次短演示与联动图标不会执行战斗副作用，结束后复用绘制缓存。

## 1000 关战役与装备扩展

`campaign.js` 从终局战区配置取得 `TOTAL_CHAPTERS`，界面、存档和导航复用关卡总数。第九、十战区在 `data/endgame-sectors.js` 注册主题轮换、起始武器、途中目标和敌群编组。第 800、900 关通关后继续，最终仅第 1000 关回环到 1。存档保持原键和结构，已清除旧版第 800 关的封顶存档在读取时进到 801。第 1～800 关的战斗参数保持原值，第 800 关更名为战区决战。

`survivors.js` 新增十位专家的解锁与奖励，独立的 5×2 图集通过 `survivorArt()` 返回行数和宽高比，实体与 Canvas 头像据此保持原图比例。解锁关保证首登，每关救援上限保持五位。`grantSupport()` 统一处理 NPC 武器与无人机增伤，仍由救援实体保证幂等，重开重置在 Player 中完成。

`weapons.js` 新增六把装备，使用 `element` 统一提供冰霜／火焰／电弧标记，流派系统与卡片预览复用该配置。护甲穿透与阵形加成相加后上限 70%；霰弹等分扇面，首次直击才击退。图集 `player_loadouts_c_v1/d_v1` 保留原始像素，`player-art.js` 逐帧登记枪口锚点。`levels/weapon-caches.js` 在普通补给之前放置一个可破坏武器箱，随后救援与补给将它视为障碍；第 301 关起程序生成器也轮换新武器。前百关快照仅排除新增的 `arsenalCache`，原始快照文件与原有实体数值不变。

`tests/campaign-content.test.js` 覆盖旧进度衔接、最终关回环、十位 NPC 的真实接触救援和幂等发奖、六种武器箱的实弹获取、散射击退／破甲穿透／减速／灼烧／连锁／范围伤害，以及新元素的强化联动与对象池复用清理。全关卡生成检查同时验证解锁限制与武器箱预算。

## 六类怪物增援

`data/enemies.js` 的 `reinforcement` 标记区分扩展怪物，v2 图集对应第一批六类，`enemy-tactics.js` 为远程技能声明 `projectile`、伤害、范围与预警，引导技能声明 `channel`。`EnemyAbilitySystem` 继续统一调度攻击槽位、固定落点、闪避／护盾／滑翔判定和资源释放；`systems/enemy-reinforcements.js` 处理燃烧区、实际命中后的生命／充能转移、六目标护甲上限和一次性死亡裂殖。辅助引导可因施法者死亡而中断，已经发射的弹体继续落地。火区与原毒池共享四个预算，裂殖复用动态敌人及入场预警预算。

`EnemyEntity.setFrame()` 支持旧版等分 UV 和新增图集的原始 `frameRects/sourceSize` 登记，避免生成动作跨越名义等分线时裁掉触须或线圈，不改写原始 PNG。`levels/enemy-variety.js` 自动依据解锁池首登，`route-packs.js` 用一个现有成员位轮换新怪；旧编组数量、最短预警和压力上限保持原值。`CombatSystem.damageEnemy()` 的真实击杀通知负责裂殖入口，直接 `kill()`／清理不发放死亡派生效果。

`tests/monster-reinforcements.test.js` 验证全部动作原始透明像素、首登／解锁、五百关巡逻覆盖、实际预警与减员、吸血／充能削减的阻挡、火区生命周期、护甲吸伤／上限／打断，以及裂殖幂等、入场缓冲和预算。

## 怪物类型与扩展行为

`data/enemy-expansion.js` 独立登记十二种新怪的属性、解锁、描述和原图区域，`data/endgame-enemies.js` 定义后期战区的敌人。`data/enemies.js` 汇总所有类型。`systems/enemy-expansion-abilities.js` 处理限六目标的战鼓／净化、受保护的命中副作用与三类残留区域；它不维护另一条更新循环。`EnemyAbilitySystem` 继续统一处理预警、攻击槽位、投射物、危险区 tick 和销毁。`EnemyEntity` 的短期 `hasteTimer` 只改变移动速度与提示颜色，攻击预警时长保持原规则。新护甲通过 `armorFraction` 指定，并复用原有吸伤、破甲与护盾祭司补甲上限。

`route-packs.js` 仍只替换一个成员位，跳过补充波时将剩余波次映射为连续轮换序号，保证全部已解锁增援都能在末期巡逻中出现。`tests/monster-diversity.test.js` 覆盖怪物数量高于救援数量、48 帧透明边界、解锁首登、末期完整轮换、近战与突刺、命中状态的护盾／闪避／滑翔阻挡、战鼓加速与到期、净化与引导打断、危险区预算／暂停／释放。五百关三难度生成测试额外覆盖全部 26 种特色怪物。

## 主动交战与混合遭遇

`data/enemy-encounters.js` 按关卡解锁生成同规模的近战、侧翼、后排射手和辅助编组，由 `ExpeditionSystem`、`RouteChoiceSystem` 和 `RouteEventSystem` 共用，避免特殊怪只在巡逻而未进入主要遭遇。任务波次／精英路线在生成前检查动态存活数；名额不足不递增空波次，不发放空目标奖励，猎杀名额优先留给精英。

`rendering/enemy-projectile.js` 使用共享技能图集几何与源纹理生成独立材质的弹体，核心几何共享，拖尾只保留两个顶点并原位写入。`EnemyAbilitySystem` 统一更新其实际弧线、锁定目标和寿命，在命中、重开或销毁时释放私有材质、拖尾几何，保留共享图集。远程 `aim` 状态用于实体施法姿态和减速，不引入额外动画循环，不改变警告时长和命中条件。

`tests/active-encounters.test.js` 检查五百关所有遭遇的解锁／角色组合、真实自动攻击及走位减伤、满预算任务与分支的奖励正确性、弹体／轨迹同源、暂停冻结、施法者死亡后的弹体和资源释放，并验证精英与歼灭护卫实际使用远程／辅助角色。

## 远程接战距离

`data/enemy-tactics.js` 的 `ENEMY_ENGAGEMENT` 集中登记近区 52、远区上限 84 和前方可见窗口 85 米。`enemyAwakeDistance()` 供实体移动和攻击候选筛选共同使用，避免提高技能射程后仍被固定 52 米更新条件截断；远程上限与技能射程绑定，近战／辅助不扩大全图更新。`InteractionSystem` 的可见判断复用同一配置。实际攻击保留径向射程判断，且排除隐藏、进场缓冲和渐显未完成的实体。

`attackWarning()` 将远程超出 48 米的距离换算为最多 0.45 秒额外预警，锁定落点的行进提前量使用完整警告时间。弹体寿命和轨迹仍由同一施法对象推进，界面状态不会改变命中时间。`EnemyEntity` 的后退区按射程的 45% 计算，限于 24～38 米，保持区在其后延长 10 米。攻击槽位、伤害、冷却、玩家武器和 36 个动态敌人的预算不变。

### 去除怪物圆圈叠层

`EnemyEntity` 不再创建 `intentRing/dangerRing`，保留接触阴影、精英体型和血条。普通怪施法记录仅保存逻辑落点和真实弹体，不创建地面圆圈或冲锋箭头；`attackProgress` 驱动蓄力姿态，冲锋每 0.1 秒最多生成一次现有粒子池扬尘。进场记录仅保存敌人与缓冲时间，创建时发出一次扬尘，不再拥有标记几何。

`rendering/enemy-field.js` 将持续伤害区域表示为三个不规则透明图集贴片，复用 SkillFxArt 的源纹理与几何，私有材质在过期、切关和重开时释放。区域仍受四份预算限制，由原有逻辑半径判伤；视觉淡出不修改寿命、碰撞、安全位置或状态保护。暂停和选卡不推进材质透明度。主题 Boss 的专用攻击区域不经过该模块。

`tests/enemy-range.test.js` 验证所有十一类远程怪在边界内实际自动开火／边界外不攻击、62 米真实对射中先于玩家首发命中还击、远射提前量与锁定落点、护盾／闪避／滑翔、隐藏与渐显判定、近战远区保持休眠、三难度攻击槽位、暂停／重开资源清理，以及玩家磁轨枪保留 100 米以上实际弹体航程。

### 新战区的地图与目标

`data/frontier-regions.js` 集中登记三个新战区的范围、主地图、两种轮换环境、地标图片格、怪物编组和途中目标。`campaign.js` 只在 501 关起应用配置；原有 1～500 关数值与布局保持原规则。`biomes.js` 合并三份配色；`atlas.js` 为新全景保留 2172×724 像素，并复用现有边缘渐隐。`WorldRenderer` 对新环境采用 216° 弧形远景、风暴海岸河道或不滚动的砾石／岩石地表，关闭矿洞中的太阳与云朵及新环境中的旧城市几何地标。`ScenerySystem` 对新环境固定创建十二件生成图片地标，使用 360 米循环范围和原近景可见窗口，不按关卡全长累积物体。共享裁片纹理由 WorldSurfaceLibrary 归属。

`routeEventPlan()` 在清爽延伸路段用新目标替换一个既有八秒事件位，保留任务／分支缓冲及总事件数量。`systems/frontier-events.js` 只处理维修车、孢巢、晶核三种机制，复用 RouteEventSystem 的开始／超时／打断／奖励及暂停守卫。维修车累计贴近护送，WeakSet 防止同名敌人反复撞击扣耐久；孢巢在动态上限内最多生成四名守卫，调用真实击杀后的范围减速；晶核顺序命中并通过 CombatSystem 对至多六个附近敌人造成真实连锁伤害。不会修改玩家前进速度或进入新的阻塞状态。

`rendering/frontier-event-view.js` 为单个活动事件持有至多三张图片、血条和接触阴影，私有几何／材质由旧 view.dispose() 统一释放，源图与共享裁片跨关保留。图集及三幅全景登记在 manifest 与 generated-art 元数据中，构建继续压缩混淆并加密全部 60 份运行时图片。`tests/frontier.test.js` 验证状态冻结、顺序命中、增援上限、真正自动开火／移动完成和重开资源释放；全战役生成与所有主题首领测试继续覆盖新增环境。

### 主题光照、扫描材质与地标厚度

`data/environment-look.js` 将十一种地图的视觉参数独立登记，WorldRenderer 在每次 build 时重置半球光、地面反照、主光、轮廓光和曝光，避免矿洞等暗场景沿用海港强光。画质切换仍由 QualityController 管理，不更改任何战斗参数。`rendering/road-material.js` 保留道路标线图，增加一份扫描图采样并复用其屏幕导数构造骨料凹凸，粗糙度随主题湿润参数变化；readyUniform 与 WorldSurfaceLibrary 的纹理就绪事件绑定，迟到资源不需重建材质。tile() 的可选 usage 区分地面与物件的 UV repeat，同时保留共享源图与统一销毁入口。

`rendering/landmark-geometry.js` 提供可复用的实体风机部件、矿物体积和碎石几何；`world/landmark-depth.js` 将十二个循环位置写入 InstancedMesh，风机三批、废楼三批、晶簇四批，保留生成图中的植物、矿脉和根部细节。固定部件只在位置或可见度变化时更新矩阵，叶轮仅更新自身批次；零 dt 不推进角度或上传缓冲。实例节点通过 userData.dispose 调用 InstancedMesh.dispose() 释放专属矩阵缓冲，几何与私有材质由 disposeBranch 的去重集合释放，扫描源图由 WorldSurfaceLibrary 保留到应用销毁。

`world/scene-weather.js` 使用一组固定数组实现短雨丝及其他环境微粒，保留余量取模以保持不同帧率下的运动一致；雨丝两端同步回收，避免穿越整个画面的长线。新增近景验收仅位于 tools/art-review.js，发布构建不包含该工具或调试接口。

### 生化绿水接入动态河道

`WATERWAYS.toxic_swamp` 使第 7 关及全部对应章节直接构建 RiverSystem；WorldRenderer 不再创建旧的酸液发光平面，gridTexture 保持 null。profile 的 turbidity、reflectivity、filmStrength、foamStrength 绑定到 waterStyle 四维 uniform，默认值为 [0,1,0,1]，其他水域沿用原输出。rippleSample() 将原有三次高度取样连同中心高度返回，漂浮纹理复用该高度，不增加采样或更新循环。几何位移、岸线解析距离、近岸浪峰和桥墩尾流仍由原实现负责。

ScenerySystem 的生化装饰和 WorldRenderer 的生化筒仓依据同一 shoreX() 移至干岸。岸边 InstancedMesh 湿石通过 userData.dispose 调用其 dispose()，释放专用实例缓冲；共享源图与反射缓存策略保持原归属。`tests/toxic-water.test.js` 验证全部生化关卡及原水域默认参数、暂停／选卡冻结、画质即时切换和反射缓存／资源生命周期。


## 场景表面分支与装饰落岸审查

`data/surface-modes.js` 按场景的 surface 类型明确选择 river／lava／ground／grid／space，构建检查覆盖所有地图主题与 1000 关。液体地图缺少 WATERWAYS 配置会报错，禁止回退到通用滚动平面；已删除旧水面／酸液／熔岩 Canvas 贴图生成器。只有赛博地图使用专用 createCyberGridTexture() 和 gridTexture；遗城与洞窟地面固定，轨道地图透出既有空间星群，不再铺设移动星点地板。

`data/bank-profiles.js` 集中管理普通岸坡和熔岩岸坡剖面，bankHeight() 与岸坡建模共享高度函数。普通河流及熔岩的沿线装饰按 shoreX() 放在干岸，九点采样基础范围的坡高，水平基座根据高差加深埋入岸坡，装饰底面与基础顶面相接。风暴海岸的既有海上风机保留独立基础。熔岩冷却石的两个 InstancedMesh 在切关时释放实例缓冲。

`tests/surface-audit.test.js` 验证全战役的明确路由、配置遗漏、轨道星群和星点地板移除、陆地固定／网格动画冻结，并对实际岸坡三角网格射线检测，检查基座整个范围落在干岸、嵌地且未悬浮，以及多次切关的实例缓冲单次释放。


## 首领主动交战与武器轮换

`data/bosses.js` 的 BOSS_COMBAT 集中配置 84 米应战范围、0.12 秒开场、0.7 秒武器蓄力，以及战圈入口／停距／减速率。BOSS_WEAPONS 为 17 种主题配置投射类型、名称与颜色。GameApp 在移动前唤醒可见范围内的首领，CombatSystem 的受击入口沿用同一范围判断，屏外首领不提前发射。

BossSystem 在武器与两种主题技能之间轮换。`systems/boss-weapons.js` 用现有生成图集和敌方弹道渲染器绘制蓄能、发射与尾迹，开火前即锁定落点。leadTargetZ() 使用与真实战圈一致的先匀速、后指数减速计算前进预判，之后不跟随玩家；冰川在 28 米外改用冰矛，避免超远冲锋。低血量双发仅在至少三条车道时启用。首领动作由 BossArt 在战斗状态更新之后推进，使用独立攻击图集，具体时序见下文。

普通投射按距离和每秒 58 米计算飞行时间，限制在 0.45～1.8 秒。最后一发落地后冷却 0.4 秒，狂暴后缩短至 0.12 秒，抵消双发之间的 0.18 秒间隔。主题技能后冷却 0.7 秒，狂暴后缩短至 0.32 秒。实际出招仍须等收招动画、持续引导和肩甲暴露结束。残留地面效果还剩 0.55 秒时可提前蓄力，发射时地面伤害已经结束。

首领 damage() 统一队伍比例伤害、难度系数与最低伤害，并经过原有 damagePlayer() 处理护盾、腾空、无敌和精准闪避。主题技能后保留 1.25 秒易伤窗口。所有武器弹体最多两枚，由首领根节点持有；独立弹体材质和尾迹几何随命中、死亡或重开释放，特效源图与共享几何保持原归属，不增加资源下载。

`tests/boss-pressure.test.js` 使用真实 GameApp 循环验证进入玩家射程时已经应战、武器与两种主题技能自然轮换、进场减速预判可命中、锁点换道／腾空／格挡／精准闪避、狂暴安全车道、领域互斥、动画冻结及死亡／重开清理。验收工具增加 boss=weapon 实弹定格参数，正式构建继续排除调试入口。


## 自适应弹道候选与显示同步

`core/z-target-index.js` 为每类射击目标保留复用记录、桶数组与 Uint32Array 位图。每个物理步先用全弹幕纵向范围裁剪目标；不超过 48 个候选时直接扫描已有快照，大规模时才建立 8 米分桶。查询用每枚子弹的线段区间加最大目标半径扩张，位图按原始顺序输出，不依赖逐弹排序或全表复制。BuildSystem 的击退调用 relocate()，避免后续子弹漏掉跨桶移动；死亡状态仍由精确碰撞检查，分裂怪的新增对象沿用下一步进入直接候选的旧规则。切关 clear() 释放记录与查询数组中的实体引用，桶存储供以后复用。

`core/swept-hit.js` 在 XZ 平面做线段与目标矩形的扫描碰撞。`sweptHitTime()` 返回最早接触时间，`ProjectileTrace` 将敌人、门、道具与途中目标的真实相交记录按接触距离统一排序，消除类别／生成顺序导致的穿透遮挡；同一接触时间保留原类别与插入顺序。宽阶段索引仍按原顺序输出，无需排序整张候选表，直行弹保留快速排除；仅真实相交记录复用存储并排序。门和道具保留高度筛选与阻挡规则，穿透弹按前后顺序伤害敌人，溅射及爆炸从接触点产生。剩余寿命不足一物理步时仅飞行剩余时长，检查最后一段后释放。`BulletPool.syncVisual()` 从 renderScene() 调用一次，将物理数值同步到显示物体并按当前相机更新朝向，60Hz 仿真不再重复更新只会在下一张画面中显示的状态。

`SimpleAudioKit` 按音频上下文缓存一份爆炸噪声，仍为每次播放创建一次性源节点，播放结束断开完整音频链；更换上下文才重建缓存。InputController 的 blur／focus 沿用 GameApp 可见性处理，失焦停下帧循环并进入暂停，聚焦重置时钟并显示暂停，不自动恢复战斗。

`tests/target-index.test.js` 与暴力扫描对照验证顺序、跨桶、负坐标、大体积目标、位图边界及存储复用；`tests/performance-experience.test.js` 覆盖敌人、门、道具和途中补给／巢穴／晶体的高速斜射、真实击退跨桶、30／60fps 仿真一致且显示同步次数对应绘制帧、失焦暂停，以及千次爆炸只创建一份缓存且音频节点全部断开。


## Three.js r187 边界

引擎边界导出 npm r187 的现行 API 和 Reflector，使用 mergeGeometries，未提供已删除 API 的兼容别名。颜色空间由 ColorManagement 管理，图片／Canvas 颜色纹理使用 SRGBColorSpace，高度纹理裁片使用 NoColorSpace。显式 CSS 颜色不再二次 convertSRGBToLinear()。自定义材质取 vMapUv，对应 mapTransform，并使用 colorspace_fragment；道路的单次细节取样与导数法线仍保留。

灯光强度由原主题值乘 Math.PI 迁移。WorldRenderer 构建完成后用 bindMaterialEnvironment() 将共享 PMREM 显式绑定到标准材质，保留 envMapIntensity 的各自配比，材质不会取得该源图的释放权。新版 CapsuleGeometry 的第二参数是完整高度，桥梁横梁增加原胶囊端部高度以保持跨距。图片面片显式 forceSinglePass，EffectBatches 在材质分组和绘制统计中保留此标记，上传前清理并设置新的 updateRanges。

`tests/engine-upgrade.test.js` 核对版本／锁文件、颜色数值和数据纹理、实际 ShaderChunk 依赖、单次绘制、现代缓冲更新范围、环境图强度与生命周期。验收工具独立收集 renderer.debug.onShaderError，在 shaderAudit 参数下绘制全地图、近岸和实例特效，正式 dist 不包含该工具或错误日志收集逻辑。更多变更及来源见 `docs/three-r187-migration.md`。

## 致命伤害与门牌绘制边界

`GameApp._endIfDefeated()` 在敌方技能、障碍／接触、Boss、途中事件与陨石结算后检查小队人数，归零时立即结束后续战斗。`PlayerGroupController.addUnits()` 拒绝为归零小队补人，避免同一步的精英／破门奖励意外复活。新开局重新创建小队，不受此限制。增益门入口同时检查死亡与已消耗状态，防止内部重复调用奖励。

`BuffGate` 与 `DoorEntity` 的战斗数值即时变化，贴图通过 `visualDirty` 合并刷新。`renderScene()` 在主画面和反射提交之前调用 `flushVisual()`，同一绘制帧只上传最终绘制结果；可见性与死亡／消耗状态共同决定是否需要重画。`tests/audit-regressions.test.js` 验证跨系统致命伤害、零人数奖励、重复门奖励，以及 24 次命中、隐藏／恢复、销毁时的绘制次数。

## 首领完整身体连续帧与攻击同步

`data/boss-motion.js` 登记通用、海港、冰川三类角色，每类六段动作：步行、武器、投掷、砸地、横扫、引导。步行、武器、投掷、横扫、引导各 12 个原始帧；砸地换成独立 6×4 图集的 24 帧动作。每类另有 12 帧右手动作（海港为右手甩锚，通用／冰川为右手施法），共四张源图，当前实际使用 288 个原始帧。`tools/measure-boss-motion.js` 离线测量每格、每段的站立高度、根位置和脚底基线；不重采样原图，不逐帧按轮廓放大或居中，保留屈膝、前倾和转体造成的真实轮廓变化。旧分件和八姿势原图归档，旧骨骼拼接代码已移除。

`BossArt` 按真实战斗事件推进动作。蓄力帧走到出手前，`release()` 立即切到发射帧，再读取图像对应的手部／炮口锚点。砸地的下落段覆盖释放到实际撞击之间的时间；武器及投掷的完整收招独立于弹体飞行。引导领域期间保持对应动作，领域结束才收手；步行按真实距离推进，放置或切关不算步行距离。暂停和选卡冻结所有动画与插值时钟。

`tools/build-boss-motion-field.js` 使用离线多尺度图块对应估计每对原始帧的位移；生成 `data/boss-motion-field.js`，不改写原图。`BossSequenceView` 改为 32×32 分段的连续曲面，仍只有一个材质通道，四个私有 UV／加载视图共享源图像存储。顶点 shader 用位移数据将原姿态逐步推向下一姿态，同时移动目标帧的采样坐标，将对应部位对齐后再混合颜色；不再只在原位置叠加两张不同剪影。两个颜色采样保留 alpha 预乘和格子边界，避免透明 RGB 和相邻格串入。跨动作 0.09 秒过渡；每段共用根位置和站立比例。迟到源图继续使用已有完整角色，不与未加载的透明占位图混合，加载完成按当前战斗时钟追上。每关取消订阅并释放四张私有纹理；源图按原按需缓存策略跨关保留。

专属 `boss_projectiles_v1` 的炮弹、冰矛、毒团、孢子、晶锥和链锚等与完整角色分开绘制。半血后等待已提交攻击结束，进行 0.65 秒示威，再加快攻击；双发相隔 0.18 秒，各自在落地时结算并保留安全车道。有限领域、真实伤害和警示范围继续由战斗系统统一管理，画面使用同一范围。

验收：`tools/art-review.html?chapter=7&bossMotion=1` 播放完整实战；`pose=0`～`11` 定格当前攻击帧，`chapter=3&pose=slam` 检查接地姿态；`bossAudit=all` 检查全部主题动作、技能、伤害与 GPU 编译。验收入口不进入正式包。生成提示词保存在 `assets/boss-motion-prompts.json`，并登记在 `assets/generated-art.json`。

`BossMotionFields` 按应用缓存三类 RG 位移纹理，当前类型首次访问时解码，切关复用，应用销毁释放。每张为 32×3072、192 KiB 原始双通道数据，无 mipmap；32×32 分段共 1089 顶点、2048 三角形，位移采样放在顶点阶段，不在手机上估计光流或读回 Canvas。测试使用已知位移纹理检验方向／距离，并检查所有插值曲面的朝向与生命周期。

美术验收可加 `bossFadeOnly=1` 对照原交叉淡化；`chapter=3&bossMotion=1&pose=slam&motionFrame=14.5` 检查下挥中间位置。三张新砸地原图及背景清理提示词登记在 `assets/boss-slam-prompts-v3.json`。旧图集上未再使用的砸地段保留为原始创作记录。


## 首领左右手与固定武器

`BossArt` 按语义动作分别保存换手计数，武器、投掷、持续引导各自按左／右／左轮流；海港的甩锚另行轮流，肩炮始终使用固定炮口。双手砸地、冲锋、示威不消耗单手轮次，暂停只冻结时钟，新关重新建立计数。当前单次连发沿用本轮选中的同一只手，下一轮换手。

右手投射使用独立 `rightCast` 源动画，海港右手甩锚使用 `rightSweep`，不在运行时翻转整个人物。`action` 保留武器／投掷等语义，`clip` 选择实际源图；位移数据也为新动作离线生成。引导原图已有双掌前伸姿态，只切换选定掌心。三套右手图集及生成、方向修正、背景清理提示词登记在 `assets/boss-right-prompts-v4.json`。

每个阶段保存 `hand`。武器开始时先选手／动作再创建蓄能，实际出手读取同侧的图像锚点；弹体记录选手，领域及链锚继续使用该阶段的手掌。换手不改变弹数、伤害、攻击间隔、锁定落点和安全车道。`tests/boss-hands.test.js` 覆盖 10 个手投首领左右发射、固定肩炮、左右甩锚、投掷／光束独立轮流、暂停／重开以及双方真实伤害与闪避。

验收页 `hand=right&bossMotion=1&pose=5` 检查真实右手武器出手；加 `bossSkill=0` 查看投射技能，海港 `bossSkill=1` 查看甩锚。`bossAudit=all` 还要求每种主题实际使用过左右两手。
