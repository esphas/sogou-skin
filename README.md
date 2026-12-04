# 搜狗输入法 H5 皮肤开发工作区

Windows 搜狗拼音输入法 H5 动态皮肤开发工作区（npm workspaces），仅依赖 Node.js 内置模块，无需安装第三方依赖。

---

## 环境要求

- Windows 搜狗拼音输入法
- Node.js 20+（浏览器端到端检查需 Node.js 22+）
- Windows PowerShell

---

## 目录分层与文档导航

| 路径 | 职责与分层 | 入口文档 |
| :--- | :--- | :--- |
| `skins/<id>/` | 各皮肤独立目录（源码、美术素材、专属工具、测试与架构说明） | 见下方皮肤列表 |
| `scripts/` | 跨皮肤可复用工具库与 Windows 辅助脚本（不依赖特定皮肤） | [scripts/README.md](scripts/README.md) |
| `research/` | 搜狗 PC H5 皮肤平台架构、SDK 协议、布局与签名调研结论 | [research/README.md](research/README.md) |
| `tests/` | 根目录公共工具库单元测试 | — |

> 生成产物与本机运行状态（`**/dist/`、`**/stage/`、`**/verification/`、`state/`）已由 `.gitignore` 忽略，不作为源文件编辑。

### 皮肤列表

- [`skins/manosaba-anan`](skins/manosaba-anan/README.md)

---

## 工作区常用命令

在工作区根目录执行（各皮肤目录支持同名命令；多皮肤时可通过 `-w <id>` 指定目标皮肤）：

```powershell
npm test           # 运行根目录及全部皮肤的单元测试
npm run dev        # 启动默认皮肤的本地预览台
npm run stage      # 为全部皮肤生成开放目录（skins/<id>/stage/）
npm run build      # 构建全部皮肤的未签名皮肤包（skins/<id>/dist/*.ssf 及配套开发模式开关脚本）
```

具体皮肤的功能说明、预览端口、构建产物路径与浏览器端到端检查命令，请参阅对应 `skins/<id>/README.md`。

---

## H5 开发者模式与通用安装流程

未签名 H5 皮肤在搜狗默认安全设置下无法通过资源签名校验，本地使用需开启机器级 H5 开发者模式（`HKLM\SOFTWARE\SogouInput\H5DevEnable`，Registry32 视图）。安装脚本不会自动修改注册表。

1. **检查开发者模式状态**：
   ```powershell
   powershell -NoProfile -File scripts/windows/dev-mode.ps1 -Action Status
   ```
2. **启用开发者模式**（管理员 PowerShell）：
   ```powershell
   powershell -NoProfile -File scripts/windows/dev-mode.ps1 -Action Enable
   ```
   原注册表值会自动备份至 `state/h5/h5-dev-registry-backup.json`（已有备份时拒绝覆盖）。如需恢复，在管理员 PowerShell 中运行同一脚本的 `-Action Restore`。
3. **检查或安装 `.ssf` 皮肤包**：
   ```powershell
   # 方式 A：通过通用脚本指定任意皮肤包路径（加 -CheckOnly 仅检查不启动安装）
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/windows/install.ps1 -PackagePath <皮肤包路径.ssf> -CheckOnly
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/windows/install.ps1 -PackagePath <皮肤包路径.ssf>

   # 方式 B：在具体皮肤目录 skins/<id>/ 下运行
   npm run install
   ```
   安装后会调用本机已注册的搜狗 `.ssf` 安装器，随后请在真实输入框中目测核对显示与交互。

> 随 `.ssf` 分发给终端用户时，构建产物 `dist/` 会附带 `安装说明.txt`、`enable-h5-dev-mode.cmd`、`disable-h5-dev-mode.cmd`（直接右键「以管理员身份运行」即可开启/关闭，无备份文件依赖）以及整合上述四项的分发压缩包 `*.zip`。未签名 H5 皮肤不适用于关闭开发者模式的普通公开分发，详见 [证书与分发调研结论](research/sogou/certificate-and-distribution.md)。

---

## 许可说明

工作区代码采用 MIT 许可（见 [LICENSE](LICENSE)）；各皮肤目录下的角色形象与美术素材不自动纳入代码许可。
