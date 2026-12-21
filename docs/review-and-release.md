# 本地验收与发布

[返回首页](../README.md) · [玩法指南](gameplay.md) · [架构与维护](architecture.md)

## 选择运行环境

首次使用在项目根目录执行 `npm ci`。下面三种服务都只监听 `127.0.0.1`。表中给预览服务指定了不同端口，方便同时对照。

| 目的 | 构建 | 启动服务 | 打开 |
| --- | --- | --- | --- |
| 调整玩法、查看原图 | 无需构建 | `npm run dev` | [大厅](http://127.0.0.1:8765/) · [验收工具](http://127.0.0.1:8765/tools/art-review.html) |
| 检查打包后的脚本和原图加载 | `npm run build:review` | `npm run preview:review -- --port 8768` | [验收包](http://127.0.0.1:8768/tools/art-review.html) |
| 检查实际发布画面与下载量 | `npm run build` | `npm run preview -- --port 8766` | [正式包](http://127.0.0.1:8766/) |

开发服务直接读取 PNG。验收包将原始 PNG 封装为加密资源，保留检查工具。正式包会先尝试转为 WebP，再封装为加密资源，并移除验收页和应用对象调试入口。**核对画质、体积与加载时间时，以正式包为准。**

游戏使用浏览器本地存储，换浏览器、域名或端口后可能看不到原进度。在游戏地址后加 `?preview=1` 可临时禁用存档读写。验收工具内嵌的游戏已开启这个选项。

## 大厅或关卡加载失败

进度条显示「正在重试未加载的资源」时，可以等待自动恢复。如果出现失败提示，点击「继续加载」只重新请求失败的资源。断网后浏览器报告连接恢复时，游戏也会自动继续。点击「刷新页面」则会重新启动游戏。

若正式包持续报 404，先刷新页面获取新入口。仍然失败时，在浏览器开发者工具的网络面板查找失败的 `resource.*.bin`，对照控制台的 `Scene asset unavailable` 和资源名，检查线上文件是否完整、脚本与资源是否来自同一次构建。若看到「游戏启动失败」，请先查看入口脚本是否加载成功以及 WebGL 2 是否可用。

## 快速复现

以下链接使用默认开发端口。要在验收包上检查，把端口改成 8768。参数解析和试玩初始条件见 [art-review.js](../tools/art-review.js)。

| 检查目标 | 可直接打开的示例 | 观察重点 |
| --- | --- | --- |
| 关卡与界面 | [第六关竖屏](http://127.0.0.1:8765/tools/art-review.html?chapter=6&mobile=1) · [战区回放](http://127.0.0.1:8765/tools/art-review.html?ui=campaign&mobile=1) | 用 `chapter` 指定关卡。手机预览将内嵌页面宽度限制为 390 像素。 |
| 巡逻与精英 | [沿途战斗](http://127.0.0.1:8765/tools/art-review.html?chapter=8&route=1) · [精英分岔](http://127.0.0.1:8765/tools/art-review.html?chapter=4&branch=elite) | 普通怪补充、医疗箱掉落、精英清场后自动强化，保持拖动应能连续换道。 |
| 固定落点与闪避 | [空袭穿越](http://127.0.0.1:8765/tools/art-review.html?chapter=2&encounter=airraid) · [怪物进攻](http://127.0.0.1:8765/tools/art-review.html?chapter=17&threats=1) | 预警锁定后再换道，对比留在原地的损失。 |
| 强化与途中目标 | [自动进阶](http://127.0.0.1:8765/tools/art-review.html?chapter=3&upgrade=evolution&build=frostCore) · [护送维修车](http://127.0.0.1:8765/tools/art-review.html?chapter=501&event=convoy) | 检查自动进阶、持续移动、任务时限和奖励。 |
| 首领与怪物动作 | [首领实战](http://127.0.0.1:8765/tools/art-review.html?chapter=7&boss=play) · [喷吐动作定格](http://127.0.0.1:8765/tools/art-review.html?chapter=7&monsterMotion=SpitterEnemy&monsterFrame=5.5) | 对照攻击动作、发射位置、命中和收招。 |
| 水面与地标 | [海港帆船](http://127.0.0.1:8765/tools/art-review.html?chapter=1&vessel=sail) · [生化水岸](http://127.0.0.1:8765/tools/art-review.html?chapter=7&shore=1) · [风暴海岸](http://127.0.0.1:8765/tools/art-review.html?chapter=501&sceneClose=1) | 检查船只倒影、岸线接缝和地标落地。 |
| 加载与渲染 | [按需加载](http://127.0.0.1:8765/tools/art-review.html?chapter=6&assetAudit=1) · [着色器巡检](http://127.0.0.1:8765/tools/art-review.html?shaderAudit=1&mobile=1&quality=low) · [渲染通道](http://127.0.0.1:8765/tools/art-review.html?renderAudit=passes) | 看状态栏中的资源错误、GPU 错误、绘制次数和帧耗时。 |

**复测关卡难度时，从正常开局开始。** 沿途战斗试玩会跳过原开局，额外补 12 人和 6 层盾。遭遇试玩会补 10 人和 4 层盾。比较调整前后的体验时，保持难度、基地等级和起始武器一致，分别记录固定走一道、主动换道两种玩法到达首领时的人数和主要减员原因。

## 自动化回归

```sh
# 大厅加载、网络恢复、切关和加密资源校验
node --test tests/loading-recovery.test.js tests/scene-loading.test.js tests/background-loading.test.js tests/protected-resources.test.js

# 选路、巡逻、普通怪密度和精英补给
node --test tests/route-balance.test.js tests/route-director.test.js tests/route-choices.test.js

# 高铁、熔岩、闪避和首领前预警
node --test tests/crossings.test.js tests/chapter-six.test.js tests/dodge.test.js tests/gameplay-upgrade.test.js

# 代码检查、完整测试和正式构建
npm run validate
```

[持续集成](../.github/workflows/ci.yml)在 Node.js 20 和 22 上运行完整验证。测试包含 1000 关在三档难度下的生成检查。逻辑测试使用真实 Three.js 场景对象和渲染器、Canvas 替身。画面、触控和持续运行帧率需要在目标浏览器或设备上另行确认。

前 100 关的战斗布局有[快照测试](../tests/campaign.test.js)。改动门、道具或敌人配置后，先核对失败关卡与难度，确认变化符合预期再更新[对应快照](../tests/fixtures/campaign-layouts.json)。

## 资源与发布

- [资源清单](../src/assets/manifest.js)登记原图路径。[道具图集](../src/rendering/prop-art.js)和[技能图集](../src/data/skill-visuals.js)定义游戏中的显示方式。
- 素材来源与制作记录见[基础场景](../assets/generated-art.json)、[战区](../assets/frontier-art-prompts.json)、[地表](../assets/scene-art-prompts.json)、[普通怪动作](../assets/npc-attack-prompts-v1.json)以及首领的[基础动作](../assets/boss-motion-prompts.json)、[砸地](../assets/boss-slam-prompts-v3.json)和[右手动作](../assets/boss-right-prompts-v4.json)。
- [构建脚本](../scripts/build.js)负责打包、压缩和生成带哈希的文件名。[资源封装](../scripts/protect-resources.js)使用 AES-256-GCM。解码所需信息随客户端分发，玩家仍可取得显示内容。原图、源码和提示词应留在开发仓库。

### 发布检查表

1. 运行 `npm run validate`，再用正式包预览确认大厅、战斗、切关和图片加载正常。正式包访问 `/tools/art-review.html` 应返回 404。
2. 只上传完整的 `dist/`。每次构建生成新的资源密钥，HTML、脚本和资源应一起切换版本。回滚同样要恢复整套文件。仓库中的 [GitHub Pages 工作流](../.github/workflows/pages.yml)会在推送到 `main` 或手动触发时构建并发布 `dist/`。
3. 自托管时让入口 HTML 保持可更新。带哈希的资源可以长期缓存。将 `.bin` 作为 `application/octet-stream` 返回。若启用预压缩副本，按请求的 `Accept-Encoding` 选择 `.br` 或 `.gz`，返回匹配的 `Content-Encoding` 和 `Vary: Accept-Encoding`。
4. 若旧站曾公开原图，检查旧 PNG 路径和 CDN 缓存。发布新包不会自动清除旧副本。
