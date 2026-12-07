# Three.js r147 → r187 迁移

目标为 2026-12-07 核实的官方最新正式版 r187，npm 精确依赖 `three@0.187.0`。继续使用 WebGLRenderer 和 Reflector，通过 npm 管理与打包。r188 此时只存在开发中的迁移条目，没有采用未发布版本。

## 适配内容

- `Texture.encoding`／`outputEncoding` 改为 `colorSpace`／`outputColorSpace`；颜色图片与 Canvas 为 SRGBColorSpace，高度数据为 NoColorSpace。
- 保留新版自动 ColorManagement，删除已自动转换 CSS／十六进制颜色后的二次手动转换，防止水色、船漆和岸坡过暗。
- `mergeBufferGeometries` 改为 `mergeGeometries`，直接使用新名称。
- 自定义材质使用 `vMapUv` 和 `colorspace_fragment`，覆盖道路、山脚、船舶尾流、遗城／洞窟地标、水与岩浆。
- 实例属性上传使用 `clearUpdateRanges()` 和 `addUpdateRange()`，不继续访问已删除的 `updateRange`。
- 平面双面透明素材显式启用 `forceSinglePass`，批次键和绘制统计也保留该属性，避免渲染次数无意增加。
- 阴影类型迁移到新版 PCFShadowMap。半球光和方向光强度乘 Math.PI，维持既有主题的强度基准；色彩与新版 PBR／PMREM 仍可能有细微差异。
- 显式绑定共享环境图，保留每个标准材质的 envMapIntensity，避免隐式环境图使用 scene.environmentIntensity 覆盖各自强度。
- CapsuleGeometry 的完整高度参数包含端部，横梁尺寸补回两个胶囊端部，保持原跨距。
- 保留反射分辨率、更新频率、资源归属、延迟图片分配与压缩混淆构建；新版反射目标采用引擎的半浮点格式。

## 浏览器与验收

需要支持 WebGL2、WeakRef、FinalizationRegistry 的现代浏览器。图形初始化失败时会提示使用新版浏览器，HTTP 开发／部署仍正常支持。

CPU 回归额外覆盖颜色精确转换一次、ShaderChunk 引用、原始纹理颜色空间不被数据裁片修改、实例缓冲更新范围不累积、环境图独立强度和共享资源释放。Safari 的实际 GPU 验收已覆盖 11 种地图，包括水岸近景与实例特效，编译错误为 0。手机尺寸预览验证布局与图形路径，不替代 iPhone 真机性能测试。

开发或验收包可打开 `tools/art-review.html?shaderAudit=1`；添加 `mobile=1` 和 `quality=low` 可检查其他渲染路径。正式发布包排除此工具，继续加密图片、压缩与混淆脚本。

## 官方来源

- [r187 发布说明](https://github.com/mrdoob/three.js/releases/tag/r187)
- [Three.js 官方迁移指南](https://github.com/mrdoob/three.js/wiki/Migration-Guide)
- [r155 灯光强度迁移说明](https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733)
