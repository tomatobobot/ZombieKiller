# ZombieKiller · 桥梁突围

一款用 Three.js 制作的竖屏射击游戏。小队自动前进、开火，你负责选路、接应幸存者和躲避攻击。过桥时可以走左道补员，也可以走右道挑战精英，争取在首领战前多拿一次强化。

战役共 **1000 关**，分为 10 个战区，覆盖 17 种地图主题。你可以使用 16 把武器，救援 28 种角色，对抗 34 类敌人（含首领）。大厅提供普通、困难、噩梦三档难度，以及无尽模式和 6 项独立挑战。

## 本地启动

需要 Node.js 20.19 或更高版本，以及支持 WebGL 2 的浏览器。在项目根目录运行以下命令。

```sh
npm ci
npm run dev
```

打开 [游戏大厅](http://127.0.0.1:8765/)，选择难度并点击「出发」。若端口被占用，可运行 `npm run dev -- --port 8766`。请通过本地服务访问，直接双击 `index.html` 无法正常加载模块。

- 想试一局又保留原进度，可以打开 [临时试玩](http://127.0.0.1:8765/?preview=1)。普通游戏将存档保存在当前浏览器的本地存储中。
- 想直接检查某一关，可以打开 [关卡验收页](http://127.0.0.1:8765/tools/art-review.html?chapter=6&mobile=1)。该链接默认选择第 6 关，并模拟手机宽度。

## 操作

| 动作 | 触屏或鼠标 | 键盘 |
| --- | --- | --- |
| 出发 | 点击「出发」 | Enter 或空格 |
| 左右移动 | 在战斗区域横向拖动 | A / D 或 ← / → |
| 闪避 | 朝目标方向拖动后点「闪避」 | Shift（配合左右键选方向） |
| 切换圆阵和三角阵 | 点击顶部阵形按钮 | F |
| 满充能时轰炸 | 点击「轰炸」 | E 或空格 |
| 暂停或继续 | 点击暂停或继续按钮 | Esc 或 P |

完成遭遇或清掉精英分支的敌人后，强化会自动生效。按住方向键或继续拖动就能保持移动。

第一局可以跟着绿色箭头救人、过增员门、拿武器箱。清理成群敌人时用圆阵，遇到重甲敌人时换三角阵。看到高铁预警要让整支队伍离轨，车身经过时仍会持续造成伤害。

[玩法指南](docs/gameplay.md)收录了前八关的关键选路、高铁和熔岩的伤害判定、武器进化、基地与挑战规则。

## 开发与验证

| 命令 | 用途 |
| --- | --- |
| `npm run check` | 检查模块语法、导入关系、关卡配置和资源 |
| `npm test` | 运行自动化回归测试 |
| `npm run validate` | 依次执行检查、测试和正式构建 |
| `npm run build` → `npm run preview` | 构建并预览正式站点 `dist/` |
| `npm run build:review` → `npm run preview:review` | 构建并预览含验收工具的 `dist-review/` |

**发布时只部署同一次构建生成的完整 `dist/`。** 游戏脚本和图片资源必须配套更新。开发服务和验收包包含调试入口，仅供本地使用。详见[验收与发布指南](docs/review-and-release.md)。

## 从哪里修改

| 要调整的内容 | 入口 |
| --- | --- |
| 关卡长度、起始人数、首领生命 | [战役配置](src/data/campaign.js) · [难度倍率](src/data/difficulties.js) |
| 门、道具和初始敌群 | [第 1～8 关](src/levels/authored-chapters.js) · [第 9 关起](src/levels/procedural.js) |
| 沿途怪物密度与补给 | [巡逻编组](src/data/route-packs.js) · [补兵调度](src/systems/route-director.js) |
| 武器、敌人、救援角色 | [武器](src/data/weapons.js) · [敌人](src/data/enemies.js) · [幸存者](src/data/survivors.js) |
| 过桥机关与首领前预警 | [过桥机关](src/systems/crossing-system.js) · [高铁伤害](src/systems/train-impact.js) · [第六关熔岩](src/systems/lava-vents.js) · [首领前尸潮](src/systems/last-stand.js) |

更多资料可查阅[架构与维护](docs/architecture.md)、[性能测试记录](docs/performance.md)、[关键规则与边界验证](docs/invariants-and-proofs.md)和 [Three.js r187 迁移记录](docs/three-r187-migration.md)。
