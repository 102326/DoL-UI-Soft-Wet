# Soft & Wet Next 2.2.0

**首次安装只需 `SoftWetNext-2.2.0.mod.zip`。从 2.1.0 或 2.0.0 升级，换主包即可。** 天气与 Stone Free 已内置，五个可选兼容包沿用旧版。

[下载主包 SoftWetNext-2.2.0.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SoftWetNext-2.2.0.mod.zip) · [安装指南](https://github.com/102326/DoL-UI-Soft-Wet/blob/v2.2.0/docs/TEST_UI.md) · [English](https://github.com/102326/DoL-UI-Soft-Wet/blob/v2.2.0/docs/RELEASE-2.2.md#english)

## 更新

- **衣柜部位移到顶部。** 展开侧栏时，清单有更多横向空间。收起侧栏，仍可在清单旁查看立绘。窄屏可以横滑，也可以点右侧箭头翻组。翻组只移动部位条，选中部位才会换清单。
- **切部位时少刷一次清单。** 在 Windows 上测试开局和 84 件衣柜，从头饰切到上装时，等到「穿上」按钮可用的时间都缩短了。切回来时保留该部位的搜索、排序和浏览位置。键盘焦点跟随选中的新按钮，左右方向键、Home 和 End 移动焦点，回车或空格选中。
- **从套装部件找到整套衣服。** 例如在「内衣（下装）」看到学校泳装下部，点「前往上装」就能找到对应的学校泳装。跳转不会自动穿戴。剪开套装后，上下装可以分别操作。
- **更容易看出选了哪一项。** 衣柜部位、服装店分类和设置页签都用强调色与短线标出当前选择。打开「减少动态」后，短线直接切换位置。
- **修复两处问题。** 服装店打开「比一比」后缩窄窗口，角色侧栏会让出空间，避免对比意外关闭。工具柄在页面局部刷新后也会放开已经移除的控件。

## 安装和升级

1. 保存进度，备份存档和配置，保留旧 ZIP。建议先在独立副本试用。停用旧版 DoLGameUI、StoneFreeHost 和早期单独的 SoftWetWeather。
2. 在游戏的 Mod 管理器中导入主包，同名主包只启用一份。重载后到「界面设置 → 版本与兼容」核对 2.2.0。
3. 已装的 ModHub 等目标 Mod 和兼容包可以保留。首次安装或从 1.0 升级，只选自己需要的界面增强。每个兼容包都需要对应的目标 Mod，无需公共前置包。
4. 想临时用回原衣柜，点「切换原版」。要回退整个界面，换回 [2.1.0 主包](https://github.com/102326/DoL-UI-Soft-Wet/releases/tag/v2.1.0)再重载。无需清除站点数据。

| 已启用的目标 | 可选兼容包 |
| --- | --- |
| ModHub | [SoftWetCompat-ModHub-0.1.4.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SoftWetCompat-ModHub-0.1.4.mod.zip) |
| MapleBirch | [SoftWetCompat-MapleBirch-0.1.2.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SoftWetCompat-MapleBirch-0.1.2.mod.zip) |
| DOL-NPC-Avatars-Mod | [SoftWetCompat-NPCAvatars-0.1.0.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SoftWetCompat-NPCAvatars-0.1.0.mod.zip) |
| Cheat Extended | [SoftWetCompat-CheatExtended-0.1.1.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SoftWetCompat-CheatExtended-0.1.1.mod.zip) |
| Deadwood-Reblooms | [SoftWetCompat-DeadwoodReblooms-0.1.1.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SoftWetCompat-DeadwoodReblooms-0.1.1.mod.zip) |

[SHA256SUMS.txt](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SHA256SUMS.txt) 可用来校验下载文件。[StoneFreeNext-0.1.7.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/StoneFreeNext-0.1.7.mod.zip) 供需要单独框架的作者使用。GitHub 自动生成的 Source code 无需导入。

## 必要注意事项

- 实测基线为 Windows 和 Android 上的中文 Thalia 0.5.13.8。同结构的 0.5.13.x 补丁按页面结构判断，未逐版验证。0.5.12.x 请继续使用[一代 5.0.0](https://github.com/102326/DoL-Game-UI/releases)。
- 在这版 Thalia 的部分测试进度里，读档后在购物中心上层打开社交会出现 `relation-box` 错误。部分 Mod 组合下反复打开还会累积错误日志。连续切换衣柜部位时，部分旧按钮会留在内存中，退出衣柜后释放。反复进出衣柜还会增加鼠标回调。未安装 Next 时也能复现这些现象。Cheat Extended rebuild.30 有七处补丁未命中。
- 反馈问题时，请附上平台、操作步骤和你愿意分享的版本摘要。可从「界面设置 → 版本与兼容」复制摘要，无需附日常存档。

## English

### What's new

Wardrobe categories now sit above the list. Swipe the row or use its arrow to browse on small screens. The list changes only when you select a category. The list skips a redundant refresh. In our Windows tests, the Wear button became usable sooner when switching from headwear to tops with both starting and expanded inventories. Keyboard focus follows the new selection. Use the arrow keys, Home or End to move, then Enter or Space to select.

For linked outfits such as the school swimsuit, the bottom card can take you to the matching top without changing what you wear. After you separate the outfit in the game, you can wear the pieces independently.

A short accent line marks the active tab in the wardrobe, clothing shop and settings. Narrowing the window during a shop comparison now keeps the comparison open when the items are still valid. The side handle also releases controls removed during a partial redraw.

### Installation and upgrades

Back up your saves and settings and keep the previous ZIP. Import only [SoftWetNext-2.2.0.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.2.0/SoftWetNext-2.2.0.mod.zip) in the game's mod manager. Keep one copy enabled, reload and check the version in Interface Settings. Weather and Stone Free are included. Disable legacy DoLGameUI, StoneFreeHost and the old standalone SoftWetWeather package.

From 2.0.0 or 2.1.0, replace only the main ZIP. Keep your existing mods and optional compatibility packages. On a fresh install or when upgrading from 1.0, pick only the packages for mods you actually use from the table above. To roll back, restore the [2.1.0 main ZIP](https://github.com/102326/DoL-UI-Soft-Wet/releases/tag/v2.1.0) and reload. Keep your site data.

### Important notes

Tested on Chinese Thalia 0.5.13.8 on Windows and Android. Other 0.5.13.x patches must match the expected page structure. For 0.5.12.x use [the original UI 5.0.0](https://github.com/102326/DoL-Game-UI/releases).

On this build, opening Social upstairs in the shopping centre after loading a save can trigger a `relation-box` error. With some mod combinations, repeated visits also accumulate error logs. Switching wardrobe categories can keep old controls in memory until you leave. Repeated wardrobe visits also add mouse handlers. These issues occur without Next as well. Seven patches in Cheat Extended rebuild.30 did not apply. When reporting a problem, share your platform, steps and a version summary if comfortable. Keep your saves private.
