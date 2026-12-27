# 玻璃边缘天气

从 SoftWetNext 2.0.0-alpha.17 起，四张 WebP 随主包提供。旧测试版用户先停用独立的 SoftWetWeather 并重载，避免两个提供方同时接管。第三方适配仍按目标 Mod 单独安装。

在「界面设置 → 界面外观」开启「Acrylic 玻璃」，选择关闭、静态或轻动态，再调节边缘强度（10% 到 100%）。保存后生效，取消恢复原设置。新安装默认关闭。关玻璃暂停效果，保留档位和强度。系统要求减少动态时显示静态。

雨、雪、雾和凝水只沿设置、日志、属性、社交、存档等玻璃窗口和快捷面板的内侧显示。展开的角色侧栏更淡。正文没有天气图层。标题、开局、商店、衣柜、战斗和沉浸阅读中隐藏。

## 实现与检查

- 本目录独立维护条件、资源、效果及旧偏好读取。游戏适配层传入主包读取器和生命周期。UI 管理设置、草稿、窗口和侧栏，天气层不导入 UI、Host 或 SDK。
- `ribbons/*.webp` 列入主包的 `additionFile`，不进预载图片表。按当前天气只读一张图，异步返回后复查场景并关闭验证位图。关窗复用同一材质。效果关闭、玻璃关闭、天气转晴或界面卸载时撤掉样式，终止过期请求，释放可见性监听。资源失败时停止绘制并提示，重新开启可重试。
- 切页复用主界面生命周期。天气开启时复用原有侧栏时钟观察器识别天空提示变化，以便原地从晴转雨。无独立天气事件订阅、轮询或逐帧脚本。强度只改变整层透明度。
- 原生信号有雨雪时优先显示降水。无降水且雾量达到 0.3 时显示雾。室内比室外暖至少 8 °C 且有雨雪或雾时改为凝水。晴朗、战斗或信号不明时隐藏。
- 首次读取主界面偏好时可沿用本机有效的 `soft-wet.weather.v1`，不回写旧记录。后续保存使用主界面 `next2` 下的两个字段。没有游戏存档字段。

## 贴图与动效

- 雨天的水珠沿固定水路汇成细流，水头滑过后，湿痕在原处淡去。两侧各占窗宽的 11%，上限 48 CSS 像素，侧栏按所选强度的 32% 显示。两侧错时播放，右侧另错开高度并镜像。标题附近减弱高光。
- [雨水生成器](rain.mts)只在离线烘焙时运行。雨图为 3824 × 832。左侧 224 列放四条各宽 56 像素的水珠和远景纹理，余下 3600 列放 150 帧汇流，每帧宽 24 像素。CSS 只在中层裁出一帧，每 5 秒循环 150 步。静态和系统减少动态时使用固定帧。
- 雪与凝水各用 1440 × 1120，雾用 576 × 448。三者按 1152 × 896 的 CSS 尺寸取景，窗沿宽度最多 20% 或 160 CSS 像素。雪分近远两层随风错落，雾沿窗边缓慢移动，凝水留在玻璃上。
- 仅需重新生成素材时运行 `node weather/bake.mts`。该命令通过本机 Chrome 写入四张 WebP。常规构建使用仓库内的成图。四张共 566,350 字节，雨图占 231,034 字节。
- 运行 `npm run build:mods`、`npm run build:desk`、`npm run test:weather` 检查裁切、动效周期、点击和释放。真机或实载另按[加载器检查](../docs/LOADER.md)准备隔离副本。

## English

Weather is included in SoftWetNext. Disable the previous SoftWetWeather add-on and reload. In 界面设置 → 界面外观 enable Acrylic 玻璃, choose 关闭 (off), 静态 (still) or 轻动态 (gentle motion), adjust 边缘强度 and press 保存. Reduced motion keeps the edges still. Turning off glass pauses the effect without changing your selection.

Rain, snow, fog and condensation appear on the inside edges of glass windows and the quick panel. The character sidebar uses a softer effect. Reading text stays clear. In rain, beads meet and run down fixed tracks. The wet trails fade behind them. To see movement, select 轻动态 and check your system’s reduced motion preference.
