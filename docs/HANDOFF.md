# Soft & Wet Next · 2026-12-15 Windows → Mac

继续使用私有仓库 `102326/DoL-UI-Soft-Wet` 的 `dev/next`。分支从 `main` 的总纲基线 `7ee3418` 起步。5.0 保留作历史对照。原 `dev/gen2` 工作台退出研发，相关经验见[验收案例](DECISIONS.md#旧工作台留下的验收案例)。先看[研发总纲](CHARTER.md)、[本轮架构与设计决议](ARCHITECTURE.md)和[真实 Loader 记录](LOADER.md)。本批为隔离开发版，无正式发布。

想接着讨论设计，先看[讨论结论与取舍](DECISIONS.md)。需要核对早期方案、反例及其出处时，可离线阅读[第 44 号议题和七条评审](DISCUSSION-44.md)。其中的早期待办按当时状态保存。

## 在公司 Mac 上接续

只做静态检查与离线中性试读。不要启动游戏、调用 `test:loader` 或导入游戏文件。已有本仓时，确认 `origin` 指向 `102326/DoL-UI-Soft-Wet`，用 `git status -sb` 检查本地改动并保留未提交工作。工作树干净后执行以下命令。

```sh
git fetch origin
git switch dev/next
git pull --ff-only origin dev/next
```

尚未检出本仓时，执行 `gh repo clone 102326/DoL-UI-Soft-Wet -- --branch dev/next`。

使用 Node 26.12.1 或更高的 26.x。以下命令在仓库根目录执行。

```sh
npm ci
npm run check
npm run build
open dist/index.html
open dist/studio.html
```

先从「界面设置」查看字号、玻璃与工具柄，再试窄屏侧栏和工具柄开关。海岸试读的暮色、雨夜、血月可切换。正常场景不加载流光，独立对照页仅供研究。

- 完整离线交互回归用 `npm test`，Mac 须有 Playwright 对应的 Chromium，缺少时运行 `npx playwright install chromium`。图形用例需要 WebGL2。
- 中性版本与挂载检查用 `npm run build:mods` 后接 `npm run test:versions`，另需 Python 3 和 Google Chrome。只从生成的 boot.json 确认包成员，不按输出目录中的所有文件推断。
- 本批已在 Windows 通过上述两组回归。Mac 尚未复验。依赖、生成页、包、日志和设备备份均不入库。

## 本批双包与实际覆盖

`StoneFreeHost` → `DoLGameUI`，均为 `0.0.1-next.1`。本批两次构建的 ZIP 摘要相同，详见[原始输入和双包 SHA-256](LOADER.md)。技术名与旧版相同，勿在日常配置混装。对照实载时还要核对以下脚本。

| 成员 | SHA-256 |
| --- | --- |
| stone-free-next.js | `c7cca463b92bfe7c5f61ab4b968fb6db40d31bae21ce07d5906d04edce6612cd` |
| soft-wet-next.js | `0983e77854ffd5698ad9eecd8487a9f24c97b0c696c0992ad0209b5c2181068b` |

- Windows 的两份 HTML 同属 DoL 0.5.12.13 / ModLoader 2.101.1。已走原生导入、设置、重载、切页、日志与缺包回退。单文件环境缺少外置图片。0.5.13.x、0.5.14.x 还缺实际输入。
- Android 隔离 Lyra `0.5.12.13-1.0.1a-1004.1-goose-ucb`，相同游戏及 Loader 版本，横屏 1363 × 876 CSS px。核对测试库内两包与实际脚本，均与上表和 Windows 一致。40 项加载顺序中 Host 和 UI 各一份，索引 33、34，从零计。已看见设置打开并关闭，核对侧栏入口和贴边柄命中。未将桌面日志回归、边缘手势或长时间负载算作平板通过。
- 独立测试版暂时停用了与研发版本依赖不符的五个旧适配包（ModHub、MapleBirch、原版优化、Cheat Extended、ReOverfits），包文件保留。Lyra 嘴部包仍在，未单独复验。回退材料仅留家庭 Windows，保留本地 `dist/tablet-rollback-*`。日常应用未动。
- 平板试用反馈为操作比此前明显流畅。保留这版供后续逐页对照。当前功能覆盖和启用包组合都不同，尚无同条件帧时或输入延迟对比。

## 下一步

先在中性阅读页和侧栏复核真实接入暴露的约束，尤其是角色区与设置入口避让、窄屏正文宽度、原节点和焦点归还。沿用设置页的层次与柔和边界，主阅读区保持中性深色，B 贴边柄不挤正文。再按[实施顺序](ARCHITECTURE.md#实施顺序)推进商店的列表、详情和返回。真实版本支持、混装、升级及回退留到家庭隔离环境，按改动逐项验收。
