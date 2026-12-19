# Thalia 中文版实载与复验

## 核对当前包

[Thalia 0.5.13.8（20261211）](https://github.com/MaplebirchLeaf/DoL-Thalia/releases/tag/v0.5.13.8-20261211) 的 `chs-goose-f-mysterious` 构建，ModLoader 2.102.0、MapleBirch 5.6.7。仅这一补丁版已接入。0.5.12.x 保留一代，0.5.14.x 待原版输入。

| 构建文件 | SHA-256 |
| --- | --- |
| SoftWetNext-0.0.27.mod.zip | `88d62858e4fcdddd80014951991a6dfa540fdf3fbab9cf8c09297add3f2deccc` |
| StoneFreeNext-0.1.7.mod.zip（可选） | `59035f2fad3544bffd93b78fe77b66187eb69e8b2f8c6c68c6369abee84adaa9` |

两次构建一致。单包先执行与独立引擎逐字节相同的引导脚本，再执行界面脚本。实际安装文件从 Loader 的 IndexedDB 读取并计算摘要，逐个对比 ZIP 脚本与加载缓存。检查 36 项预装模块的版本、顺序和新增包的执行顺序。

## Windows 入口

使用隔离 Chrome 159 和整包解压后的 HTML。启动前校验 HTML 与同级 19 份脚本、样式及配置，禁止外部请求。全程从原生管理器导入和移除。

- **阅读与侧栏**　从标题页保存 120% 字号和左侧工具柄，重载进入开局页。正文 50% 到 150% 时独立选项的点击高度均为 44 CSS px，页首和页尾不跟着字号变。日志单次响应。移除单包后，侧栏、天空和人物区域的尺寸与位置和未安装时一致。
- **MapleBirch**　新构建会在空插入点后加入两个有序位置。[阅读识别](../ui/game.css)只跨过已隐藏且为空的组合。「选项」→「模组设置」中，320 px 下收放秋枫白桦框架，选择器仍是原节点，关闭返回原入口。
- **[ModHub 2.0.4](https://github.com/JohnLiao501/ModHub/releases/tag/v2.0.4)**　另装上游包，核验 ZIP 和 22 份脚本。两种安装顺序都能打开窗口并返回。在 390 px 默认外观、320 px 松影关玻璃及 120% 字号下，管理、帮助和说明页内容无横向溢出，页签仍可横滚，原关闭按钮至少 44 × 44。关闭后回焦，原生重载提示出现时选「稍后重载」。移除 UI 后仍能进入管理。未测市场联网、更新或云端操作。
- **本地字体**　390 × 700 下切换字号并重载。取消事件与无效文件不改偏好，本地 TTF 可预览、放弃、保存、重载和恢复默认。选择器由桌面自动化驱动。

## 独立框架联验

单包可提供引擎。独立框架在前时只出现一份界面，移除独立框架后内置引擎接手并保留设置。旅行笔记 0.0.3 的原生 Widget 在原版、Soft & Wet 和纸页阅读间复用。无提供方时只有一条不可用提示。多主界面首次并存时先显示原版。

## 衣柜节点在什么时候换掉

整合包加载后的 `Wardrobe` 正文位于 `#passage-content`。只找外层直系子节点会漏掉分栏。用[离线衣柜](../review/layout/wardrobe-edges.mts)复现后，验证完整三段、分区残缺、节点更名、第三方接管和恢复。保留套装节点，切换时不复制原控件。这里只验证结构，尚未验本版游戏中的穿戴、购买、战斗或存档。

## Android 边界

同名 APK 的 19 份配套文件与桌面版一致。桌面隔离页载入 APK 原有的 Cordova 14.0.1 和返回脚本，模拟原生桥。打开候选设置后，桌面派发一次返回即关窗并回到设置入口，未额外触发退出提示。释放后仍只有上游原监听。没有在平板安装这份 APK。系统返回、真实键盘、系统文件选择和触控另验。

## 如何复验

只在已授权的家庭隔离环境设置 `DOL_NEXT_HTML`，指向保留配套文件的 HTML。可选的 `DOL_NEXT_TEST_TTF` 指向测试字体，`DOL_NEXT_MODHUB` 指向官方 `ModHub-v2.0.4.zip`。输入和产物留在本地。

```sh
npm run build:examples
npm run test:loader -- --isolated-adult-test --layout
npm run test:loader -- --isolated-adult-test --reading
npm run test:loader -- --isolated-adult-test --modhub
npm run test:loader -- --isolated-adult-test --extensions
```

[验收入口](../loader-test.mts)按场景生成 `dist/loader-single-*-f6659c9a.json`。复用前先核对其中的 `expected` 和当前 ZIP。旧的深页脚本带有其他语言或构建的选择器，待 Gold Experience 8.2 的固定输入和对照能力就绪后逐项校准。
