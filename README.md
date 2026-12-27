# Stone Free 与 Soft & Wet Next

> 本分支用于 2.0 本地开发。[当前进度与验证](docs/NEXT-2.md) · [2.0 隔离试用](docs/TEST_UI.md) · [可选包和摘要](docs/NEXT-2.md#本地组合核对) · [一页兼容契约](docs/COMPAT-CONTRACT.md)。下方 1.0.0 正式版说明只对应发布标签。2.0 的第三方增强可按需独立安装。

**Soft & Wet** 给 DoL 提供深色阅读界面、侧栏、贴边工具柄和界面设置。**Stone Free** 是它内置的界面引擎，也可以单独使用。作者能给原版加一个窗口，或提供自己的整套主界面。

[从这里接手](docs/HANDOFF.md) · [产品设计](docs/DECISIONS.md) · [技术架构](docs/ARCHITECTURE.md) · [作者指南](docs/AUTHORS.md) · [实载记录](docs/LOADER.md)

## 2.0.0-rc.1 本地候选

[中英文更新说明](docs/RELEASE-2.0.md) · [English quick start](docs/TEST_UI.md#quick-start) · [实载与回退](docs/NEXT-2.md#当前候选)

- [主包与操作说明](docs/TEST_UI.md)包含阅读、设置、衣柜、存档、服装店、厨房、战斗和快捷工具。单装可用，已内置 Stone Free。
- [天气氛围](weather/README.md)从 alpha.17 起随主包安装。先停用旧版 SoftWetWeather 并重载。在「界面设置 → 界面外观」的 Acrylic 玻璃下方选静态或轻动态。默认关闭。雨、雪、雾和凝水只沿玻璃窗边缘显示，角色侧栏更淡。
- 第三方 Mod 由玩家另行安装。五个增强包在独立 Compat 仓各自构建，按需选择。从 1.0 升级且希望保留原有增强时，按[版本表](docs/RELEASE-2.0.md#安装和升级)选择对应的兼容包。保留 ModHub，当前配套的 ModHub 适配为 0.1.4。

## Soft & Wet Next 1.0.0

**以 [Thalia 0.5.13.8](https://github.com/MaplebirchLeaf/DoL-Thalia/releases/tag/v0.5.13.8-20261211) 为实载验证基线，兼容同结构的 0.5.13.x 补丁。0.5.12.x 请继续使用一代 Soft & Wet 5.0.0。**

实测使用中文整合包（20261211）和内置 ModLoader 2.102.0。侧栏或正文结构不匹配时保留原版界面。安装前备份进度，停用一代 StoneFreeHost 和 DoLGameUI。

- **使用 Soft & Wet**　只导入 `SoftWetNext-1.0.0.mod.zip`，已内置 Stone Free。重载后从侧栏或贴边工具柄打开「界面设置」。选墨线、松影或暮砂，再单独调强调色和玻璃。可在「阅读排版」里试用本机的 TTF 字体。[安装、升级与卸载](https://github.com/102326/DoL-UI-Soft-Wet/blob/v1.0.0/docs/TEST_UI.md)
- **只加工具或另一套界面**　先装 `StoneFreeNext-0.1.7.mod.zip`，再装旅行笔记或纸页阅读。已有 SoftWetNext 时，这两个示例也可以直接装在它后面。若保留独立框架，请将它排在 UI 和工具之前。早期测试包同样标为 0.1.7，请同步换成本次配套包。[扩展组合](docs/TEST_PAIR.md)
- **混装**　整合包自带 MapleBirch 5.6.7 和枯木逢春 3.1.6。另装 ModHub、独立社交头像或 Cheat Extended 时，沿用各自入口和业务逻辑。[五项兼容与限制](docs/COMPATIBILITY.md)
- **切换主界面**　多套界面首次并存时先显示原版。从「选择主界面」保存选择，保留游戏进度后重载。

用 `SHA256SUMS.txt` 核对下载的 ZIP。参见 [Windows 与 Android 验证范围及完整摘要](docs/LOADER.md#核对-100-正式包) · [English quick start](https://github.com/102326/DoL-UI-Soft-Wet/blob/v1.0.0/docs/TEST_UI.md#quick-start)

## 离线工作台

开发用 Node 26.12.1 及以上的 26.x 和系统 Chrome。公司电脑只使用中性页面。首次在仓库根目录运行以下两条命令。

```sh
npm ci
npm run build:desk
```

在 Chrome 中打开 `dist/desk.html`，Mac 可用 `open dist/desk.html`。页面生成后可离线使用，无需游戏、服务或 Python。下面的参数加在文件名末尾。

| 候潮站入口 | 可以直接试的操作 |
| --- | --- |
| 连读 | 在正文中段查物品，打开阅读排版就地试读，取消后检查位置 |
| `?rail` 角色侧栏 | 缩宽度到 390 px，打开角色概览、设置和日志，再逐层返回 |
| `?shop` 海岸衣铺 | 搜「夹克」，切换配色，缩窄窗口，返回后继续挑选 |
| `?wardrobe` 值班衣柜 | 切换部位、换装、放大立绘，构造同名或迟到绘制。[和游戏的差别](docs/LOADER.md#衣柜节点在什么时候换掉) |
| `?round` 灯塔值守 | 定位已选项，再交班换轮。只模拟一组选项，不能验证真实结算 |

## 按改动选择检查

维护入口见 [AGENTS.md](AGENTS.md)。先从[交接](docs/HANDOFF.md)选对包和环境。报告问题时附触发步骤、实际和预期结果，并说明同起点的原版能否复现。离线样例、真实加载和设备结果分开记录。

- **偏好与窗口**　`npm test` 执行类型和浏览器等检查。`npm run build` 可单独生成 `dist/index.html?settings`、`?controls` 对照入口及 `dist/studio.html` 海岸材质页。
- **阅读和页面**　`npm run test:desk` 生成并检查工作台。传入环境变量 `DOL_NEXT_TEST_TTF` 指向可用的本地测试字体可加验保存和重载。未提供时只验取消信号和无效文件。需要连续点按或换轮时追加 `-- --input-stress --round-stress`。
- **安装包与扩展**　另需 Python 3。`npm run build:mods` 生成 UI 和独立引擎，`npm run build:examples` 加上两个扩展包和 `dist/authors.html` 离线示例。摘要在 `dist/mods/` 和 `dist/examples/` 各自的 `SHA256SUMS.txt`。
- **天气氛围**　`npm run build:examples` 会把四张 WebP 打入主包。再运行 `npm run build:desk` 和 `npm run test:weather` 验证资源、界面与释放。只在维护纹理时用 `node weather/bake.mts` 重新生成四张图片，并复查画面和摘要。
- **连接与生命周期**　构建示例后运行 `npm run test:versions` 和 `npm run test:examples`。[真实 Loader 复验](docs/LOADER.md#如何复验)另用家庭隔离环境。

[研发总纲与兼容范围](docs/CHARTER.md) · [从源码改设置或加工具](docs/ARCHITECTURE.md#从哪里改)
