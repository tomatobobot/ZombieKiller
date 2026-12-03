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
  App --> UI[GameUI / HudCanvas]
  App --> Platform[InputController / SaveStore / Audio]
  Levels --> Entities[独立实体类]
  Combat --> Entities
  Interactions --> Entities
  Rescues --> Entities
  Entities --> Render[模型、图集与纹理]
  Render --> Assets[AssetStore / manifest]
```

服务通过构造函数获得同一个 `game` 运行上下文，显式读取其中的玩家、实体数组和统计值。这是当前的状态边界；跨服务调用写出服务名，例如 `game.combat.damageEnemy()`、`game.ui.syncTopHud()`，不使用原型混入或动态挂载方法。依赖检查会拒绝循环导入。

DOM 引用归 `GameUI.dom` 管理。实体类负责自身状态和显示对象；它们不查询页面控件或存档。`engine/three.js` 是唯一的引擎边界，保留本地 r147 文件原样，并兼容浏览器模块与 Node 测试环境。

## 一帧与生命周期

战斗状态依次执行：输入和前进 → 玩家动画 → 自动射击 → 子弹碰撞 → 场景交互 → 救援 → 延迟打击 → 特效 → 相机 → 胜负判断。暂停状态不执行这些战斗更新，结算与大厅保留原有展示行为。

`startChapter()` 清理旧局、构建地图、重置统计、创建玩家和关卡实体，然后进入战斗。前八关分别位于 `levels/chapters/`，第 9～100 关复用 `levels/procedural.js`；难度仍来自原来的三套倍率。

`destroy()` 是应用的终止操作：取消动画帧、移除输入和 UI 事件、释放关卡对象、释放渲染器及环境贴图目标。需要再次挂载时创建新的 `GameApp`。输入在窗口失焦时清除按键与拖动状态，防止返回页面后继续移动。

## 资源归属

| 资源 | 归属与释放时机 |
| --- | --- |
| PNG 源纹理、图集切片、公共程序纹理 | 页面级仓库/缓存，跨关卡复用 |
| 公共实体几何体 | 标记 `userData.shared`，实体销毁时保留 |
| 关卡几何体、材质、天空和决战台贴图 | 关卡切换时由 `disposeBranch()` 释放 |
| 私有动画纹理、道具贴图和标签 | 标记 `userData.levelOwned`，实体销毁时释放 |
| 资源加载订阅 | 保留 `onTextureReady()` 返回的取消函数，销毁实体时取消 |
| DOM / 窗口事件 | 使用 `EventScope`，界面重新生成或应用销毁时清理 |

所有源图片通过 `assets/manifest.js` 和 `AssetStore` 加载。URL 相对于清单模块解析，适配子目录托管和 `dist/` 预览。`preload()` 复用同一个 Promise，失败资源会记录在 `errors`，完成后进入 `ready` 或 `error` 状态，不让等待过程悬挂；刷新页面会重新加载。

图集使用前先检查格数、行列顺序及透明通道。角色在源图到达前使用透明占位纹理；替换大图统一调用 `bindTextureImage()`，先释放占位图的 GPU 分配，避免 r147 在延迟加载时出现角色透明的问题。

## 常见修改位置

| 修改内容 | 入口 |
| --- | --- |
| 武器伤害、射速与弹道参数 | `src/data/weapons.js` |
| 敌人基础属性 | `src/data/enemies.js` |
| 难度倍率 | `src/data/difficulties.js` |
| 地图主题颜色与地形 | `src/data/biomes.js`、`src/world/world-renderer.js` |
| 战役长度、速度、起始人数和 Boss 血量 | `src/data/campaign.js` |
| 前八关某个门、道具或尸潮的位置 | 对应的 `src/levels/chapters/chapter-XX.js` |
| 后续关卡的生成规则 | `src/levels/procedural.js` |
| 救援位置与奖励流程 | `src/systems/rescue-system.js` |
| NPC 名称、图集行与无线电文案 | `src/data/survivors.js` |
| 子弹碰撞与技能 | `src/systems/combat-system.js` |
| 道具碰撞、破坏与奖励 | `src/systems/interaction-system.js` |
| HUD、弹窗和控件事件 | `src/ui/game-ui.js`、`src/ui/hud-canvas.js` |
| 资源路径与图集元数据 | `src/assets/manifest.js` |

增加一个实体时创建独立模块，通过关卡生成器实例化，并实现 `update()`、`dispose()`。增加手工关卡时在 `LevelBuilder` 的显式注册表中登记；不要恢复以字符串查找 `GameApp` 方法的方式。

## 存档与测试

`SaveStore` 保持 `dly_minigame_1022_save_v1` 键名与原有字段，校验非法关卡、难度、金币和已通关列表；读取受限或 JSON 损坏时使用默认值。`GameApp({ persist: false })` 不读取或写入正式存档；美术验收页通过 `?preview=1` 启用此模式，无需覆盖内部保存方法。

`tests/helpers/browser.js` 提供浏览器替身；测试直接导入生产模块，不读取源码字符串再通过 VM 执行。`loading.test.js` 使用延迟完成的加载器覆盖素材到达前重开关卡的情况。

`tests/fixtures/campaign-layouts.json` 在此次重构前从旧版本采集，记录 300 组实体数量与布局/数值摘要；排除了随机出生偏移和纯装饰相位。计划调整玩法数值时，应同时审查并更新相关基线，不能为让测试通过而直接用当前实现覆盖它。视觉变化仍应通过美术验收页检查。
