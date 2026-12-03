# ZombieKiller

Three.js 桥梁突围游戏，包含 100 关和 8 种地图主题。

## 本地预览

在项目目录运行 `python3 -m http.server 8765`，打开 http://localhost:8765/ 。

美术验收页：http://localhost:8765/tools/art-review.html 。可切换八种地图与最终关、检查竖屏布局、测试三类救援和查看防化自爆尸；该页面不保存战役进度或金币。

## 新地图与 NPC 素材

使用内置 ImageGen 生成，保留原始 PNG 和透明通道，资源全部随项目本地加载：

- `assets/biome_horizons_v1.png`：八种主题远景，4 列 × 2 行。
- `assets/roadside_props_v1.png`：救援车、沙袋、集装箱、冰川站、遗迹、熔岩管道、生化桶、轨道天线，4 列 × 2 行。
- `assets/survivors_sheet_v1.png`：医疗兵、工程师、侦察员，每类 4 帧，4 列 × 3 行。
- `assets/zombie_bomber_sheet_v1.png`：独立的防化自爆尸四帧动作。

完整生成提示词和图集顺序记录在 `assets/generated-art.json`。`js/world-art.js` 负责图集切片、主题景物、有限数量的环境粒子及幸存者动画。

每关有三次救援机会，靠近 NPC 脚下光环即可接应：医疗兵提供 3 名队员和 2 层护盾；工程师提供 1 名队员和无人机；侦察员提供 2 名队员、15% 射速及 20 点技能充能。奖励遵循现有的数量上限，每名 NPC 仅发放一次，错过救援不扣除队员。新增奖励会降低部分关卡难度，后续可按试玩反馈调整。

## 验证

运行 `node --test tests/world-art.test.cjs`，无需安装 npm 依赖。检查全部 100 关的救援位置、奖励与上限、跳跃/错过/失败状态、暂停与重开、主题缓存及真实 PNG 透明通道。自动测试使用实际 Three.js 场景对象与渲染器替身，最终画面需用浏览器验收页检查。
