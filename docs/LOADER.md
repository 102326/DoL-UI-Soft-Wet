# Next 首轮 Loader 验收 · 2026-12-15

本轮验证新的游戏入口。离线试读与游戏共用设置组件、B 工具柄、材质变量和 Host 窗口。原生侧栏、角色画布、宏和日志仍由游戏管理。标题页的入口在标题下，进入游戏后随原生侧栏按钮一起滚动。只显示确有对应操作的工具。游戏正文使用原生页面结构，显式段落之间才能应用段距。

## 固定输入与结果

[同一发行档](https://github.com/Lyoko-Jeremie/DoLModLoaderBuild/releases/tag/v2.101.1-dol-0.5.12.13-update-submodule-210d837b351ae70dc58ff2b5393aa5fd0c1a2cf3) 中的两份 HTML 已分别比对原 ZIP 成员。两者都是 DoL 0.5.12.13、ModLoader 2.101.1。隔离 Chrome 158.0.8127.108，未装其他旁加载包。

| 版本或文件 | 结果 | SHA-256 |
| --- | --- | --- |
| 标准 HTML | 通过本批操作 | `9ecc02d91e481054bed564a4fe1975dd5c2e38edc051e9fac350ae5bebe282a5` |
| polyfill HTML | 通过本批操作 | `b2d2dc5902ed6009f574024ba5d1d0484a91d501d75263d91ae7815e5d8f6b02` |
| StoneFreeHost 0.0.1-next.1 | 先载入 | `c86867836125e6bb50e328be2df9fb2a38f5c3eaa11d7861ff3bfa4f825db093` |
| DoLGameUI 0.0.1-next.1 | 后载入 | `402582a1c468d733f4ec6c6d5844ecf189c9e3f1731ef9335bee42a5be33f9c1` |

- 从原生 Mod 管理器一次选入两包，重新载入后比对 IndexedDB ZIP、Loader 实载脚本成员及脚本缓存。确认各一份，顺序与版本正确。两包最初都叫 index.js，Loader 会将 UI 内容拼进 Host 脚本缓存。改用独立成员名后，缓存内容逐字节匹配。
- 从侧栏进入设置，保存 120% 字号。游戏原有 0.2 秒过渡结束后正文达到 19.2 px。键盘换到左侧，点击工具柄重开设置，Escape 回焦，重载保留字号和侧别。
- 从正常 Start Game 进入 Start2。最初侧栏设置入口被角色画布盖住，现移至原生动作下方，实点能打开。通过工具柄打开日志，验证原按钮只收到一次点击，窗口期间工具柄隐藏，关窗恢复，前后按钮为同一节点。390 × 760 桌面窄视口可打开和关闭设置。
- 在新标签页保留同一隔离来源。移除 Host 后 Loader 报依赖缺失但仍执行 UI 脚本，UI 自检后不挂载。移除 UI 后恢复原生入口。此处验证成对移除，未测与旧发行版互换。
- HTML 单文件环境没有外置图片目录。两种输入各六次加载均记录到 `img/ui/weather/thermometer.png` 缺失，未装 Next 的对照同样发生。未拦截或修补游戏错误，未做完整素材视觉验收。

## 复跑

安装本库锁定依赖后执行 `npm run build:mods`，再执行 `npm run test:versions`。后者是中性合同测试，覆盖未知版本不挂载、错序、错配、缺失侧栏和重复挂载。0.5.13.x、0.5.14.x 尚无本轮核实过的游戏输入，不在实测范围。

真实游戏验收仅限已授权的家庭隔离环境。将环境变量 `DOL_NEXT_HTML` 指向上表任一固定输入，执行 `npm run test:loader -- --isolated-adult-test`。该命令通过原生欢迎页，进入一次临时游戏，在新建的非持久 Chrome 上下文内操作。仅从随机回环端口返回该 HTML，其他 HTTP 请求拒绝。完成后关闭实例，记录写入 `dist/loader-9ecc02d9.json` 或 `dist/loader-b2d2dc59.json`。不需要日常 Profile、存档、账号或设备。

后续版本先核对实际 HTML、Loader 与侧栏结构。确认新版本的原生操作、挂载与卸载后再扩展 `ui/game.ts` 的版本入口。
