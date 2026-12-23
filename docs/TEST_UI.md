# Soft & Wet Next 2.0.0-alpha.7

本地开发包，验证基线为中文 Thalia 0.5.13.8（20261211）。通过结构检查的同系 0.5.13.x 补丁可以挂载。0.5.12.x 请继续使用一代 5.0.0。仅用于隔离副本，保留可回退的正式包和备份。

## 安装与首次使用

先备份配置和存档。建议在独立配置里试用。

1. 在游戏的 Mod 管理器中只导入 `SoftWetNext-2.0.0-alpha.7.mod.zip`。已内置 Stone Free 0.1.7，无需另装框架或手动排序。每个技术名只启用一份，先停用旧版 StoneFreeHost、DoLGameUI。Vue 许可见包内 Vue-LICENSE.txt。
2. 重新载入。多套主界面并存时从「选择主界面」选 Soft & Wet，保留进度后重载。从侧栏或贴边工具柄打开「界面设置」→「界面外观」，试试墨线、松影和暮砂。强调色与玻璃可以单独调。窗内先看效果，保存后侧栏、工具柄和支持配色的工具一起换色。正文底色、字号和工具柄位置保持原样。
3. 第三方界面增强由独立兼容包提供。仅导入主包即可使用基础界面，未适配的扩展沿用它们自己的操作。
4. 进入游戏后用工具柄试试「日志」。阅读排版可单独调字号和按钮大小。窄屏时直接在正文预览，关闭设置后回到原来的入口。
5. 在服装店往下翻，点「查看头饰」。从列表开头搜「羽毛」。键盘弹出后，页面会按浏览器报告的可见范围露出搜索框和清空按钮。空间够时，第一件商品也会露出来。点开「羽毛帽」再返回，搜索词会保留。再点「返回到商店」，回到原分类入口。若浏览器没有报告键盘遮挡，可先收起键盘。
   在「快捷工具」→「页面布局」里可选进店默认服装类型。首次进入分类时尝试一次，之后可手动更改。默认沿用游戏。「本页筛选」只对本页能识别的价格和属性生效，保留不能判断的条目。点「原始布局」恢复游戏列表。
6. 衣柜里收起侧栏，立绘会出现在部位列表旁。衣物较多时，在衣物列表内滑动即可继续挑选。点立绘右上角可放大预览，桌面端也可把鼠标停在立绘上查看穿搭。按 Escape 或 Android 系统返回键可关闭预览或「套装详情」。点「原始布局」可在本次衣柜访问中撤回分栏和立绘增强。

在「穿上」模式中，紧凑清单默认优先展示最近脱下的单件衣物。可勾选跨部位搜索，先切到结果所属部位，再确认是否穿上。点「固定 A」和另一件的「对比 B」只比较属性，退出衣柜即清除。遇到同名衣物、其他穿衣动作或额外控件时，用「原生清单」查看游戏原件。

社交、属性、日志等长窗口顶部可横滑选择分组。「回顶」只滚动当前窗口。分组按钮不会展开或切换原来的项目，减少动态时会直接定位。

本地存档页支持按时间、存档名和原生摘要中的地点搜索。异页结果先定位，再选择读取或覆盖。「＋ 新建存档」会再查一遍游戏本地记录，使用当前分页范围中的首个空手动槽。只读锁在本次会话中禁用卡片写入、删除和批量删除入口，不影响自动存档、导入导出和原始布局。「对比覆盖」先对照摘要，再走游戏的保存流程，是否再次确认取决于游戏设置。保存后以重开列表时的游戏记录为准。不确定时先核对，避免再次点击。

识别到本轮原生动作组和提交链接时，顶部横向列表显示各部位当前选择。「聚焦编辑」只收起可识别的其他组，点部位定位原选项。「本次更改 · 待执行」表示选择和本轮开始时不同，仍要点击「提交本轮」。快捷提交只派发一次，没有响应时先查看原生页面。「原始布局」可随时切回。

购买、换装和存取仍由游戏执行，关闭窗口不会撤销已经完成的操作。

## 字体与扩展

**换正文字体**　打开「阅读排版」→「字体与列宽」，填写本机已安装的字体名，或选择本地 TTF 文件（最多 32 MB）。窄屏能看到正文时直接在原文试读，宽屏用样文。点「保存」后，字体留在当前浏览器的本地站点数据中。换设备或清除站点数据后需重新选择。点「使用系统字体」再保存即可移除，不影响字号、配色或排版。

**列宽与对齐**　在「字体与列宽」里调正文宽度，最右端为铺满。独占一行的原生选项可以居中，行内链接仍跟随原文。名称模式只记录名称，找不到字体或缺字时使用系统字体。导入过的字体可用「使用系统字体」清除。

**分页面开关**　「快捷工具」下方可切换侧栏紧凑状态条，也可单独关闭商店、衣柜、战斗和原生弹窗的布局增强。关闭弹窗增强时仍可从原生侧栏打开各窗口。「界面外观」中的自选色使用系统取色器，过暗时界面会标出用于显示的提亮色。

**已有独立框架或工具**　老扩展若声明依赖 StoneFreeNext，请保留独立框架，放在 SoftWetNext 和扩展之前。主界面会沿用先加载的框架。早期测试包也使用过 0.1.7 版号，升级时请同步换成本次配套的 `StoneFreeNext-0.1.7.mod.zip`。使用旅行笔记 0.0.3 时，只需将它放在提供框架的包之后。

## 升级、回退和卸载

先保存游戏，备份配置和上一个单包。用原生管理器移除旧 SoftWetNext 并导入新版，确认列表里只有一份，再重载。无需移除 ModHub 或清空站点数据。核对字号和工具柄位置。此路径适用于二代单包，不会导入一代偏好。

要回退，按相同步骤换回保留的单包。要恢复原版，可以从「选择主界面」切换并重载，或移除 SoftWetNext 后重载。如果仍要使用依赖框架的工具，请保留或先安装独立 StoneFreeNext。切换界面和移除模组都不会撤销游戏中已完成的交易。

## 找回工具柄与恢复默认

- 工具柄消失时，点侧栏的展开按钮，进入「界面设置」→「快捷工具」。打开「显示贴边工具柄」再保存，可保留原来的位置。只想把它挪回右侧时，点「恢复位置」再保存。
- 「恢复本页默认」只重置当前分区。阅读排版重置字号、行距、段距和按钮大小，已选的本地字体会保留。界面外观重置配色和玻璃。快捷工具重置显示、轻扫和停靠位置。点「保存」会一起保存这次打开设置后各页的改动，点「放弃更改」可取消本次预览。
- 反馈问题时，请附标题页显示的游戏版本、平台、UI 版本和复现步骤。若装有 ModHub，在「模组管理」搜 `SoftWetNext` 查看版本。可用 `SHA256SUMS.txt` 核对同版本号的不同构建。请勿附上日常存档和私人字体。

## 安卓约三分钟手测

仅用独立测试副本和可丢弃进度。开始前确认游戏版本和模组版本。每步约一分钟。

1. 打开「界面设置」，调一个字号先不保存。切到后台，再回到游戏。观察预览与按钮是否正常，点「放弃更改」后检查字号和正文滚动。
2. 打开「日志」，锁屏再解锁。横放、竖放各一次，检查标题、关闭按钮和长列表末尾。关闭后检查正文能否滚动。
3. 在服装店「查看头饰」里点搜索框，输入「羽毛」。键盘弹出后，逐次按系统返回，观察键盘、列表和原分类如何变化。每次只应退出一层，回到商店就停。检查有无意外退出、重复跳转、残留遮罩或无法滚动。

若系统重新载入游戏，请记录发生的步骤和恢复到的页面。无需覆盖已有存档。

## Quick start

Local development build for isolated testing on Thalia Chinese 0.5.13.8. Third-party UI enhancements are optional, separate packages.

Back up your saves and disable the old StoneFreeHost and DoLGameUI first. Import only `SoftWetNext-2.0.0-alpha.7.mod.zip` in the original Mod manager, then reload. Stone Free 0.1.7 is included. Open 界面设置 from the sidebar or edge handle. If more than one interface is installed, select Soft & Wet in 选择主界面 and reload.

Keep your previous ZIP. To upgrade or roll back, replace SoftWetNext, keep one copy enabled and reload. Keep ModHub installed. If a tool requires standalone StoneFreeNext, load it first and replace any earlier test build, including those labelled 0.1.7, with the matching ZIP. Removing an interface does not undo purchases or save writes. Cheat Extended rebuild.30 has seven known patch misses on this build, even without this interface.

To restore a hidden handle, open the sidebar and go to 界面设置 → 快捷工具. Turn on 显示贴边工具柄 and press 保存. 恢复本页默认 resets only the current section. When reporting a problem, include the game version on the title screen, the UI version shown by searching for SoftWetNext in ModHub, your platform and steps to reproduce.
