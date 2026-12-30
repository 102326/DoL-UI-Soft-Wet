# Soft & Wet Next 扩展契约

**正文指令区（3.0 可选）**　仅在 `#passages[data-sw-next][data-sw-next-commands]` 上允许适配包按自身结构识别独行指令。标记只表示开关已开启。由适配包验证归属、保留原操作、避开行内链接。缺标记或关闭时撤下增强。旧版主包不受影响。

目标是让每个兼容包都能单独安装、更新和撤回。运行时只需要自己的代码。主包自带 Stone Free，无需 Compat Core。

**生效范围**　从当前文档的 `#passages[data-sw-next]` 取下方函数。两个条件缺一就保留原样，1.0 也有同名标记。侧栏样式另限 `#ui-bar[data-sw-next]`。核对加载器中实际启用的目标、唯一入口、原节点结构和归属。旧页、局部退出、目标不明或被他人接管时撤回。先加载的包可在挂载标记变化、正常切页时复查，不轮询。不要读取主包的偏好、私有状态或内部选择器。

**取色**　区域内直接继承 `--swn-` 开头的语义变量。面板用 `surface`、`raised`、`well`、`window`，文字用 `text`、`secondary`。按钮字号用 `--swn-action`，交互状态与形状用 `control`、`current`、`hover`、`pressed`、`stroke`、`control-radius`、`control-font`。强调底色 `accent` 搭配 `primary-text`，危险提示用 `danger`。玻璃用 `blur` 与 `density`。缺值保留原生样式。区域外只给自己明确拥有的弹窗绑定，禁止给全局染色。

```js
const root = document.querySelector('#passages[data-sw-next]')
const bind = root?.[Symbol.for('soft-wet.next.bindTheme')]
const release = typeof bind === 'function' && bind(popup)
if (typeof release === 'function') {
  // 当前主题立即生效，随主题切换。关闭或替换时调用，允许重复解除。
  signal.addEventListener('abort', release, { once: true })
}
```

**可选玻璃边缘**　已有玻璃窗口可用 `--swn-rim-light`（顶部柔光，回退为 `none`）、`--swn-panel-edge`（边缘图）、`--swn-panel-opacity`（强度）及 `--swn-panel-period`（动画周期）。天气素材随主包分发，仅按需加载。装饰只限窗口自身，不截获触摸。关闭玻璃时撤下柔光和天气，缺图时不生成天气层，缺周期或系统要求减少动态时保持静态。兼容包无需依赖这些变量。

**归还控制**　保留原按钮与结果。独立窗口按需调用 `window[Symbol.for('stone-free.next.host')]?.onBack?.(dismiss)`，仅在自己是最上层且成功处理时返回 `true`，关闭时调用其返回的解除函数。撤下自己安装的样式、事件、观察器和临时节点。重新挂载时重新取函数。结构或能力不匹配时静默退回原生，无跨包点版本要求。
