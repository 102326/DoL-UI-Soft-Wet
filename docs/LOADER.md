# Loader 实载与复验

**当前证据**　2026-12-16，家庭 Windows 隔离 Chrome 158.0.8127.108，DoL 0.5.12.13 标准 HTML，ModLoader 2.101.1。运行基线 `65b7945`。从原生管理器导入，重载后核对顺序、IndexedDB 中的 ZIP、入口成员和脚本缓存。390 px 指 Chrome 视口宽度。

## 单包安装与扩展复用

- **只装 SoftWetNext**　保存 120% 字号和左侧工具柄，重载后保留。切页后可从侧栏打开设置，日志原按钮响应一次。工具柄关闭回焦，390 px 可用。移除唯一的包并重载，回到原版，框架槽为空。
- **先装独立框架**　只出现一套界面。移除独立包后，内置框架接手，字号和工具柄位置保留。另用 0.1.5 在前，实际实例为 0.1.5，移除后才切到内置 0.1.6。
- **内置框架加旅行笔记**　面板首次打开执行一次 Widget，关闭回焦。移除 UI 只剩工具时，工具不挂载，页面提示一次。仍硬性依赖独立包的旧扩展要保留独立包。

## 独立框架联验

同一份 SFTravelNotes 随 StoneFreeNext 加载。每次按下列组合核对实载内容。

| 主界面 | 观察结果 |
| --- | --- |
| 原版 | 缩到 390 px 仍能输入，Widget 可替换原目标。面板打开时触发原生切页，旧内容释放，再开才重新执行 |
| Soft & Wet | 保存强调色后同一工具跟随。窗口逐层返回，角色概览里的工具关闭后回焦，原画布保留 |
| 纸页阅读 | 多套界面未选择时显示原版，选择后重载只启用纸页。显式选原版或移除当前产品，笔记仍可用 |

## 衣柜节点在什么时候换掉

**当前单包**　120% 字号，1280 和 390 px 均能穿校服，主画布保留。`#sidebar-img-container` 在 `#img` 之外还有温度、物品与提示节点。[立绘放大](../ui/wardrobe-zoom.ts)要求容器内只有无交互立绘，因此游戏中没有放大键。外部关闭后重开只在离线页验证。

**早期双包的原生观察**　从卧室进衣柜、选上装、穿衬衫，衣物行数依次为 1 → 5 → 5。列表容器和角色主画布没换，首行链接每次都换。即使数量相同，也要重新查找当前可用的链接。画布在侧栏，商店的试衣画布属于另一条路径。

[值班衣柜](../review/layout/wardrobe.ts)据此模拟节点替换。重名叠穿、撤走首行和迟到绘制是刻意构造的反例。不能据此判断真实 Mod 的层序或屏幕首次显示时间。

## 仍可用的早期证据

- [Windows 服装店](https://github.com/102326/DoL-UI-Soft-Wet/blob/65b7945a3e513a8b5be2bc506192003abf9d6add/docs/LOADER.md#L20-L44)　StoneFreeNext 0.1.2 与 SoftWetNext 0.0.7。标准和 polyfill 输入下验过搜索、缩窗、选区、试穿、购买一次与返回。中文组字为桌面模拟。使用受控入口进入商场，缺完整服装素材。
- [Android 隔离 Lyra](https://github.com/102326/DoL-UI-Soft-Wet/blob/65b7945a3e513a8b5be2bc506192003abf9d6add/docs/LOADER.md#L63-L84)　0.1.1 与 0.0.6。验过冷启动、角色概览、焦点可见和逐层返回。窄屏为调整视口，触控为 ADB 注入。
- **尚缺**　当前单包的 Android 实载、真实中文输入与边缘手势、完整立绘、游戏新版本、六项选装适配与旧偏好迁移。历史双包和中性页不能补这些结果。

## 核对当前包

| Windows 本批文件 | SHA-256 |
| --- | --- |
| `SoftWetNext-0.0.17.mod.zip` | `09837499d35dc5c4e2bf5c18f13e263329fcb898e87f30f3b60ee91a8a4a7bf2` |
| `StoneFreeNext-0.1.6.mod.zip` | `01e7fd277c39559fc725a73771b9aea091f5cc60886e0d1299f6f583c8e0cb61` |
| `SFTravelNotes-0.0.2.mod.zip` | `9afadfc3353294e78b09d1609708fa624e7fcf1b997bff83b968025dfc9f86dd` |
| `SFPlainReader-0.0.2.mod.zip` | `12b586ef4b85151452ac5c6601a357c32144537c24db6b58ac8aa909b2e70258` |

内置与独立框架脚本字节相同。标准 HTML 的 SHA-256 为 `9ecc02d91e481054bed564a4fe1975dd5c2e38edc051e9fac350ae5bebe282a5`。[输入检查](../loader-test.mts)也接受同发行档的 polyfill HTML。单文件缺外置 `thermometer.png`，原生对照也出现过，未覆盖完整游戏美术。

## 如何复验

只在授权的家庭隔离环境中把 `DOL_NEXT_HTML` 指向已核对的本地输入，使用独立测试数据。先按[开发说明](../README.md#离线工作台)安装依赖。

```sh
npm run build:examples
npm run test:loader -- --isolated-adult-test
npm run test:loader -- --isolated-adult-test --extensions
```

第二条验单包启动和移除，第三条验扩展。独立框架跨版本对照需另备旧包。其他场景每次只选一个参数，`--layout` 查侧栏，`--reading` 查正文，`--clothes` 查商店与衣柜，`--round` 和 `--overlays` 分别查回合和原生窗口。具体入口见[测试脚本](../loader-test.mts)。可运行的场景不等于本批已经执行。

[以往设备、输入与摘要](https://github.com/102326/DoL-UI-Soft-Wet/blob/65b7945a3e513a8b5be2bc506192003abf9d6add/docs/LOADER.md) · [旧工作台记录](https://github.com/102326/DoL-UI-Soft-Wet/blob/65b7945a3e513a8b5be2bc506192003abf9d6add/docs/HANDOFF.md)
