# Soft & Wet Next 3.2.0 · 安装与使用

请先导出存档并保留原包。枯木逢春 3.1.7 或 4.0.0 请配合兼容包 0.1.6。

[各版本下载与可选兼容包](https://github.com/102326/DoL-UI-Soft-Wet/releases) · [上一版 3.1.0](https://github.com/102326/DoL-UI-Soft-Wet/releases/tag/v3.1.0) · [English](#quick-start)

面向 0.5.13.x 与 0.5.14.x，仅在原生侧栏和正文结构匹配时启用。需要兼容当前游戏的 ModLoader。旧独立 Stone Free 会优先于内置版本，请先停用或更新到 0.1.14。

实测中文 Thalia 0.5.13.8 和英文 0.5.14.8，使用 ModLoader 2.102.0。新版 Android 仅验证隔离 WebView，独立新版 APK 的系统返回和跨版本存档互通未验证。

## 3.2 战斗查找

出现「本轮安排」时，点「查找」输入动作名或部位。↑ 和 ↓ 在已展开的匹配项间定位，键盘可用 Shift+Enter 和 Enter。查找不会改变选择或提交回合。下拉选项会定位到原来的下拉框，请自行选择。聚焦编辑时只查当前展开的组。

清空输入可回到起点，点 × 或按 Esc 关闭并返回。换轮或重建动作组后旧结果失效。窄屏工具栏使用「聚焦」「原版」「查找」「提交」短标签，底部原生操作和「定位已选」仍然保留。

## 3.1 新功能

- 服装详情会列出可确认的身上和目标衣柜同款，配色相同时另作提示。试穿不算拥有，未显示提示也可能是无法确认。

- 在较长的正文中，点「前往选项」查看下方原生选项，点「回到原段」接着读。换页后不再保留本次位置。
- 日志和社交窗口中点「查找」，输入本页可见文字。回车向后找，Shift + 回车向前找，× 或 Esc 清除并返回。折叠内容请先展开。
- 「快捷工具」里的「页面增强」「手势与停靠」可以展开，也可用设置搜索直达。只启用 Next 时，在「界面设置 → 版本与兼容」点「在侧栏显示『选择主界面』」，退出设置即可从侧栏切回原版。先保留进度再重载。

## 安装与首次使用

先备份配置和存档。建议在独立配置里试用。

1. 在游戏的 Mod 管理器中只导入 `SoftWetNext-3.2.0.mod.zip`。已内置 Stone Free 0.1.14 和天气资源，无需另装框架或天气包。旧测试版用户先停用单独的 SoftWetWeather。每个技术名只启用一份，先停用旧版 StoneFreeHost、DoLGameUI。Lit 许可见界面脚本开头。
2. 重新载入。多套主界面并存时从「选择主界面」选 Soft & Wet，保留进度后重载。从侧栏或贴边工具柄打开「界面设置」→「界面外观」，试试墨线、松影和暮砂。强调色与玻璃可以单独调。窗内先看效果，保存后侧栏、工具柄和支持配色的工具一起换色。正文底色、字号和工具柄位置保持原样。
3. 第三方界面增强由独立兼容包提供。仅导入主包即可使用基础界面，未适配的扩展沿用它们自己的操作。
4. 进入游戏后用工具柄试试「日志」。阅读排版可单独调字号和按钮大小。窄屏时直接在正文预览。试调后放弃更改，会按已保存的字体和列宽回到原来的阅读位置。
   「快捷工具」里的「正文指令区」将相邻的独行选项排成一组。原来的热键和操作方式照常使用。关闭后恢复分散的链接。段落里的行内链接和无法确认归属的控件保持原样。
   庄园的二十一点有四个独立点击区。博物馆藏品和挑战、课堂反馈、图书馆、咖啡馆、钓鱼和卧室药柜也跟随这个开关。选装枯木兼容包 0.1.6 后，手机店、游戏厅、学校公告板与学生会、警局、医院和药房的部分扩展入口也会跟随。
5. 在服装店点「查看头饰」，搜索「羽毛」。宽屏可在货架旁选颜色、试穿，窄屏点商品后从下方打开详情。点「羽毛帽」再返回，搜索词和浏览位置会保留。点「返回到商店」回到原分类入口。若键盘挡住内容，可先收起键盘。
   在「快捷工具」→「页面增强」里可选进店默认服装类型。首次进入分类时尝试一次，之后可手动更改。默认沿用游戏。「本页筛选」只对本页能识别的价格和属性生效，保留不能判断的条目。点「原始布局」恢复游戏列表。
6. 打开衣柜，在顶部选「上装」「鞋子」等部位。屏幕较窄时可以横滑，也可以点右侧箭头翻组。翻组时清单保持原样，点选部位才会切换。键盘用左右方向键、Home 和 End 移动焦点，用回车或空格选中。
   宽屏收起侧栏后，立绘会出现在清单旁。衣物较多时，在衣物列表内滑动即可继续挑选。点立绘右上角可放大预览，桌面端也可把鼠标停在立绘上查看穿搭。按 Escape 或 Android 系统返回键可关闭预览或「套装详情」。点「切换原版」可在本次衣柜访问中撤回分栏和立绘增强。

服装店在同一分类里连续选款时，货架保留在原位。末页不足一页时，页码紧跟在商品下方。鼠标移到商品上可先看图标、价格、耐久、暴露和保暖。选择商品不会自动试穿或扣款。从「查看全部」进入具体分类、改筛选条件、使用交易功能或遇到其他模组改过的操作时，游戏仍可能重绘整张清单。

在厨房打开食材或菜肴，宽屏可在右侧查看配方和所需材料。窄屏下详情会盖在清单上方，先点关闭再继续搜索。新开局还没学会配方时，可先展开游戏提供的食材。

在理发店先看预览和报价，再决定是否付款。染发剂和隐形眼镜用色点标出颜色，点名称即可选择。自定义镜片的取色板保留原尺寸，窄屏可在下方的「↔」区域左右滑动，移到要选的位置后再点颜色。学校制服柜台、钓具店和理发店等随「商店」开关恢复原布局。校泳池等更衣室随「衣柜」开关恢复，只优化部位与衣物的排布，仍使用当前地点的库存。

家具和墙饰目录可以直接点分类。超市、农产品出售和摊位管理保留原来的搜索、数量和勾选操作。超市的空白分组只有在组内商品能确认同一类别时才补上名称。点「食谱」查看该食材可用的食谱，不会加购。小屏可在超市顶部点「购物篮」查看已选商品。想恢复游戏排版，可在「快捷工具」的「页面增强」中关闭「商店」。

服装店点「比一比」可以预览本页商品。窄屏在顶部左右滑动选款，先看与同部位穿戴的差别，也能点「固定作参照」再选另一件。耐久上限与身上剩余耐久分开看，缺失值不计算差值。直接关闭回到入口，点「定位商品」会移到原卡片。试穿、购买仍须使用游戏原来的操作。关闭后清除本次对比。

衣柜部位、服装店分类和界面设置页签都用短线标出当前选择。打开「减少动态」后，指示条直接切换。

看到「套装部件」时，点「前往上装」或「前往主件」定位整套衣物，再决定是否穿上。无法唯一匹配时可点「查看原生」。要拆开套装，在主件所在部位打开「整理与扩展」，选择「剪开套装」再点主件。剪开消耗 10 分钟。在家有缝纫包时，修补按每件 5 分钟计算。修补耐久不会重新拼合已剪开的套装。

本次浏览期间，衣柜按部位保留搜索、筛选、排序和滚动位置，服装店按分类记住本页筛选。游戏切回第一页时，如果还能认出原商品和对应页码，可点「回到第 2 页」这样的提示回去。切换分类不会自动翻页、试穿或购买。

衣柜在「穿上」模式中优先显示最近脱下的单件。点「全部部位」可跨部位搜索，先切到结果所属部位，再确认是否穿上。「筛选与排序」可按颜色、类别和属性找衣物。点一件右侧的对比图标固定 A，再点另一件对比 B，退出衣柜即清除。

「整理与扩展」在衣物清单原位显示丢弃、剪开套装、重复动作和其他扩展。选中丢弃或剪开后，先选回「穿上」再点「返回换装」。原先的搜索词和对比会保留。「切换原版」则恢复整页原始布局。继续向下滚动可以找到保暖度、随机穿搭和套装管理。

社交、属性、日志等长窗口顶部可横滑选择分组。「回顶」只滚动当前窗口。分组按钮不会展开或切换原来的项目，减少动态时会直接定位。

本地存档页支持按时间、存档名和原生摘要中的地点搜索。异页结果先定位，再选择读取或覆盖。「＋ 新建存档」会再查一遍游戏本地记录，使用当前分页范围中的首个空手动槽。只读锁在本次会话中禁用卡片写入、删除和批量删除入口，不影响自动存档、导入导出和原始布局。「对比覆盖」先对照摘要，再走游戏的保存流程，是否再次确认取决于游戏设置。保存后以重开列表时的游戏记录为准。不确定时先核对，避免再次点击。

新手初战也能用「本轮安排」。点首屏的「编辑动作」可直接定位到操作区，教学文字仍在上方。横向列表显示各部位当前选择，支持游戏的四种操作方式。「聚焦编辑」只收起能识别的其他组，点部位可定位原选项。「本次更改 · 待执行」表示选择和本轮开始时不同，仍要点击「提交本轮」。快捷提交只派发一次，没有响应时先查看原生页面。「原始布局」可随时切回。

战斗底部的「继续」和「战斗菜单」并排显示。滑到页尾可查看已选摘要，点「定位已选」返回对应选项。购买、换装和存取仍由游戏执行，关闭窗口不会撤销已经完成的操作。

侧栏里的文字可以直接点。进入卧室的「镜子」后，打开「改变发型」，用「显示人体模型」或「隐藏人体模型」切换预览图和文字列表。游戏设置保留原有分类，窄屏下各组控件会自动换行。

## 字体与扩展

**换正文字体**　打开「阅读排版」→「字体与列宽」，填写本机已安装的字体名，或选择本地 TTF 文件（最多 32 MB）。窄屏能看到正文时直接在原文试读，宽屏用样文。点「保存」后，字体留在当前浏览器的本地站点数据中。换设备或清除站点数据后需重新选择。点「使用系统字体」再保存即可移除，不影响字号、配色或排版。

**设置查找**　点「界面设置」右上角的放大镜，搜索「天气」「字号」等关键词。点结果或用方向键和回车定位到设置项，保留当前草稿。查找中点「返回」可回到原位置。键盘在设置窗内可按 `/` 打开查找，输入文字时除外。

**沉浸阅读**　阅读正文时从「快捷工具」进入。收起侧栏和其他工具，从屏幕下方的阅读工具条查看角色状态、打开回看或退出。查看状态直接展示原生状态条，不切换侧栏开合。默认列宽在大屏收窄至 42 rem，其他自选宽度沿用阅读设置。进入操作页、读档或新开局会结束沉浸。

**返回正文时提示原处**　在「界面设置 → 界面外观 → 阅读反馈」里开启，默认关闭。沉浸阅读时选中一段文字，查看「状态」或「回看」后返回，原文仍在就短暂标出选区。重排后准确找回的原行动焦点也会获得一次提示。再次输入或滚动就消失。无法确定位置时只恢复可用的阅读位置。系统不支持文字高亮时隐藏此开关。

**阅读回看**　从「快捷工具」打开，按从近到远的顺序阅读刚离开的正文。只在内存保留最近 24 页，长页会截断。一次显示 4 页，往前翻不会执行选项或让剧情倒退。成功读档、新开局或刷新后清空。未能识别存档切换时不记录游戏正文。

**列宽与对齐**　在「字体与列宽」里调正文宽度，最右端为铺满。独占一行的原生选项可以居中，行内链接仍跟随原文。名称模式只记录名称，找不到字体或缺字时使用系统字体。导入过的字体可用「使用系统字体」清除。

**角色概览**　状态说明左对齐，数值条在文字下方。空条是细描边，出现进度后底轨变实，叠加段带斜纹。数值、条长和提示由游戏决定。

在「界面设置 → 快捷工具 → 页面增强」打开「侧栏紧凑状态条」，数值条会移到文字右侧。若在游戏里关掉状态说明，紧凑模式改用双列。侧栏收起后，点按或悬停在左侧图标上可查看提示。小窗中可以沿图标列上下滑动。工具柄停靠在左侧时，图标列会在下方为它留出位置。

**分页面开关**　「快捷工具」的「阅读辅助」可关闭正文指令区，「页面增强」可分别关闭商店、衣柜、战斗和原生弹窗的布局增强。关闭弹窗增强时仍可从原生侧栏打开各窗口。「界面外观」中的自选色使用系统取色器，过暗时界面会标出用于显示的提亮色。

**已有独立框架或工具**　老扩展若声明依赖 StoneFreeNext，请保留独立框架，放在 SoftWetNext 和扩展之前。主界面会沿用先加载的框架。使用 0.5.14.x 或需要新版框架时，请换用配套的 `StoneFreeNext-0.1.14.mod.zip`。使用旅行笔记 0.0.3 时，只需将它放在提供框架的包之后。

## 按需安装的包

**只想使用主界面，装主包即可。** 2.0 把第三方界面增强拆开了。先启用要玩的目标 Mod，再按需导入对应的 `SoftWetCompat-名称-版本.mod.zip`，重载后从目标自己的入口检查。每个适配独立更新。没有公共前置包，适配包里也没有目标 Mod。

| 想增强的目标 | 兼容包名称 | 本次基线里的目标来源 |
| --- | --- | --- |
| ModHub 管理器 | `ModHub` | 另装 |
| MapleBirch 框架 | `MapleBirch` | 整合包预装 |
| DOL-NPC-Avatars-Mod 社交头像 | `NPCAvatars` | 另装 |
| Cheat Extended 作弊拓展 | `CheatExtended` | 另装 |
| Deadwood-Reblooms 枯木逢春 | `DeadwoodReblooms` | 整合包预装 |

以游戏中实际启用的目标为准。想恢复某个 Mod 原有的界面，只要停用对应的兼容包并重载。当前中文整合包里，作弊拓展 rebuild.30 有 7 处上游补丁未匹配。相应玩法仍需单独核实。另有测试档在读档后打开社交时出现 `relation-box` 报错。在未安装 Next 的相同环境也能复现。如遇到该问题，请记录读档前后所在地点、游戏版本和模组列表。

**天气氛围**　打开「界面设置」→「界面外观」，在「Acrylic 玻璃」下方选择关闭、静态或轻动态，调节边缘强度并保存。首次使用默认关闭。曾用独立天气包的玩家可沿用本机有效设置。关掉玻璃会暂停天气，保留档位和强度。系统开启减少动态时只显示静态。

在轻动态下，可以另开「雨滴汇流」观察大小雨滴在窗边并流和分开。汇流会增加图形负担，升级后仍默认关闭。绘制失败时回到静态雨滴，关闭再开启汇流可以重试。雪分远近飘落，雾在窗沿流动。效果跟随游戏当前天气，同一季节里也会变化。游戏时钟可读时，顶边随清晨、白天、黄昏、夜间换色，室内更淡。晴天只保留窗顶的一道光。

**表冠动效**　在「界面外观」里单独开启，点侧边工具柄时会有短暂的展开高光。首次使用默认关闭。「一键关闭特效」会关掉玻璃、天气、汇流、表冠动效和阅读提示，确认后点「保存」生效。只关玻璃会保留其他开关。

雨、雪和雾只沿设置、日志、属性、社交、存档等玻璃窗和快捷面板的内侧显示。角色侧栏只显示游戏原有天空，正文和回看不叠加天气。标题、开局、商店、衣柜、战斗和沉浸阅读时隐藏。关掉最后一个窗口、天气晴朗或关闭效果时会移除窗缘样式和动画。

## 升级、回退和卸载

先保存游戏，备份配置和上一版的包。在本次验证的 ModLoader 2.102.0 中，用原生管理器导入同名新版即可原位更新。确认每个名称只有一份，再重载并核对顺序、字号和工具柄位置。无需移除 ModHub 或清空站点数据。此路径适用于二代单包，不会导入一代偏好。

从 3.1.0、3.0.0、2.2.0、2.1.0 或 2.0.0 升级时，替换 SoftWetNext 主包。使用枯木增强时另换 0.1.6，其他兼容包可按需更新以查看生效状态。重载后在「界面设置 → 版本与兼容」核对版本。需要回退时，换回升级前保留的主包并重载。

从 1.0 或早期测试版升级时，要保留第三方界面增强，请按需安装相应的独立兼容包。本轮搭配 ModHub 0.1.5、MapleBirch 0.1.3、NPCAvatars 0.1.1、CheatExtended 0.1.2 和 DeadwoodReblooms 0.1.6。这些版本号指兼容包。保留原先的目标 Mod 和存档。

要回到 1.0，先停用所有 SoftWetCompat 独立兼容包，再换回保留的 1.0 单包并重载。1.0 已经内置五项适配。要恢复原版，可以从「选择主界面」切换并重载，或移除 SoftWetNext 后重载。如果仍要使用依赖框架的工具，请保留或先安装独立 StoneFreeNext。切换界面和移除模组都不会撤销游戏中已完成的交易。

## 快捷面板与底栏

「界面设置」→「快捷工具」可以选侧边工具柄或底栏。点快捷项名称决定是否显示，用上下箭头排序。保存后，两种布局共用这份顺序。底栏只放当前可用的前三项和「更多」。输入文字或底部空间不足时暂用侧边工具柄。回到宽松的布局会自动恢复底栏。

在卧室里，「衣柜」「镜子」只在游戏提供对应的可用原生链接时出现。自定义界面改变了链接或出现多个同名目标时，直接点正文里的入口。

## 找回工具柄与恢复默认

- 底栏隐藏后，从侧栏打开「界面设置」→「快捷工具」，开启「显示底栏」并保存。
- 工具柄消失时，点侧栏的展开按钮，进入「界面设置」→「快捷工具」。打开「显示贴边工具柄」再保存，可保留原来的位置。只想把它挪回右侧时，点「恢复位置」再保存。
- 「恢复本页默认」只重置当前分区。阅读排版重置字号、行距、段距、按钮大小、列宽和选项对齐，保留已选字体。界面外观重置配色和玻璃。快捷工具重置入口布局、显示、排序、轻扫、停靠位置、紧凑状态条、页面开关和进店默认类型。点「保存」会一起保存这次打开设置后各页的改动，点「放弃更改」可取消本次预览。
- 在「界面设置」底部点「版本与兼容」，查看当前游戏、加载器、UI、Stone Free 版本和已加载的适配包。在小屏修改草稿时可点左下角的信息图标。页面布局按已保存的设置显示，适配包分开显示加载和当前增强状态。尚未观察时请打开目标界面再看。旧包无回报时显示未知。点「复制摘要」后自行决定是否发送，不含剧情、存档、路径、字体名或完整模组清单。拒绝剪贴板权限时可手动选取。
- 反馈问题时，请附复现步骤。若装有 ModHub，在「模组管理」搜 `SoftWetNext` 查看版本。可用 `SHA256SUMS.txt` 核对同版本号的不同构建。请勿附上日常存档和私人字体。

## 安卓约三分钟手测

仅用独立测试副本和可丢弃进度。开始前确认游戏版本和模组版本。每步约一分钟。

1. 打开「界面设置」，调一个字号先不保存。切到后台，再回到游戏。观察预览与按钮是否正常，点「放弃更改」后检查字号和正文滚动。
2. 打开「日志」，锁屏再解锁。横放、竖放各一次，检查标题、关闭按钮和长列表末尾。关闭后检查正文能否滚动。
3. 在服装店「查看头饰」里点搜索框，输入「羽毛」。键盘弹出后，逐次按系统返回，观察键盘、列表和原分类如何变化。每次只应退出一层，回到商店就停。检查有无意外退出、重复跳转、残留遮罩或无法滚动。

若系统重新载入游戏，请记录发生的步骤和恢复到的页面。无需覆盖已有存档。

## 回看查找

在「阅读回看」里点「查找」。输入关键词即可在本次保留的正文中定位，箭头切换上一处或下一处。键盘可用 Enter 前进，Shift + Enter 后退。清空关键词恢复查找前的阅读位置。超长页面只搜索实际保留的部分。关闭抽屉即丢弃检索结果，搜索词不写入存档。

## Quick start

From 2.x, replace SoftWetNext and update the optional DeadwoodReblooms adapter to 0.1.6 if installed. Update the other adapters for live status if needed. To roll back, restore the previous ZIPs and reload.

In the clothing shop, 比一比 compares items on the current page. 定位商品 only focuses the original item. Open 版本与兼容 in 界面设置 to preview a local report before copying it. Loaded adapters may still fall back to the original page. Use the magnifier in 界面设置 to find a control without changing your draft. In Reading history, choose 查找 to search retained text. Clear the query to return to your previous position.

For 0.5.13.x and 0.5.14.x with a compatible ModLoader. Test in an isolated copy. Disable older standalone frameworks or update them to 0.1.14.

Back up your saves and disable the old StoneFreeHost and DoLGameUI first. Import only `SoftWetNext-3.2.0.mod.zip` in the original Mod manager, then reload. Stone Free 0.1.14 is included. Open 界面设置 from the sidebar or edge handle. To bring back the interface picker, open 界面设置 → 版本与兼容 → 在侧栏显示「选择主界面」. If more than one interface is installed, select Soft & Wet in 选择主界面 and reload.

In the Clothing Shop, choose a category and select a card. On wide screens the item opens beside the list. On a phone, use 返回列表 to close the detail sheet. The game can still rebuild the list on a category change, a purchase or an unfamiliar modded action. 原始布局 restores the native view.

In the kitchen, open a recipe to see its ingredients. On a small screen, close the recipe to search again. In the opening combat tutorial, tap 本轮安排 to reach the actions. Only 提交本轮 or the game's own Continue button advances the turn.

Wardrobe categories now run across the top. Swipe horizontally or use the arrow to browse the strip on narrow screens. Select a category to change the list. With a keyboard, use Left, Right, Home or End to move focus and Enter or Space to select.

Open 整理与扩展 for the game's own actions and extensions. Select 穿上 (Wear) again before using 返回换装 to return to your filtered list. 切换原版 restores the entire original wardrobe.

For optional support, enable the target mod first. Install only the matching SoftWetCompat ZIP for ModHub, MapleBirch, NPCAvatars, CheatExtended or DeadwoodReblooms. It does not include the target mod. Weather is built in. Disable any previous SoftWetWeather ZIP before upgrading. In 界面设置 → 界面外观, enable Acrylic 玻璃 and choose a mode under 天气氛围. The effect follows the current weather. Rain, drifting snow and mist appear only on glass dialogs and the shortcuts panel. The sidebar keeps the game’s original sky.

Keep your previous ZIP. Before rolling back to 1.0, disable all SoftWetCompat packages. Replace SoftWetNext, keep one copy enabled and reload. Keep ModHub installed. If a tool requires standalone StoneFreeNext, load it first and use the matching 0.1.14 ZIP to test frame pacing and surface cleanup. The released 0.1.7 remains compatible. Removing an interface does not undo purchases or save writes. Cheat Extended rebuild.30 has seven known patch misses on this build, even without this interface. We also reproduced a `relation-box` error in Social after loading a test save with and without Next. Please include the location, game version and enabled mods when reporting it.

Reorder or hide shortcuts in 界面设置 → 快捷工具. The optional bottom bar (底栏) shows the first three available actions and 更多 (More). Both layouts share one order. To restore a hidden bar, turn 显示底栏 back on from the sidebar and save.

To restore a hidden handle, open the sidebar and go to 界面设置 → 快捷工具. Turn on 显示贴边工具柄 and press 保存. 恢复本页默认 resets only the current section. When reporting a problem, include the game version on the title screen, the UI version shown by searching for SoftWetNext in ModHub, your platform and steps to reproduce.
