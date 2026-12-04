# 搜狗输入法 PC 皮肤研究文档

本目录汇总 Windows 搜狗输入法 H5 皮肤开发过程中经过实证核对的技术结论。前期探索阶段遗留的原始抓包、反汇编片段、第三方解包素材与一次性脚本已清理，仅保留结构化文档。

## 文档导航

| 文档 | 内容概要 |
| :--- | :--- |
| [sogou/architecture-and-sdk.md](sogou/architecture-and-sdk.md) | `.ssf` 封装格式、`skin.ini` 挂载配置、`SGRender` 运行时机制与 `SGSkinJSBridge` 接口规范 |
| [sogou/candidate-layout.md](sogou/candidate-layout.md) | 候选框四种布局模式、九宫格拉伸/平铺实证、文字边距与角色锚点参数 |
| [sogou/certificate-and-distribution.md](sogou/certificate-and-distribution.md) | `certificateh5` 签名机制、`H5DevEnable` 开发模式、分发路线对比与当前项目决策 |
| [sogou/known-host-behaviors.md](sogou/known-host-behaviors.md) | 宿主已知行为与限制（切窗闪烁静态对照结论、商城 CEF 桥边界、未完全封闭的实机边界） |

## 调研基线

以下文档中的原生静态分析与协议实证基于下列基线（2026-12-03 ～ 2026-12-04）：

- **输入法核心**：`SogouPY.ime` 16.10.0.6125（32 位 PE）
- **H5 渲染组件**：`SGRender.exe` 1.1.0.2778（32 位 PE，SHA-256 `ae5e648bac6b9ca9297ffd771adb35277306e5d9915ceefbb2e5f6dd5c4b3ea5`）
- **官方免费 H5 样本**（静态解包核对，未修改或运行原包）：
  - `637282` 梅梅·声控调色盘（按键/鼠标音频交互）
  - `637733` 无限暖暖·暖暖出发（状态切换、配置持久化、候选双 H5 层）
  - `638534` Twinkle 心情日记芥末章章 / `638535` 多肉兔兔（点击切 APNG、候选锚点与平铺对照）
- **随包 SDK 基准**：四款样本内 `status_html/sgskin_sdk/sgskin_jsbridge.js` 完全一致（9406 字节，SHA-256 `ff092ac0ef5d20def9a4f65ffb37ed15c7e72523bc192774642b34bdebbd7ff2`）
