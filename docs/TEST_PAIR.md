# Stone Free 与 Soft & Wet · 隔离开发预览

仅用于独立测试配置，目标为 DoL 0.5.12.13 与 ModLoader 2.101.1。请保留日常配置。预览包有独立技术名，不能与 StoneFreeHost、DoLGameUI 同时启用。

1. 在原生 Mod 管理器中先导入配套的 StoneFreeNext 0.1.x。角色概览需要框架 0.1.1 起提供的角色区域识别能力，搭配同批的 SoftWetNext 使用。较早的框架 0.1.0 沿用原侧栏。
2. 按需添加 SoftWetNext、SFTravelNotes 或 SFPlainReader。三者都需要 StoneFreeNext 0.1.x，可以分开试用。每项只启用一份，版本见各自的 ZIP 文件名和 boot.json。SoftWetNext 含 Vue，包内附 Vue-LICENSE.txt。
3. 重新载入，从侧栏打开「旅行笔记」或「界面设置」。同时启用两套主界面时，首次显示原版。通过「选择主界面」保存选择，下次启动生效。请先保留游戏进度再重载。

用 SoftWetNext 0.0.7 试服装店时，推荐搭配 StoneFreeNext 0.1.2。选中商品后，宽屏右侧显示详情，窄屏轻点「返回列表」继续选。旧框架缺少原地抽屉能力时保留内嵌详情。部分原生配置会直接返回商店首页，此时保留原来的返回方式。试穿和购买使用原版操作，购买可能直接扣除游戏内余额。

旅行笔记是演示工具，关闭即放弃输入。纸页阅读用于演示另一套主界面。要回到原版，先在「选择主界面」选原版，再按需从管理器移除工具和界面，最后移除 StoneFreeNext 并重新载入。
