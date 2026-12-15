# Stone Free 与 Soft & Wet · 隔离开发预览

仅用于独立测试配置，目标为 DoL 0.5.12.13 与 ModLoader 2.101.1。请保留日常配置。预览包有独立技术名，不能与 StoneFreeHost、DoLGameUI 同时启用。

1. 在原生 Mod 管理器中先导入配套的 StoneFreeNext 0.1.x。要试角色概览，请用 StoneFreeNext 0.1.1 与 SoftWetNext 0.0.5。较早的 0.1.0 没有角色区域识别能力，沿用原侧栏。
2. 按需添加 SoftWetNext、SFTravelNotes 或 SFPlainReader。三者都需要 StoneFreeNext 0.1.x，可以分开试用。每项只启用一份，版本见各自的 ZIP 文件名和 boot.json。SoftWetNext 含 Vue，包内附 Vue-LICENSE.txt。
3. 重新载入，从侧栏打开「旅行笔记」或「界面设置」。同时启用两套主界面时，首次显示原版。通过「选择主界面」保存选择，下次启动生效。请先保留游戏进度再重载。

旅行笔记是演示工具，关闭即放弃输入。纸页阅读用于演示另一套主界面。要回到原版，先在「选择主界面」选原版，再按需从管理器移除工具和界面，最后移除 StoneFreeNext 并重新载入。
