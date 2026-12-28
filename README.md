# Soft & Wet Next 2.1.0

[下载主包](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.1.0/SoftWetNext-2.1.0.mod.zip) · [全部附件与更新说明](https://github.com/102326/DoL-UI-Soft-Wet/releases/tag/v2.1.0) · [安装、升级与回退](https://github.com/102326/DoL-UI-Soft-Wet/blob/v2.1.0/docs/TEST_UI.md) · [English](docs/RELEASE-2.1.md#english)

> `dev/next` 正在准备 2.2.0。新版把衣柜部位移到顶部，缩短切换等待，并修复服装店缩窄窗口时对比意外关闭的问题。[更新和升级说明](docs/RELEASE-2.2.md) · [双端验证记录](docs/NEXT-2.2.md)。上方正式下载仍为 2.1.0。

**首次安装只需主包，从 2.0.0 升级只需替换主包。** 天气和 Stone Free 已内置。五个兼容包按你启用的 Mod 选装。

本次在 Windows 和 Android 上实测了中文 Thalia 0.5.13.8。其余 0.5.13.x 补丁按页面结构兼容，未逐版实测。0.5.12.x 请继续使用[一代 5.0.0](https://github.com/102326/DoL-Game-UI/releases)。

## 2.1 有哪些变化

- **服装店**　点「比一比」与身上的衣物比较，或固定一件再看另一件。点「定位商品」回到卡片。翻到最后一页，页码紧跟商品，空位不再排成一列虚框。
- **换个分类再回来**　衣柜保留各部位的搜索、排序和浏览位置。服装店保留分类筛选，能找到原商品时可点提示回到上次查看的页码。
- **查找**　「回看」里可以搜索最近 24 页。打开「界面设置」，点放大镜搜索「字号」「天气」等设置，直接跳到对应控件。
- **其他商店**　家具和墙饰可按分类浏览，超市小屏能从顶部查看购物篮。农产品和摊位的数量、勾选与操作区更紧凑。
- **反馈**　打开「界面设置」里的「版本与兼容」，查看并按需复制本机摘要。摘要不含剧情、存档、字体名和路径。

[查看 2.1 更新和已知问题](docs/RELEASE-2.1.md) · [衣柜、存档、战斗、快捷面板和天气用法](https://github.com/102326/DoL-UI-Soft-Wet/blob/v2.1.0/docs/TEST_UI.md) · [上个版本 2.0.0](https://github.com/102326/DoL-UI-Soft-Wet/releases/tag/v2.0.0)

## 安装与可选兼容包

先备份存档和旧包。停用旧版 StoneFreeHost、DoLGameUI 和单独的 SoftWetWeather，导入 [SoftWetNext-2.1.0.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.1.0/SoftWetNext-2.1.0.mod.zip)，每个技术名只启用一份。重载后从侧栏打开「界面设置」。

**从 2.0.0 升级只需换主包。** 五个兼容包和独立 Stone Free 0.1.7 与上次发布的文件相同。

从 1.0 升级时，原来内置的五项第三方界面增强已拆为独立包。保留原 Mod，按需安装对应的增强包。未安装增强包时沿用目标 Mod 自己的界面。没有公共前置包。

| 已启用的目标 | 可选兼容包 |
| --- | --- |
| ModHub | [SoftWetCompat-ModHub-0.1.4.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.1.0/SoftWetCompat-ModHub-0.1.4.mod.zip) |
| MapleBirch | [SoftWetCompat-MapleBirch-0.1.2.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.1.0/SoftWetCompat-MapleBirch-0.1.2.mod.zip) |
| DOL-NPC-Avatars-Mod | [SoftWetCompat-NPCAvatars-0.1.0.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.1.0/SoftWetCompat-NPCAvatars-0.1.0.mod.zip) |
| Cheat Extended | [SoftWetCompat-CheatExtended-0.1.1.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.1.0/SoftWetCompat-CheatExtended-0.1.1.mod.zip) |
| Deadwood-Reblooms | [SoftWetCompat-DeadwoodReblooms-0.1.1.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.1.0/SoftWetCompat-DeadwoodReblooms-0.1.1.mod.zip) |

[SHA-256 校验清单](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.1.0/SHA256SUMS.txt) · [已知问题](docs/RELEASE-2.1.md#必要注意事项) · [1.0.0 历史版本](https://github.com/102326/DoL-UI-Soft-Wet/releases/tag/v1.0.0)

**English** · [Download the main ZIP](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.1.0/SoftWetNext-2.1.0.mod.zip) for the interface, weather and Stone Free. From 2.0.0, update only the main ZIP. From 1.0, keep your existing mods and add the matching optional UI packages above. [Installation and known issues](docs/RELEASE-2.1.md#english).

## 扩展开发

如只开发工具或另一套界面，可使用[独立 Stone Free 0.1.7](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.1.0/StoneFreeNext-0.1.7.mod.zip)。已安装主包时通常无需重复安装。参见[作者指南](docs/AUTHORS.md)、[扩展组合](docs/TEST_PAIR.md)、[一页兼容契约](docs/COMPAT-CONTRACT.md)和[验证范围](docs/NEXT-2.1.md)。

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
