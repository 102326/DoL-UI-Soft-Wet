# Soft & Wet Next 2.0.0

[English](#english) · [使用说明](TEST_UI.md)

**只装主界面，下载 [SoftWetNext-2.0.0.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.0.0/SoftWetNext-2.0.0.mod.zip) 即可。** 实载基线是中文 Thalia 0.5.13.8。其他 0.5.13.x 补丁须通过页面结构检查。0.5.12.x 请继续使用一代 5.0.0。

## 更新

- **逛服装店**　在同一分类里点不同衣服，货架留在原位，返回按钮的编号保持可见。切换分类时取消了让商品列表上下滑动的过渡。宽屏在旁边试穿，窄屏从下方打开详情，点「返回列表」接着看。换分类、成交或遇到陌生扩展时，游戏仍可能重绘列表。
- **换装和存档**　衣柜可跨部位搜索、按属性排序、临时对比两件衣物。存档按自动和手动分组，覆盖前可以并排查看摘要。衣柜、商店、战斗和存档都能切回原版布局。
- **阅读和快捷操作**　可以调列宽、选本机字体、切换选项对齐，或进入沉浸阅读。回看保留最近 24 页文字。侧边工具柄和可选底栏共用一份快捷顺序。在卧室能看到相应链接时，也可以直达衣柜和镜子。
- **常用页面**　侧栏状态条有紧凑模式，长弹窗可以跳到分组或回到顶部。厨房能查看配方，新手初战可从「编辑动作」跳到本轮安排。选好后仍要提交本轮。
- **玻璃窗天气**　「界面设置 → 界面外观」里打开 Acrylic 玻璃，在「天气氛围」选择静态或轻动态。流水、飘雪、雾和室内凝水沿窗边出现。默认关闭，晴天和阅读正文不覆盖文字。

## 安装和升级

1. 先保存游戏，备份存档、配置和旧包。在独立副本的 Mod 管理器里导入主包，重载后从侧栏打开「界面设置」。每个技术名只启用一份。保留 ModHub 和原来的目标 Mod。
2. 从 1.0 升级时，想保留哪项第三方界面增强，就为已启用的目标另装对应的 `SoftWetCompat` 包。没有安装适配的目标继续使用它自己的界面。兼容包各自更新，无需公共前置包。
3. 主包已含天气和 Stone Free。用过独立天气测试包的玩家先停用 `SoftWetWeather`。只有其他工具明确需要独立框架时才另装配套的 `StoneFreeNext-0.1.7.mod.zip`，并把它排在主包和工具前面。
4. 要回退到 1.0，先停用五个独立适配，再换回之前的主包并重载。1.0 已内置这五项增强。无需清空站点数据。

| 已启用的目标 | 可选兼容包 |
| --- | --- |
| ModHub | [SoftWetCompat-ModHub-0.1.4.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.0.0/SoftWetCompat-ModHub-0.1.4.mod.zip) |
| MapleBirch | [SoftWetCompat-MapleBirch-0.1.2.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.0.0/SoftWetCompat-MapleBirch-0.1.2.mod.zip) |
| DOL-NPC-Avatars-Mod | [SoftWetCompat-NPCAvatars-0.1.0.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.0.0/SoftWetCompat-NPCAvatars-0.1.0.mod.zip) |
| Cheat Extended | [SoftWetCompat-CheatExtended-0.1.1.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.0.0/SoftWetCompat-CheatExtended-0.1.1.mod.zip) |
| Deadwood-Reblooms | [SoftWetCompat-DeadwoodReblooms-0.1.1.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.0.0/SoftWetCompat-DeadwoodReblooms-0.1.1.mod.zip) |

[下载校验清单](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.0.0/SHA256SUMS.txt) · [独立 Stone Free 0.1.7](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.0.0/StoneFreeNext-0.1.7.mod.zip) 仅供需要单独框架的工具使用。GitHub 自动生成的 Source code 无需导入游戏。

## 必要注意事项

- 读档、新开局或刷新会清空回看。存档卡片的只读锁只管本次会话中的卡片操作，仍要备份。购买、换装和存取由游戏执行，切回原版不会撤销已经完成的操作。
- 在这版 Thalia 上，有测试档读档后在购物中心上层打开社交会出现 `relation-box` 错误。只保留整合包的 36 个预装项也能复现。反复打开社交可能累积错误日志，反复进衣柜可能累积点击回调。另装 Cheat Extended rebuild.30 时，有七处补丁未命中。
- 反馈时请附游戏和 UI 版本、平台、已启用的模组，以及问题发生前的操作。若涉及存档，注明读档前后的位置即可。

## English

**For the interface alone, install [SoftWetNext-2.0.0.mod.zip](https://github.com/102326/DoL-UI-Soft-Wet/releases/download/v2.0.0/SoftWetNext-2.0.0.mod.zip).** We tested the Chinese Thalia 0.5.13.8 build. Other 0.5.13.x patches must pass the page checks. Use the original 5.0.0 interface on 0.5.12.x.

### What's new

Browse items in the same clothing category without losing your place. The Back shortcut stays visible, and category changes no longer animate the list into position. Search the wardrobe across slots, compare two pieces and review save summaries before overwriting. The kitchen has a recipe view. The first combat tutorial links to the current turn's actions. You still submit the turn yourself.

Immersive reading includes a read-only history of up to 24 pages. The edge handle and optional bottom bar share a shortcut order. To see rain trails, snow, fog or condensation, turn on Acrylic glass and choose a weather mode in 界面设置 → 界面外观. Weather is off by default.

### Installation and upgrades

Back up your saves, settings and previous ZIP. Import the main ZIP and reload. Keep one copy enabled per mod name. For the five enhancements previously bundled in 1.0, install only the matching compatibility ZIPs in the table above. Keep the target mods installed. These optional packages have no shared dependency.

Weather and Stone Free are included. Disable any old SoftWetWeather ZIP. Only tools that explicitly require standalone Stone Free need the matching framework loaded first. To return to 1.0, disable the separate compatibility packages, restore the previous main ZIP and reload.

### Important notes

Loading a save, starting over or refreshing clears reading history. The read-only switch covers the save cards in this session. It cannot protect other save paths or undo a transaction.

On this Thalia build, opening Social on the upper floor of the shopping centre after loading a test save can trigger a `relation-box` error. We reproduced it with only the 36 bundled mods. Repeated visits to Social can add error logs. Reopening the wardrobe can add click handlers. With Cheat Extended rebuild.30 installed, seven of its patches did not apply. Please include the game and UI versions, platform, enabled mods and reproduction steps in reports.
