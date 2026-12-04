# 可复用工具（`scripts/`）

本目录存放跨皮肤共用的基础库与 Windows 辅助脚本，不得依赖任何特定皮肤目录。各皮肤专属的资源收集、帧裁剪、布局合成与验证脚本应放在 `skins/<id>/tools/`。

## Node.js 库（`scripts/lib/`）

| 文件 | 用途 |
| :--- | :--- |
| `lib/archive.mjs` | 确定性 ZIP 打包（`.ssf` 默认无压缩，分发 `.zip` 支持按需 DEFLATE）与查表法 CRC32 |
| `lib/png.mjs` | 非交错 RGBA8 PNG 编解码与半尺寸盒式滤波绘制辅助 |
| `lib/cdp.mjs` | 独立 Chrome 调试会话（默认端口 `9337`）的 CDP 连接与等待辅助 |

## Windows 脚本（`scripts/windows/`）

| 文件 | 用途 |
| :--- | :--- |
| `windows/enable-h5-dev-mode.cmd` | 随 `.ssf` 分发的一键开启脚本：管理员权限下直接写入 `H5DevEnable = 1`（无备份，带存在性与类型校验） |
| `windows/disable-h5-dev-mode.cmd` | 随 `.ssf` 分发的一键关闭脚本：管理员权限下直接删除 `H5DevEnable`（幂等无备份，带类型校验） |
| `windows/安装说明.txt` | 随 `.ssf` 与开发模式开关脚本一同打包分发的安装说明文本 |
| `windows/install.ps1` | 接收任意 `-PackagePath`，检查或调用本机已注册的 `.ssf` 安装器（`-CheckOnly` 仅检查，不启动安装） |
| `windows/dev-mode.ps1` | 开发期管理机器级 `H5DevEnable`（`Status` / `Enable` / `Restore`），原值备份于 `state/h5/` |
| `windows/dev-session.ps1` | 显式启动限时（300s）开发模式测试会话，结束后自动恢复，复用 `state/h5/` 备份 |
