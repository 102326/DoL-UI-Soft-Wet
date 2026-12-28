---
name: soft-wet-next-diagnostics
description: "排查 DoL 二代 Soft & Wet Next 的布局挂载、切回原版、重绘失焦、遮挡和延迟弹窗，或用同起点证据判断 UI 回归。适用于 Next 工作台与隔离实载，不用于一代实现或通用游戏操作。"
---

# Soft & Wet Next 界面排查

先把玩家的操作和预期说清。区分业务结果、布局是否生效、焦点和可达性。缺哪项证据就补哪项。问题只是查样式或读已有记录时，直接查看对应材料。

## 选择入口

- 在 `soft-wet-next` 项目根核对 `AGENTS.md`、`docs/HANDOFF.md`、分支与工作树。以二代源码和原生行为为准。已发布包、当前构建和实载脚本分别核对。设备与测试权限以本次任务为准。
- **玩家现场**　「界面设置 → 版本与兼容」显示打开时的本机摘要。先保留故障画面，打开设置本身会改变焦点。适配包列出只说明加载。无需让玩家发送存档、全页正文或完整 Mod 清单。
- **离线复现**　按项目要求选 Node 版本。运行 `npm run build:desk`，打开 `dist/desk.html`，可加 `?wardrobe`、`?shop`、`?round`、`?rail`。用 `npm run test:desk` 验证相关路径。工作台用中性示例，实载结论另取证。
- **隔离实载**　按 Gold Experience 的 `dol-dev-tools-paisley-park` 技能或对应 CLI 文档核实版本、目标和文档身份。运行所选工具技能下的 `node scripts/resolve.cjs`（相对于该技能目录），配套使用返回的 CLI 和 docs。查 `play --help`。8.1.2 没有 `play fixture` 和 `play compare`，需要同起点功能时确认所选工具支持并读其 `REPLAY.md`。恢复起点会替换进度。公司 Mac 只做静态核对和中性样例。

## 需要判断谁接管了页面时

优先复用已有记录。需要机器可读的单次快照时，审阅本技能的 [next-layout.cjs](scripts/next-layout.cjs)，通过 Gold Experience Contract 1 显式传入。脚本随技能提供，玩家无需安装。不要把内置 `--integration soft-and-wet` 当作 Next 的同名接口。

在 PowerShell 中，`$cli` 取上面解析出的路径，`$skill` 为本技能目录，`$target` 为已核对的隔离目标（如 `chrome:HOST_JSON`），`$out` 为新的本机目录。先查同版 `evidence --help`。通用采集也会留下本机材料，按私有证据保管。

```powershell
node $cli evidence --target $target --out $out --scope '#passages' --integration-file (Join-Path $skill 'scripts/next-layout.cjs')
```

先查通用采集，再看 manifest 中的 `soft-wet-next-layout` 和对应 `integration-N.json`。版本号属于探针。未挂载时可跳过，标记存在但缺少主题绑定或根节点冲突时为 unsupported。采集失败不等于 UI 故障。不要用另一次采集补成同一帧。

- `passage` 只取唯一未退出的直接子页。缺失或多页时不猜。侧栏的 `rail` 是布局，`fold` 是原生收栏标记，抽屉布局也可能已收起。`focus` 只描述当前文档焦点区域，无法识别 Shadow DOM 内的具体按钮。
- `wardrobe` 是分栏，`shelf` 区分卡片 projected、整理与扩展 organize 和未见卡片标记 unmarked。`shop` 只查服装店。`round` 区分摘要、计划与聚焦状态。`overlay` 查原生游戏窗口，浏览器 JS 弹窗另查。探针会读取窗口布局，勿纳入耗时窗口。
- manual 表示看到回到增强布局的控件。style-absent 只说明没找到模块样式，结合本机摘要确认开关。outside 表示当前未见该场景，unmarked 表示缺增强标记，unknown 表示无法判定。标记不能证明可见、可点击、只执行一次或确切的回退原因。

## 按故障补证

| 现象 | 能区分原因的检查 |
| --- | --- |
| 换装后失焦、跳滚 | 同版游戏、同库存、同部位和尺寸，分别从原版和 Next 点一次可见控件。核实实穿结果与触发次数，另记旧节点是否脱离、新焦点、列表和页面滚动。若版本支持，看动作差分的 `focus.before/after` 与 `previousDetached`。后者只跟踪动作前的焦点节点。若开始时焦点在 body，需要另比原控件的节点身份。卡片应回到可操作项，原生分类重绘应回到对应新链接。库存顺序不能证明穿上。参考 `review/layout/shelf.mts` 与 `native-clothes.mts`。 |
| 商店选衣闪烁、分类切换卡顿 | 分开测选商品、换分类、翻页。记录原节点更换范围、返回入口位置、空白帧和最终商品。核实末页补位与第三方控件。比较性能固定设备、方向、起点、观察窗口，截图和采集放到计时外。 |
| 战斗看似原版、底栏遮字 | 分清新手初战、摘要、聚焦编辑、手动原版和陌生动作。核对原生选项、底栏继续按钮与摘要的矩形、中心命中、提交次数。业务结果未知时先读回。 |
| 侧栏展开后延迟弹窗或超时 | 固定视口、侧栏初态与版本，用同条件原版对照。若支持 `star watch`，等待 watching 再操作，记录观察结束、动作退出、首错、弹窗和下一次观测的先后。日志观察未必覆盖 JS 弹窗，断连期间标未知。视口恢复单独记结果。764×429 是历史复现尺寸，不能由旧版记录断定当前 UI 有错。 |

`web-click` 核对中心命中并发鼠标输入。程序化激活不能证明真实可达，Android 鼠标与手指分开写。遇未知弹窗保留现场，不自动确认或重放。给出两侧共同失败、候选独有差异、观察缺口及最小下一步。对照证实独立于 Next 的问题，向开发包整理版本、最小步骤、原始报错位置和脱敏结果。
