# 用 Stone Free 做第一个侧栏工具

如果你已有 SugarCube Widget，可以直接用它做内容。先加载 StoneFreeNext 或已内置框架的 SoftWetNext，再加载你的工具。切到另一套主界面后，工具仍是同一份。

## 在电脑上试

在项目根目录运行 `npm run build:examples`，用 Chrome 打开 `dist/authors.html`。选择「写一张明信片」，输入几行字，关掉再打开。草稿留在工具里。点「写在背面」，内容回到正文，焦点回到侧栏。再选「选择主界面」，切到纸页阅读或 Soft & Wet，确认重载后再试。重载会清空这张演示明信片。

[离线页](../review/authors.html)模拟游戏区域和切页信号，使用构建好的框架、两套主界面与[独立 TS 面板](../examples/postcard.ts)。它没有游戏、Loader 或宏解释器。公司电脑可以在这里试布局、焦点和返回。真实宏和加载顺序的证据见[实载记录](LOADER.md#独立框架联验)。

## 已有 Widget

[旅行笔记](../examples/notes.ts)的完整接入如下。构建时把 `__NEXT_BUILD__` 替换为工具自己的版本号。

```ts
import {connect} from '../sdk/connect'

declare const __NEXT_BUILD__:string
connect('SFTravelNotes',__NEXT_BUILD__)?.registerPanel({
  id:'sf-travel-notes',
  title:'旅行笔记',
  widget:'sfTravelNotes'
})
```

1. 将[宏定义](../examples/notes.twee)放入自己的 `tweeFileList`，给脚本取独立文件名。不同 Mod 用同一个脚本路径可能在 Loader 缓存中拼接。
2. 想同时支持两种安装方式，按示例在 `dependenceInfo` 里只声明 `ModLoader ^2.102.0`。把工具放在框架提供方之后。`connect` 接收本包的 `name` 和 `version`，检查已启动的 API 1、框架 0.1.7 起的 0.1.x 及核心能力。未接通时跳过注册。若明确要求独立框架，仍可声明 `StoneFreeNext ^0.1.7`，内置脚本不会在 Loader 中冒充这个包。
3. 面板 `id` 是自己的唯一入口 ID。`widget` 只填已注册的宏名。点击后由游戏的 Wikifier 执行，节点留在原文档里，通过插槽显示在弹窗中，原生 `<<replace>>` 可按 ID 找到目标。
4. 换页时窗口和内容释放，按钮重新定位。只有明确打开才执行宏。标题栏换色、视口变化和退场中重开都不需要重放宏。挂载时不要提前执行有业务副作用的代码。

## 给已有列表加结果定位

运行 `npm run build:examples` 后，打开 `dist/authors-standalone.html`。这里只加载独立 StoneFreeNext 和 [SFPostcard](../examples/postcard.ts)，无 SoftWetNext 或 Lit。点「写一张明信片 → 找一句问候」。点「上一句」循环到末尾时，只有句子列表滚动，焦点留在按钮。点句子才会追加到草稿。关窗后点「撤回明信片」，切换地点，工具不会再次出现。

将 [results.ts](../sdk/results.ts) 随工具编译，无需增加运行时依赖。它和连接助手可分开使用。下面的 `list` 是工具自己的滚动容器。

```ts
import {centerResult, resultIndex} from '../sdk/results'

let current: Element | undefined
function move(list: HTMLElement, step: number) {
  const rows = [...list.querySelectorAll('button:not(:disabled)')]
  const index = resultIndex(rows, current, step)
  current = rows[index]
  if (current) centerResult(current, {scroller: list})
}
```

- 初次渲染或刷新传 0，上下条传 −1 或 1。空列表返回 −1。默认按对象身份找上次结果，重新生成数据时可传第四个参数 `(a, b) => a.id === b.id`。更换查询先清空 current。
- `centerResult` 接受本页的 Element 或文本 Range。省略 scroller 时滚动窗口。可传视口坐标 top 和 bottom 避开工具栏、键盘。目标已移除、越出容器或没有可用空间时返回 false。返回 true 仅表示已请求定位。入口识别、过滤、标色与业务操作由调用方负责。
- 在 registerPanel 的 render 中用 signal 绑定监听，关闭即释放。复用面板的 `--sf-accent`、`--sf-text`、`--sf-surface`。Host 处理关闭回焦，永久撤回调用面板句柄的 dispose()。定位函数不保存节点或注册监听。

## 用原生 TypeScript 写面板

`render` 和 `widget` 二选一。框架负责模态窗口、回焦、窄屏抽屉、动效和移除入口。草稿及实际操作由作者管理。以下片段沿用上面的 `connect`。

```ts
const host = connect('MyTool', __NEXT_BUILD__)
let draft = ''
const note = host?.registerPanel({
  id: 'my-note', title: '随手记',
  render({element, signal, close}) {
    const field = document.createElement('textarea')
    field.setAttribute('aria-label', '随手记')
    field.value = draft
    field.addEventListener('input', () => {draft = field.value}, {signal})
    const done = document.createElement('button')
    done.textContent = '完成'
    done.addEventListener('click', close, {signal})
    element.append(field, done)
  }
})
```

- 已有可靠入口时可以用 `note?.open(button)` 指定回焦点。当前注册仍会创建侧栏按钮。扩展退出时调用 `note?.dispose()`，不会卸载相邻工具。
- 每次打开有独立的 `signal`。异步操作返回后先确认 `!signal.aborted`，操作游戏前还要复核当前原生目标。框架会阻止过期的 `close` 关掉下一次打开的面板。
- `--sf-accent`、`--sf-surface`、`--sf-text` 提供当前主界面的强调、底色与正文色。原生状态色和服装实色留给原控件。普通面板默认不持久化内容。

## 让已有控件在原处展开

可以用 [`presentSheet`](../host/sheet.ts) 展示已经在页面里的 Widget。浏览器把节点显示到顶层，原父节点、事件委托、表单和画布不变。自己的新窗口仍优先使用上面的 `registerPanel`。

`const sheet = host?.presentSheet?.(detail, firstButton, '商品详情', requestReturn)`

- `detail` 是给定区域，`firstButton` 必须在其中且可聚焦。产品决定内容和样式。显示失败会返回 `undefined`，保留原显示方式。已有弹窗、其他控件拥有该区域或浏览器缺少 popover 时不接管。
- 框架负责隔离相邻节点、Tab 边界、Escape、外侧点按和已适配的系统返回。`requestReturn` 只在实际处理返回后给出 `true`。由调用方走原操作，等待内容退出或明确调用 `sheet.dispose()`，再把焦点放到仍有效的入口。
- 换页或撤回时调用 `sheet?.dispose()`。框架处理 popover 关闭和节点移除。仅改 `hidden`、样式或业务状态不一定关闭 popover，接入方在撤回内容时也应主动释放。监听 `sheet.signal` 的 `abort` 清掉本方的临时按钮。释放不再触发业务返回。参见[服装店](../ui/shop.ts)和[衣柜](../ui/wardrobe.ts)共用的[展示与清理](../ui/live-sheet.ts)。

### 原地抽屉的动效

可在挂载时用 `const track = host?.surfaceMotion?.(scope)` 为同一处界面取得一条[可反向轨道](../host/motion.ts)。目标须属于 `scope`。没有这项能力时仍可使用原地抽屉，直接开关。

- 用 `track?.to(node, true, spec)` 入场。同一目标改传 `false` 即从当前位置返回。动效参数由调用者提供，框架处理减少动态、后台切换和中断。在原界面卸载时调用 `track?.stop()`。
- 原生操作可能立即撤走目标。只有在当前轨道确属旧目标时，`track?.retarget(oldNode, newNode)` 才能把播放进度交给同一作用域的替代节点，失败返回 `false`。随后调用 `to` 选择方向。示例见[商品及套装抽屉](../ui/live-sheet.ts)。
- 退出时立即释放输入和焦点。需要保留的离场画面只使用本方无交互的装饰。不要复制原生业务控件或延迟业务返回。

## 做一套其他主界面

看[纸页阅读](../examples/reader.ts)。用 `registerInterface` 声明稳定 ID、名称、入口和 `mount`。通过传入的 `rail`、`caption`、`passages` 定位当前区域，发布三项六位十六进制颜色。返回的 `dispose` 只移除本方样式、事件和标记。`refresh` 可在同一根换内容时复核目标，`leave` 处理离开当前页面。

单独安装一套主界面时，未选择过的玩家直接使用它。装了两套又未选择时，保留原版。选择下次启动生效。已选产品缺失时保留原版和独立工具。各产品自行保存偏好，框架只保存选择。

主界面可以在 `mount` 和 `refresh` 时读取 `region.character`。只有识别到原生折叠按钮、天空、角色显示区、状态栏和动作滚动区时才提供这组活节点。切页或重绘可以替换其中一项。对照当前引用，变化时释放旧监听，缺失时保留原布局。不要把第一张画布当作角色，也不要为刷新侧栏再执行 StoryCaption。

已有面板继续用框架的对话框返回与回焦。独立的非模态层如需处理 Thalia 系统返回，可在展开期间用 `const release = host.onBack?.(dismiss)`。只有本次接管了返回时，`dismiss` 才返回 `true`。弹窗优先，同层最后登记者优先，收起、离页或卸载时调用 `release?.()`。该入口不代管桌面 Escape，也不承诺所有宿主都提供系统返回。保留可点按的关闭方式。

[类型与连接检查](../sdk/connect.ts) · [面板生命周期](../host/panels.ts) · [侧栏定位](../host/dol.ts) · [构建与依赖示例](../build.mts)

本仓示例使用随源码提供的连接助手，尚无独立发布的公共 SDK。1.0.0 的主界面技术名为 `SoftWetNext`，配套独立框架为 `StoneFreeNext`。若保留独立框架，请先加载[本次配套包](LOADER.md#核对-100-正式包)。早期 0.1.7 测试构建只接入 0.5.13.8。
