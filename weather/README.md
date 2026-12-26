# 玻璃边缘天气

从 SoftWetNext 2.0.0-alpha.17 起，四张 WebP 随主包提供。旧测试版用户先停用独立的 SoftWetWeather 并重载，避免两个提供方同时接管。第三方适配仍按目标 Mod 单独安装。

在「界面设置 → 界面外观」开启「Acrylic 玻璃」，选择关闭、静态或轻动态，再调节边缘强度（10% 到 100%）。保存后生效，取消恢复原设置。新安装默认关闭。关玻璃暂停效果，保留档位和强度。系统要求减少动态时显示静态。

雨、雪、雾和凝水只沿设置、日志、属性、社交、存档等玻璃窗口和快捷面板的内侧显示。展开的角色侧栏更淡。正文没有天气图层。标题、开局、商店、衣柜、战斗和沉浸阅读中隐藏。

## 实现与检查

- 本目录独立维护条件、资源、效果及旧偏好读取。游戏适配层传入主包读取器和生命周期。UI 管理设置、草稿、窗口和侧栏，天气层不导入 UI、Host 或 SDK。
- `ribbons/*.webp` 列入主包的 `additionFile`，不进预载图片表。按当前天气读一张 256 × 1024 图，异步返回后复查场景并关闭验证位图。关窗复用同一材质。效果关闭、玻璃关闭、天气转晴或界面卸载时撤掉样式，终止过期请求，释放可见性监听。资源失败时停止绘制并提示，重新开启可重试。
- 切页复用主界面生命周期。天气开启时复用原有侧栏时钟观察器识别天空提示变化，以便原地从晴转雨。无独立天气事件订阅、轮询或逐帧脚本。降雨在两条窄边内错相匀速滚动完整的 384 px 纹理周期，透明度由强度决定。
- 原生信号有雨雪时优先显示降水。无降水且雾量达到 0.3 时显示雾。室内比室外暖至少 8 °C 且有雨雪或雾时改为凝水。晴朗、战斗或信号不明时隐藏。
- 首次读取主界面偏好时可沿用本机有效的 `soft-wet.weather.v1`，不回写旧记录。后续保存使用主界面 `next2` 下的两个字段。没有游戏存档字段。
- 运行 `npm run build:mods`、`npm run build:desk`、`npm run test:weather`。真机或实载另按[加载器检查](../docs/LOADER.md)准备隔离副本。

## English

Weather is included in SoftWetNext. Disable the previous SoftWetWeather add-on and reload. In 界面设置 → 界面外观 enable Acrylic 玻璃, choose 关闭 (off), 静态 (still) or 轻动态 (gentle motion), adjust 边缘强度 and press 保存. Reduced motion keeps the edges still. Turning off glass pauses the effect without changing your selection.

Rain, snow, fog and condensation appear on the inside edges of glass windows and the quick panel. The character sidebar uses a softer effect. Reading text stays clear.
