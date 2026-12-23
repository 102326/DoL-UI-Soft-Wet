# Soft & Wet Weather 0.1.0

可选的天气氛围包。先装 SoftWetNext 2.0，将 `SoftWetWeather-0.1.0.mod.zip` 排在它后面，重载游戏。缺少主包或顺序颠倒时不接管。主包不需要天气包。若另装 StoneFreeNext，将它放在最前。

在原生侧栏打开「天气氛围」。默认关闭。选静态或轻动态，边缘强度可调 10% 到 100%，点「保存」。系统选择减少动态时，轻动态自动退到静态。关闭会卸载图层、资源和天气监听。要彻底移除入口，停用天气包并重载。不会改天气、存档或主界面偏好。

室外先看当前降水，没有降水且原生雾量达到 0.3 时显示雾。室内凝水是视觉推断，室外正在降水或雾量达到 0.3 且室内温度比室外高至少 8 °C 时显示。战斗、未识别页面、衣柜和服装店列表不显示。图片损坏会关闭效果。只从本包按需读取 WebP。

## English

Optional add-on. Load SoftWetWeather after SoftWetNext 2.0, then reload the game. In the sidebar open 天气氛围, select 关闭 (off), 静态 (still) or 轻动态 (gentle motion), adjust the edge intensity and press 保存. The default is off. Reduced motion uses still images. To remove the entry, disable the add-on and reload.
