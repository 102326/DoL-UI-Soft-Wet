# Stone Free 0.1.12 与独立扩展

配套 Soft & Wet Next 3.1.0。主包已内置框架，单独使用工具时才需要另装。

**以 Thalia 0.5.13.8 为实载验证基线，兼容同结构的 0.5.13.x 补丁。0.5.12.x 请继续使用一代 Soft & Wet 5.0.0。**

实测使用中文整合包（20261211）和内置 ModLoader 2.102.0。先备份配置和存档，停用 StoneFreeHost 和 DoLGameUI。已装独立框架时，先加载的包提供绘制和窗口能力。要使用本轮调度和清理修订，请先备份独立框架，再换成本目录配套版本。

在原生 Mod 管理器里按需安装，每个技术名只启用一份。

- 想保留原版界面，用独立 StoneFreeNext，再加 SFTravelNotes 0.0.3。重载后从侧栏打开「旅行笔记」。关闭时放弃输入。
- 想试另一套主界面，用独立 StoneFreeNext，再加 SFPlainReader 0.0.3。可同时使用旅行笔记。
- 想用 Soft & Wet，安装内置 Stone Free 0.1.12 的 SoftWetNext 单包，重载后从侧栏打开「界面设置」。这两个示例都能直接装在单包之后。若保留独立 StoneFreeNext 0.1.12，须放在 SoftWetNext 和工具之前。老扩展如声明依赖 StoneFreeNext，仍需独立框架。

仅安装 Soft & Wet 主界面时，在「界面设置 → 版本与兼容」可找回侧栏的「选择主界面」。同时启用多套主界面，首次显示原版。在「选择主界面」保存选择，保留进度后重新载入。移除提供框架的包前，先确认仍需使用的扩展有另一份可用框架，或同时移除这些扩展。

## Quick start

Tested on Thalia Chinese 0.5.13.8 (20261211). Other 0.5.13.x patches are supported when the sidebar and passage structure match. For 0.5.12.x, keep using the original Soft & Wet 5.0.0.

This release accompanies Soft & Wet Next 3.1.0. Disable StoneFreeHost and DoLGameUI first. If you need a separate framework, keep your previous ZIP before switching to the matching build. For the original interface, load StoneFreeNext 0.1.12 before SFTravelNotes. Reload and open 旅行笔记 from the sidebar. SFPlainReader provides the paper-style reading interface.

If SoftWetNext already includes Stone Free 0.1.12, you can load both examples after SoftWetNext. Keep a matching standalone StoneFreeNext first if another tool explicitly requires it. When several interfaces are installed, save your choice in 选择主界面 and reload after saving your progress.
