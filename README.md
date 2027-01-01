# Soft & Wet Next 3.2.0

[下载主包](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v3.2.0/SoftWetNext-3.2.0.mod.zip) · [枯木逢春兼容包 0.1.6](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v3.2.0/SoftWetCompat-DeadwoodReblooms-0.1.6.mod.zip) · [安装与回退](https://github.com/102326/DoL-UI-Soft-Wet/blob/v3.2.0/docs/TEST_UI.md) · [SHA-256](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v3.2.0/SHA256SUMS.txt) · [全部附件](https://github.com/102326/DoL-UI-Soft-Wet/releases/tag/v3.2.0) · [English](#english)

## 更新

- **战斗选项可以查找了。** 在「本轮安排」点「查找」，输入动作名或部位，按箭头在已展开的选项中定位。查找不会替你选动作或提交回合。窄屏下工具栏使用短标签，保留「定位已选」和原生提交入口。
- **两条游戏线共用一份主包。** 支持原生侧栏和正文结构匹配的 DoL 0.5.13.x 与 0.5.14.x。枯木逢春 3.1.7 和 4.0.0 共用兼容包 0.1.6。
- **能看出兼容包是否正在生效。** 「界面设置 → 版本与兼容」分开显示加载、当前页面命中和增强状态。还没进入对应界面时显示「尚未观察」。旧包没有回报时显示「未知」。复制摘要不含剧情和存档。

## 安装和升级

1. 先导出存档并保留旧包。首次安装只导入 `SoftWetNext-3.2.0.mod.zip`，已内置 Stone Free 0.1.14 和天气。需要支持当前游戏的 ModLoader，ModHub 可选。
2. 从 3.1 升级，替换同名主包。已安装独立 StoneFreeNext 的玩家请停用旧版，或将它更新到 0.1.14 并放在主包之前。只在其他工具需要时安装独立框架。
3. 只更新你正在用的适配包，保留对应的目标 Mod。每个包只启用一份，重载后在「版本与兼容」核对。回退时恢复原游戏版本对应的主包、适配包和备份。

从 1.0 升级时，原来内置的五项第三方界面增强已拆为独立包。保留原 Mod，按需安装对应的增强包。未安装增强包时沿用目标 Mod 自己的界面。没有公共前置包。

| 已启用的目标 | 可选兼容包 |
| --- | --- |
| ModHub | [SoftWetCompat-ModHub-0.1.5.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v3.2.0/SoftWetCompat-ModHub-0.1.5.mod.zip) |
| MapleBirch | [SoftWetCompat-MapleBirch-0.1.3.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v3.2.0/SoftWetCompat-MapleBirch-0.1.3.mod.zip) |
| DOL-NPC-Avatars-Mod | [SoftWetCompat-NPCAvatars-0.1.1.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v3.2.0/SoftWetCompat-NPCAvatars-0.1.1.mod.zip) |
| Cheat Extended | [SoftWetCompat-CheatExtended-0.1.2.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v3.2.0/SoftWetCompat-CheatExtended-0.1.2.mod.zip) |
| Deadwood-Reblooms | [SoftWetCompat-DeadwoodReblooms-0.1.6.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v3.2.0/SoftWetCompat-DeadwoodReblooms-0.1.6.mod.zip) |

## 必要注意事项

实测中文 Thalia 0.5.13.8 和英文 0.5.14.8，均使用 ModLoader 2.102.0。新版在 Windows 和 Android 平板隔离 WebView 中验证，未验证独立新版 APK 的系统返回、手机真机或跨版本存档互通。新版衣柜保留原生分组列表，部分旧版卡片增强不会启用。

部分汉化组合在读档后打开社交页可能报错，请保留适配当前游戏版本的汉化修复。发行包不含游戏、目标 Mod 或汉化补丁。

[3.2.0 发布说明](docs/RELEASE-3.2.md) · [上一版 3.1.0](https://github.com/102326/DoL-UI-Soft-Wet/releases/tag/v3.1.0)

## English

[Download Soft & Wet Next 3.2.0](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v3.2.0/SoftWetNext-3.2.0.mod.zip). Search visible combat options without changing your selection. Open 版本与兼容 in settings to check whether an adapter is active on the current page.

Back up your saves and keep the old ZIPs. Replace the main package and update the adapters you use. Stone Free 0.1.14 is included. Disable an older standalone Host or update it and load it first. Tested with Loader 2.102.0 on 0.5.13.8 and 0.5.14.8. The newer Android test used an isolated WebView. Native Back in a standalone 0.5.14.x APK and cross-version saves remain unverified.

## 扩展开发

如只开发工具或另一套界面，可使用[独立 Stone Free 0.1.14](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v3.2.0/StoneFreeNext-0.1.14.mod.zip)。已安装主包时通常无需重复安装。参见[作者指南](docs/AUTHORS.md)、[扩展组合](docs/TEST_PAIR.md)、[一页兼容契约](docs/COMPAT-CONTRACT.md)和[验证范围](docs/RELEASE-3.2.md)。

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

- **类型检查**　运行 `npm run check`。TypeScript 7.1.2 直接检查 TypeScript 源码，Lit 模板中的表达式随代码检查。
- **偏好与窗口**　`npm test` 执行类型和浏览器等检查。`npm run build` 可单独生成 `dist/index.html?settings`、`?controls` 对照入口及 `dist/studio.html` 海岸材质页。
- **阅读和页面**　`npm run test:desk` 生成并检查工作台。传入环境变量 `DOL_NEXT_TEST_TTF` 指向可用的本地测试字体可加验保存和重载。未提供时只验取消信号和无效文件。需要连续点按或换轮时追加 `-- --input-stress --round-stress`。
- **安装包与扩展**　另需 Python 3。`npm run build:mods` 生成 UI 和独立引擎，`npm run build:examples` 加上两个扩展包和 `dist/authors.html` 离线示例。摘要在 `dist/mods/` 和 `dist/examples/` 各自的 `SHA256SUMS.txt`。构建示例后可运行 `python -OO package_pair_test.py`（macOS 用 `python3`），核对优化模式下的包内容、许可、内置框架、异常输入和摘要。
- **天气氛围**　`npm run build:examples` 只把雨、雪、雾三张 WebP 打入主包。再运行 `npm run build:desk` 和 `npm run test:weather` 验证资源、界面与释放。只在维护纹理时用 `node weather/bake.mts` 重新生成四张图片，复查画面和摘要。凝露图只留作维护素材。
- **连接与生命周期**　构建示例后运行 `npm run test:versions` 和 `npm run test:examples`。[真实 Loader 复验](docs/LOADER.md#如何复验)另用家庭隔离环境。

[研发总纲与兼容范围](docs/CHARTER.md) · [从源码改设置或加工具](docs/ARCHITECTURE.md#从哪里改)
