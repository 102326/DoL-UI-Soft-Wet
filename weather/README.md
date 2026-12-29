# 玻璃边缘天气

3.0 开发包内置雨、雪、雾三张 WebP。旧测试版用户先停用独立的 SoftWetWeather 并重载，避免两个提供方同时接管。第三方适配仍按目标 Mod 单独安装。

在「界面设置 → 界面外观」开启「Acrylic 玻璃」，选择关闭、静态或轻动态，再调节边缘强度（10% 到 100%）。保存后生效，取消恢复原设置。新安装默认关闭。关玻璃暂停效果，保留档位和强度。系统要求减少动态时显示静态。

轻动态下可另开「雨滴汇流」。下雨时，大小水滴在玻璃边缘并流再分开。它会增加图形负担，默认关闭，升级时也不会自行开启。关掉汇流可继续用原先的轻动态雨效。画面异常或设备不支持时，窗口回到静态雨滴。可以关闭再开启汇流重试。

雨、雪和雾只沿设置、日志、属性、社交、存档等玻璃窗口和快捷面板的内侧显示。角色侧栏保留游戏天空，正文和回看没有天气图层。标题、开局、商店、衣柜、战斗和沉浸阅读中隐藏。

时钟和环境都能确认时，功能窗顶边会随清晨、白天、黄昏与夜间变色。室内略淡。晴天只保留这道静态光，关掉天气或玻璃即可撤去。

## 实现与检查

- 本目录独立维护条件、资源、效果及旧偏好读取。游戏适配层传入主包读取器和生命周期。UI 管理设置、草稿、窗口和侧栏，天气层不导入 UI、Host 或 SDK。
- `ribbons/*.webp` 列入主包的 `additionFile`，不进预载图片表。按当前天气只读一张图，异步返回后复查场景并关闭验证位图。同时打开的功能窗共享同一份读取和绘制规则。最后一窗关闭时立即释放，完全释放后再开窗需重新读取。效果关闭、玻璃关闭、天气转晴或界面卸载时撤掉降水和雾的样式，终止过期请求，释放可见性监听。资源失败时停止绘制并提示，重新开启可重试。
- 切页复用主界面生命周期。有合格窗口且天气开启时复用现有天空信号识别天空提示变化，以便原地从晴转雨。不新增常驻天气事件订阅或轮询。WebP 路径不执行逐帧脚本。强度只改变整层透明度。
- 原生信号有雨雪时优先显示降水。无降水且雾量达到 0.3 时显示雾。室内仍沿用可确认的降水信号。晴朗、战斗或信号不明时不加载天气纹理。
- 顶边微光复用角色栏已有时钟，仅在跨过 05、09、16、19 时或环境改变时更新，时钟或环境不明时撤下。静态光限于窗口顶边 25 像素内，不增加动画、监听或解码。
- 首次读取主界面偏好时可沿用本机有效的 `soft-wet.weather.v1`，不回写旧记录。后续保存使用主界面 `next2` 下的天气档位、强度和汇流开关。没有游戏存档字段。

- [窗缘绘制](../ui/glass-edges.ts)在首次使用时为文档和快捷工具的 Shadow DOM 绑定同一张样式表。三层背景直接使用图片，动画中只改变位置。继承变量只传递天气类型、强度和动效参数，避免在重算样式时反复解析长图像地址。

## 贴图与动效

- 雨天的水珠沿固定水路汇成细流，水头滑过后，湿痕在原处淡去。两侧各占窗宽的 11%，上限 48 CSS 像素。两侧错时播放，右侧另错开高度并镜像。标题附近减弱高光。
- [汇流材质](flow.frag)与原速对照使用同一套水滴计算。仅在开启汇流并确认有雨、玻璃与可用窗口时，由 [UI](../ui/glass-rain.ts) 调用 Stone Free 建立两条局部 WebGL2 画布，受控窗缘各不超过 56 CSS 像素。按真实刷新机会绘制，退到后台暂停，不补帧。正常汇流无需解码雨图。窗口关闭、切到其他天气、关闭玻璃或撤回时主动释放上下文与样式。单窗失效保留另一窗已有画布，静态图只补没有画布的窗口。
- [雨水生成器](rain.mts)只在离线烘焙时运行。雨图为 3824 × 832。左侧 224 列放四条各宽 56 像素的水珠和远景纹理，余下 3600 列放 150 帧汇流，每帧宽 24 像素。CSS 只在中层裁出一帧，每 5 秒循环 150 步。静态和系统减少动态时使用固定帧。
- 雪用 1440 × 1120，雾用 576 × 448。两者按 1152 × 896 的 CSS 尺寸取景，窗沿宽度最多 20% 或 160 CSS 像素。雪分近远两层随风错落，雾沿窗边缓慢移动。
- 仅需重新生成素材时运行 `node weather/bake.mts`。该命令通过本机 Chrome 写入四张 WebP，其中凝水只留作历史对照。常规构建仅收录三张成图，共 420,070 字节，雨图占 231,034 字节。
- 运行 `npm run build:mods`、`npm run build:desk`、`npm run test:weather` 检查裁切、动效周期、点击和释放。真机或实载另按[加载器检查](../docs/LOADER.md)准备隔离副本。

## English

Weather is included in SoftWetNext. Disable the previous SoftWetWeather add-on and reload. In 界面设置 → 界面外观 enable Acrylic 玻璃, choose 关闭 (off), 静态 (still) or 轻动态 (gentle motion), adjust 边缘强度 and press 保存. For flowing drops, turn on 雨滴汇流 in 轻动态. It uses extra graphics resources and stays off until enabled. If WebGL2 is unavailable, the affected window shows a still image. Reduced motion keeps the edges still. Turning off glass pauses the effect without changing your selection.

Rain, snow and fog appear on the inside edges of glass windows and the quick panel. The character sidebar keeps the original sky. Reading text stays clear. In rain, beads meet and run down fixed tracks. The wet trails fade behind them. To see movement, select 轻动态 and check your system’s reduced motion preference.
