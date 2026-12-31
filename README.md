# Soft & Wet Next 2.2.0

[下载主包](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SoftWetNext-2.2.0.mod.zip) · [全部附件与更新说明](https://github.com/102326/DoL-UI-Soft-Wet/releases/tag/v2.2.0) · [安装、升级与回退](https://github.com/102326/DoL-UI-Soft-Wet/blob/v2.2.0/docs/TEST_UI.md) · [English](docs/RELEASE-2.2.md#english)

开发分支的本地候选为 **3.0.0-rc.2**，上方下载仍为正式版 2.2.0。[试用说明](docs/TEST_UI.md) · [手机排版与大字号](docs/RC-3.0-2.md) · [rc.1 场景复查](docs/RC-3.0.md) · [枯木手机店](docs/PHONE-3.0.md) · [R5 双端回归](docs/R5-3.0.md)。

**首次安装只需主包，从 2.1.0 或 2.0.0 升级只需替换主包。** 天气和 Stone Free 已内置。五个兼容包按你启用的 Mod 选装。

本次在 Windows 和 Android 上实测了中文 Thalia 0.5.13.8。其余 0.5.13.x 补丁按页面结构兼容，未逐版实测。0.5.12.x 请继续使用[一代 5.0.0](https://github.com/102326/DoL-Game-UI/releases)。

## 2.2 有哪些变化

- **衣柜部位移到顶部。** 展开侧栏时，清单有更多横向空间。收起侧栏，仍可在清单旁查看立绘。窄屏可以横滑，也可以点右侧箭头翻组。翻组只移动部位条，选中部位才会换清单。
- **切部位时少刷一次清单。** 在 Windows 上测试开局和 84 件衣柜，从头饰切到上装时，等到「穿上」按钮可用的时间都缩短了。切回来时保留该部位的搜索、排序和浏览位置。键盘焦点跟随选中的新按钮，左右方向键、Home 和 End 移动焦点，回车或空格选中。
- **从套装部件找到整套衣服。** 例如在「内衣（下装）」看到学校泳装下部，点「前往上装」就能找到对应的学校泳装。跳转不会自动穿戴。剪开套装后，上下装可以分别操作。
- **更容易看出选了哪一项。** 衣柜部位、服装店分类和设置页签都用强调色与短线标出当前选择。打开「减少动态」后，短线直接切换位置。
- **修复两处问题。** 服装店打开「比一比」后缩窄窗口，角色侧栏会让出空间，避免对比意外关闭。工具柄在页面局部刷新后也会放开已经移除的控件。

[更新、安装和已知问题](docs/RELEASE-2.2.md) · [上一版 2.1.0](https://github.com/102326/DoL-UI-Soft-Wet/releases/tag/v2.1.0)

## 安装与可选兼容包

先备份存档和旧包。停用旧版 StoneFreeHost、DoLGameUI 和单独的 SoftWetWeather，导入 [SoftWetNext-2.2.0.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SoftWetNext-2.2.0.mod.zip)，每个技术名只启用一份。重载后从侧栏打开「界面设置」。

**从 2.1.0 或 2.0.0 升级只需换主包。** 五个兼容包和独立 Stone Free 0.1.7 与上次发布的文件相同。

从 1.0 升级时，原来内置的五项第三方界面增强已拆为独立包。保留原 Mod，按需安装对应的增强包。未安装增强包时沿用目标 Mod 自己的界面。没有公共前置包。

| 已启用的目标 | 可选兼容包 |
| --- | --- |
| ModHub | [SoftWetCompat-ModHub-0.1.4.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SoftWetCompat-ModHub-0.1.4.mod.zip) |
| MapleBirch | [SoftWetCompat-MapleBirch-0.1.2.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SoftWetCompat-MapleBirch-0.1.2.mod.zip) |
| DOL-NPC-Avatars-Mod | [SoftWetCompat-NPCAvatars-0.1.0.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SoftWetCompat-NPCAvatars-0.1.0.mod.zip) |
| Cheat Extended | [SoftWetCompat-CheatExtended-0.1.1.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SoftWetCompat-CheatExtended-0.1.1.mod.zip) |
| Deadwood-Reblooms | [SoftWetCompat-DeadwoodReblooms-0.1.1.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SoftWetCompat-DeadwoodReblooms-0.1.1.mod.zip) |

[SHA-256 校验清单](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SHA256SUMS.txt) · [已知问题](docs/RELEASE-2.2.md#必要注意事项) · [1.0.0 历史版本](https://github.com/102326/DoL-UI-Soft-Wet/releases/tag/v1.0.0)

**English** · Wardrobe tabs now sit above the list. For linked outfits such as the school swimsuit, the bottom card can take you to the matching top without changing what you wear. After you separate the outfit in the game, you can wear the pieces independently. [Download the main ZIP](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SoftWetNext-2.2.0.mod.zip) for the interface, weather and Stone Free. From 2.1.0 or 2.0.0, update only the main ZIP. From 1.0, keep your existing mods and add the matching optional UI packages above. [Installation and known issues](docs/RELEASE-2.2.md#english).

## 扩展开发

如只开发工具或另一套界面，可使用[独立 Stone Free 0.1.7](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/StoneFreeNext-0.1.7.mod.zip)。已安装主包时通常无需重复安装。参见[作者指南](docs/AUTHORS.md)、[扩展组合](docs/TEST_PAIR.md)、[一页兼容契约](docs/COMPAT-CONTRACT.md)和[验证范围](docs/NEXT-2.2.md)。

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
- **安装包与扩展**　另需 Python 3。`npm run build:mods` 生成 UI 和独立引擎，`npm run build:examples` 加上两个扩展包和 `dist/authors.html` 离线示例。摘要在 `dist/mods/` 和 `dist/examples/` 各自的 `SHA256SUMS.txt`。构建示例后可运行 `python -OO package_pair_test.py`（macOS 用 `python3`），核对优化模式下的包内容、许可、内置框架、异常输入和摘要。
- **天气氛围**　3.0 开发分支的 `npm run build:examples` 只把雨、雪、雾三张 WebP 打入主包。再运行 `npm run build:desk` 和 `npm run test:weather` 验证资源、界面与释放。只在维护纹理时用 `node weather/bake.mts` 重新生成四张图片，复查画面和摘要。凝露图只留作维护素材。
- **连接与生命周期**　构建示例后运行 `npm run test:versions` 和 `npm run test:examples`。[真实 Loader 复验](docs/LOADER.md#如何复验)另用家庭隔离环境。

[研发总纲与兼容范围](docs/CHARTER.md) · [从源码改设置或加工具](docs/ARCHITECTURE.md#从哪里改)
