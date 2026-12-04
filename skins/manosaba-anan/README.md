# 安安 · 写字时间（`manosaba-anan` v1.0）

原生 HTML / CSS / JavaScript 实现的 Windows 搜狗输入法 H5 动态皮肤，零第三方依赖（仅使用 Node.js 内置模块构建）。

> 本皮肤为未签名 H5 包，在搜狗默认安全模式下需本机启用开发者模式（`H5DevEnable`）。详见工作区根目录 [README.md](../../README.md) 与 [证书与分发结论](../../research/sogou/certificate-and-distribution.md)。

---

## 快速命令（Node.js 20+；浏览器验收需 22+）

在 `skins/manosaba-anan/` 目录下运行（根目录支持同名 workspace 命令）：

```powershell
npm test           # 运行状态、桥接、控件、几何裁剪、候选合成与预览服务测试
npm run dev        # 启动本地预览台：http://127.0.0.1:4174/
npm run stage      # 生成开放目录 stage/（构建产物，勿作为源素材编辑）
npm run build      # 生成未签名皮肤包 dist/Manosaba-Anan.ssf、安装说明、开关脚本及分发包 dist/Manosaba-Anan.zip
npm run install    # 调用本机已注册的搜狗 .ssf 安装器（不修改 H5DevEnable）
```

浏览器端到端检查（需独立 Chrome 调试端口 `9337` 及运行中的 `npm run dev`）：

```powershell
node tools/checks/main.mjs [预览URL]
node tools/checks/controls.mjs [预览URL]
node tools/checks/controls-pointer.mjs [预览URL]
node tools/checks/startup.mjs [预览URL]
```

---

## 当前特性（v1.0）

- **状态栏动画与交互（`184 × 168`）**
  - 自由态：抱本常态与随机眨眼、静置 45s 休息、角色不透明像素悬停高兴。
  - 输入态：始终持本；有效输入写字（按输入节奏平滑变速），停键 650ms 后持笔等待；组合输入停键 5s 后进入思考，思考主体循环 2–4 次后回普通等待 4–8s 并持续交替，新输入可抢占思考。
  - 控制键与 `Ctrl` / `Alt` / `Win` 快捷键不触发写字；`Backspace` / `Enter` 与 `Shift + 字母` 触发写字；不保存或转发任何输入文本。
  - 四个圆形指示按钮位于角色后方左上/右上/左下/右下（中英 / 全半 / 简繁 / 更多 `+`），基于逐帧 Alpha 掩码处理遮挡点击；大写锁定时中英按钮显示 `A`。
  - 按钮采用奶白圆底与深紫字形分层素材：9 张 240×240 母版位于 `art/production/buttons/masters/`，构建为八张 60×60 PNG，显示为 30px / 24px。
  - 仅使用鼠标交互（不进入 Tab 顺序、无焦点描边、不拦截 Tab / Esc）；更多面板提供角色大小（默认大 / 80% 小）与四个按钮各自的自动隐藏开关（默认中英关、其余三项开），配置按皮肤独立持久化；动画始终启用。
- **候选框布局与三档蝴蝶结（合并 H1 / V1 与分窗口 H2 / V2）**
  - **档位 1（单行较矮：`H2`/`V2` 拼音窗与 `H2` 横排候选窗）**：左上角放置带星长缎带深色结（`pinyin-single.png` `136 × 128`、`candidate-single.png` `72 × 64`）。
  - **档位 2（双行适中：`Scheme_H1` 横排合窗）**：使用构建期合成的 `candidate-h1.png`（`136 × 128`，纵向 `0,86,36`），左上放置浅色结、左下放置带星长缎带深色结（缎带自然垂出框底）。
  - **档位 3（竖排较高：`Scheme_V1` 竖排合窗与 `Scheme_V2` 竖排候选窗）**：分别使用构建期合成的 `candidate-v1.png`（`136 × 164`，纵向 `0,108,48`）与 `candidate-v2.png`（`72 × 124`，纵向 `0,68,48`），左上竖排按 `浅 - 深 - 深` 放置 3 枚轻微不同旋转与横坐标的蝴蝶结，左下放置带星长缎带深色结。
  - **紧凑翻页与去菜单**：四模式（`H1` / `V1` / `H2` / `V2`）均启用自绘 `14 × 16` 四态翻页箭头（`pageup` / `pagedown`）锚定于纸面右下角，替代原生翻页/展开/分隔线/三横线菜单四件套，消除竖排底部多余占行并优化合窗双行间距。
  - **同步角色**：`H1` / `V1` 经 `flash0`、`H2` / `V2` 拼音窗经 `comp_flash0` 在右下角锚定同步候选角色（`100 × 102`），分窗口候选窗不挂角色。

---

## 目录结构

| 路径 | 用途 |
| :--- | :--- |
| `skin/` | 皮肤运行源码（`skin.ini`、`status_html/`、`candidate_html/`） |
| `art/` | 角色 23 帧源图与母版、候选框 v0.5 共用底图与分层、装饰件及分窗口预备素材（详见 [art/README.md](art/README.md)） |
| `tools/` | 顶层入口（`build` / `stage` / `serve` / `install`）、内部构建库（`tools/lib/`）与浏览器验收套件（`tools/checks/`） |
| `preview/` | 本地开发预览台页面 |
| `tests/` | Node 单元测试 |
| `docs/` | [皮肤架构与扩展开发指南](docs/architecture.md) |

---

## 实机验证边界

自动化测试与浏览器模拟覆盖协议、状态机、裁剪边界、控件遮挡与主从同步；以下项目仍需在真实 Windows 搜狗输入法宿主机上目测核对：
- 全半角 / 简繁切换后的原生宿主回报状态
- 高 DPI / 多屏缩放下的状态栏贴边与候选文字基线
- 极短与九项长候选、竖排多行及翻页箭头避让
- 分窗口（`H2` / `V2`）的 `comp_flash0` 拼音侧角色挂载与高 DPI 下的对齐表现

---

## 许可说明

代码采用 MIT 许可（见 [LICENSE](LICENSE)）；角色形象与美术素材不自动纳入代码许可。
