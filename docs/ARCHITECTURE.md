# Stone Free 与 Soft & Wet · 第二代架构

**Stone Free 管窗口和资源，Soft & Wet 决定体验，游戏和扩展保有自己的操作。** 单包只是安装方式。引擎不导入 UI 或 Vue，同一份工具也能服务其他主界面。

[产品设计](DECISIONS.md) · [接入示例](AUTHORS.md) · [真实 Loader 记录](LOADER.md)

## 安装与启动

```mermaid
flowchart TD
  loader["ModLoader"] --> bundle["SoftWetNext 单包"]
  loader --> standalone["可选的独立 StoneFreeNext"]
  standalone --> engine["Stone Free 同页单例"]
  bundle -->|先执行内置引擎| engine
  bundle -->|再执行界面入口| product["Soft & Wet · Vue 3"]
  loader --> tool["旅行笔记等独立工具"]
  loader --> reader["纸页阅读等其他主界面"]
  product -->|registerInterface| chooser["主界面选择"]
  reader -->|registerInterface| chooser
  engine --> chooser
  tool -->|registerPanel| panels["工具入口和窗口"]
  engine --> panels
  chooser -->|只挂载当前选择| game["游戏侧栏与正文"]
  panels --> game
```

1. [构建器](../build.mts)编译一次引擎。UI 包依次执行 `soft-wet-next.host.js`、`soft-wet-next.js`。独立包另用 `stone-free-next.js`，避开 Loader 的同名脚本缓存。工具排在提供引擎的包之后。
2. [引擎入口](../host/loader.ts)只在 `Symbol.for('stone-free.next.host')` 不存在时初始化。独立包在前就沿用它，后到者不覆盖已有实例。
3. [连接检查](../sdk/connect.ts)核对 API 1、框架 0.1.7 起的 0.1.x、核心方法、调用方身份和顺序。若有独立包，还要检查它先于 UI 和消费者，且与运行实例版本一致。错配或混装第一代 ID 时，拒绝接入并提示。Loader 报了依赖问题也可能执行脚本。
4. [主界面选择](../host/interfaces.ts)只允许一个产品发布配色。没有偏好时，只有一套就启用它，多套先用原版。显式选原版或已选产品缺失时保留原版。保存选择后，由玩家保留进度再重载。

## 从哪里改

| 想做什么 | 入口与职责 |
| --- | --- |
| 改设置 | 从 [UI 入口](../ui/game.ts)跟到[设置窗口](../ui/settings-entry.ts)和[偏好存储](../ui/preferences.ts)。表单持有草稿，消费者只订阅相关字段 |
| 做一个工具 | 仿照[旅行笔记](../examples/notes.ts)注册 Widget，或参照[明信片](../examples/postcard.ts)提供渲染函数。引擎管理侧栏按钮和窗口，作者管理内容与退出 |
| 做另一套主界面 | 参照[纸页阅读](../examples/reader.ts)注册入口、挂载与释放，在启用期间发布强调色、表面色和文字色 |
| 接入已有页面 | [DoL 适配](../host/dol.ts)识别原生区域，产品适配器判断具体任务。单包内的[原窗适配](../ui/native-overlays.ts)核对模组身份、触发入口、窗口结构和控件归属。模组管理、文件和账号仍由上游处理 |

公开接口只约定能力、输入和释放方式。Vue 实例、私有节点和浏览器动画对象留在实现内部。通用加载调度由 Sticky Fingers 负责，原版底层性能由 The Hand 跟进，两者都无需随 UI 安装。

## 偏好如何生效

框架只记主界面选择 `stone-free.next.interface`。Soft & Wet 每个会话共用一个 [TypeScript Store](../ui/preferences.ts)，游戏偏好使用 `soft-wet.next.game.v1`。暗色外观只保存预设名，缺省使用墨线。[界面挂载](../ui/game.ts)将已保存的强调色、窗口底色和文字色交给框架，工具无需读取产品偏好。

- **编辑**时记住起点。试读只影响当前范围，取消时撤掉预览，显示最新保存值。晚挂载的窗口先读有效快照。
- **保存**时只提交改过的字段，合并到最新值。比如改字号时，别把刚拖动的工具柄送回原位。无变化就不写入。未知字段和暂不支持的原始取值保留，运行时用安全默认值。
- **写入成功**后才通知相关订阅者。失败保留草稿和旧值，允许重试。首次通知失败移除该订阅，之后的异常彼此隔离，通知期间拒绝同步重入写入。[偏好回归](../preferences-test.mts)覆盖这些边界。跨标签页同时改同一字段和旧配置迁移另验。

例如[阅读排版](../ui/Settings.vue)在不超过 760 CSS px 且能识别正文时，用 [Range 定位当前行](../ui/reading.ts)。遇到 MapleBirch 的完整三段结构，只调整中段。宽屏或正文无法识别时用窗内样文。切页和关窗都撤掉这次试读。

[正文字体](../ui/local-font.ts)由主界面管理。试读只注册临时 FontFace，放弃时释放。保存时先将字体写入本站 IndexedDB，再提交随机编号。替换或切回系统字体后清除旧文件。读取失败时沿用页面默认字体。Host、存档和扩展配色都不携带字体。

## 窗口、输入和切页

- **设置与工具柄**共享开放的 Shadow Root，各自卸载。[图层](../host/dialog.ts)可退回独立根。模态窗口的浮层放在自己的 dialog 内。检查真实焦点和事件路径，同根的背景控件也不能收到误点。
- **原地抽屉**通过 [presentSheet](../host/sheet.ts) 把已有区域呈现在浏览器顶层，保留原父节点、事件委托和画布。[商店](../ui/shop.ts)和[衣柜](../ui/wardrobe.ts)共用[抽屉显示与清理](../ui/live-sheet.ts)，分别决定返回含义、选择、滚动锚点和回焦目标。缺能力时保留内嵌操作。
- **返回时**先尊重组字和已处理事件，每次只交给最上层可响应者。入口已移除时找仍有效的替代位置，用户已移焦则不抢回。[Thalia 适配](../host/thalia.ts)与侧栏共用游戏版本范围。在 Android 上核对 `backbutton` 频道、唯一订阅者和原回调源码的 SHA-256，不限定 Cordova 点版本。摘要完成后再查绑定归属、数量与可写性，退出时只还原自己仍持有的绑定。
- **切页时**由 `:passageinit` 通知旧页离开，`:storyready` 和 `:passageend` 复核侧栏、标题区和正文。同根更新只刷新需要的部分，换根释放旧挂载。非缓存的 `pagehide` 清理观察器和入口。[工具面板](../host/panels.ts)在明确打开时执行 Widget，重排与换色不重放宏，过期回调不能清理新实例。

## 原生界面的接入与替换

实载基线为 **Thalia 中文 0.5.13.8（20261211）**。运行时接受 `0.5.13` 及其纯数字补丁号。侧栏须有 `body > #ui-bar`、其下的 `#ui-bar-toggle` 和直接嵌套的 `#ui-bar-body > #story-caption`，正文须有 `body > #story > #passages`。挂载和切页时检查，条件不符就保留原生界面。实载测试仍固定 HTML 与外置脚本摘要。购买、试穿、战斗和存档等操作须逐构建验证。

1. 优先**原地调整布局或只读展示**。原有 Widget、第三方入口、画布与事件留在原树，操作前重新查找有效目标，失配时撤回本方增强。
2. 故障可复现时允许**专项替换**。例如[商店搜索](../ui/shop-search.ts)只接管已识别的输入延时，保留原生过滤与分类。签名或绑定不符就保留原处理。需要改写 Widget 时先比较局部修补与替换的成本。
3. 验收时核对**原生操作只触发一次**，同时检查业务结果、宏副作用、父级事件和第三方动态插入。区分当场恢复、切页恢复和重载恢复。迟到或超时不能成为重复提交的理由。

## 技术选型

| 领域 | 取舍 |
| --- | --- |
| 视图与控件 | 严格 TypeScript，Vue 3 只随主 UI 分发。早期长列表对照没有稳定的换框架收益。优先原生 HTML 与局部 Vue 组件，语义 CSS 变量和局部样式。暂不加入额外状态库、组件库、Tailwind 或运行时定位库 |
| 动效 | CSS 和 [Web Animations](../host/motion.ts)处理前景。每个表面有自己的轨道，从当前进度反向，失效时取消。减少动态或能力缺失时直接到终态。复杂编排有明确需求再评估 GSAP |
| 图形 | DOM 负责内容与输入。[局部图形层](../host/graphics.ts)按需绘制。海岸用 SVG，[雨夜和血月](../ui/night.ts)用 Canvas 2D 复用底图。WebGL2 和 PixiJS 留在实验范围。前景与环境各用合适的节奏 |
| 预制素材 | [天气模块](../weather/README.md)随主包带四张 WebP，只加载当前需要的一张。CSS 在玻璃窗内缘做渐隐与运动，雨纹两侧错相、匀速滚动一个完整周期。鼠标和触摸穿透。图标用 SVG |
| 离线构建 | Vite 编译，Python 打包。产品、离线样例和实验依赖分开。公开能力按实际消费者扩展，其他工具无需引入 Vue 或 Soft & Wet |

开关窗口复用当前纹理。关闭天气、玻璃或离开适用场景时移除天气样式、动画和独立监听，废弃过期读取。晴天复用主界面原有的切页和时钟信号，无需轮询。释放验证位图与样式引用不代表浏览器已清空内部解码缓存。海岸试读尚未接入游戏天气。[WebP 的取舍依据](https://github.com/102326/DoL-UI-Soft-Wet/blob/65b7945a3e513a8b5be2bc506192003abf9d6add/docs/HANDOFF.md#L15-L27)来自离线样例。
