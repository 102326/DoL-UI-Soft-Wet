# Stone Free 0.1.7 与独立扩展 · 隔离开发预览

仅用于独立测试配置，目标为 Thalia 中文整合包 0.5.13.8（20261211）与内置 ModLoader 2.102.0。请保留日常配置。预览包有独立技术名，不能与 StoneFreeHost、DoLGameUI 同时启用。

在原生 Mod 管理器里按需安装，每个技术名只启用一份。

- 想保留原版界面，用独立 StoneFreeNext，再加 SFTravelNotes 0.0.3。重载后从侧栏打开「旅行笔记」。关闭时放弃输入。
- 想试另一套主界面，用独立 StoneFreeNext，再加 SFPlainReader 0.0.3。可同时使用旅行笔记。
- 想用 Soft & Wet，只需 SoftWetNext 0.0.27。它已内置框架，上述工具可直接在它之后加载。若保留独立 StoneFreeNext 0.1.7，须放在 SoftWetNext 和工具之前。老扩展如声明依赖 StoneFreeNext，仍需独立框架。

同时启用多套主界面，首次显示原版。在「选择主界面」保存选择，保留进度后重新载入。移除提供框架的包前，先确认仍需使用的扩展有另一份可用框架，或同时移除这些扩展。
