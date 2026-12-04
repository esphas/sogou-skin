# 安安皮肤架构与扩展开发指南（v1.0）

本文档说明 `manosaba-anan` 的运行时模块划分、几何裁剪规格、动画参数配置、状态栏控件协议与候选框合成机制。

---

## 1. 模块职责

| 文件 | 职责 |
| :--- | :--- |
| `skin/status_html/scenes.js` | **主要配置入口**：帧清单、动作片段与时长、随机眨眼/思考范围、书写变速与前后景装饰配置 |
| `skin/status_html/animation.js` | 片段相位推进、可播种随机眨眼、输入节奏变速与装饰淡入淡出/运动轨道 |
| `skin/status_html/state.js` | 自由态 / 输入态所有权、按键过滤、思考与等待交替、输入抢占与暂停冻结 |
| `skin/status_html/renderer.js` | 角色与前后景装饰的 DOM 渲染及预载（主从页面共用） |
| `skin/status_html/controls.js` | 中英/全半/简繁模式状态回报、5 项 UI 设置持久化与更多面板交互 |
| `skin/status_html/bridge.js` | 搜狗宿主 `FsCommand` / 回调封装、组合态追踪与主从广播 |
| `skin/status_html/hit.js` | 基于逐帧 Alpha 通道的透明像素穿透与遮挡命中检测（阈值 `32/255`） |
| `skin/status_html/app.js` | 状态栏主时钟（约 30fps / 33ms 上限）、事件调度与快照广播 |
| `skin/candidate_html/follower.js` | 候选窗同步角色（无独立时钟，直接渲染主角色广播快照） |
| `tools/lib/geometry.mjs` | 源图边界校验、固定用途裁剪及运行时 `geometry.js` 生成 |
| `tools/lib/buttons.mjs` | 240×240 按钮圆底与 8 枚字形母版的安全区校验、Alpha 合成与 60×60 下采样 |
| `tools/lib/candidate.mjs` | 三档活页本底图合成、14×16 四态翻页箭头与 3× 高 DPI 角色预览图生成 |
| `tools/lib/assets.mjs` | 透明占位图 `empty.png` 与轻量光栅绘制器 `picture()` |
| `tools/lib/resources.mjs` | 统一资源收集、UTF-16LE `skin.ini` 编码与派生资源生成（供 `build`、`stage`、`serve` 共用） |
| `tools/checks/` | CDP 浏览器端到端验收脚本（`harness.mjs` 公共夹具 + `main` / `controls` / `controls-pointer` / `startup`） |

> 所有 `skin/` 下脚本保持普通脚本写法（无 ES Module 依赖），以兼容搜狗旧版 CEF 环境。

---

## 2. 素材边界与运行几何（`tools/lib/geometry.mjs`）

源帧固定存放于 `art/production/frames/`（23 张 `512 × 384` RGBA8 非交错透明 PNG）。构建与本地预览服务均按以下固定裁剪框读取，不修改原图：

| 用途 | 源裁剪坐标 `[left, top, right, bottom)` | 运行帧尺寸 | 缩放比例 | 画面显示尺寸 | 宿主窗口尺寸 |
| :--- | :--- | :--- | ---: | :--- | :--- |
| 状态栏 (`status`) | `[112, 40, 408, 368]` | `296 × 328` | `0.5` | `148 × 164` | `184 × 168` |
| 候选窗 (`candidate`) | `[112, 40, 408, 352]` | `296 × 312` | `0.3125` | `92.5 × 97.5` | `100 × 102`（右下锚定） |

- 同一用途内所有帧采用完全相同的裁剪偏移，避免切帧抖动。
- `cropFrame()` 会扫描裁剪框外全部像素；只要存在 `alpha > 0` 即抛出构建错误，绝不静默裁边。
- 候选窗仅打包输入态所需的 17 帧（`rest_*`、`write_*`、`think_*`、`status_open_00.png`）。

---

## 3. 动画与节奏配置（`skin/status_html/scenes.js`）

### 3.1 随机眨眼
- `blink.gap`：完整眨眼结束后的随机等待区间，默认 `[3000, 6500]` ms。
- `blink.durations`：三段闭合/闭眼/睁开时长，默认 `[70, 100, 70]` ms。
- 自由常态、普通持笔等待及书写共享眨眼调度；传入 `SkinState.create({ seed })` 可复现随机序列。

### 3.2 思考与等待交替
- 片段：`clips.think_enter` / `clips.think` / `clips.think_exit`。
- `timing.thinkDelay`：组合输入停键后首次进入思考的延迟，默认 `5000` ms。
- `timing.thinkCycles`：思考主体循环次数的随机整数闭区间，默认 `[2, 4]`。
- `timing.waitAgain`：退出思考后回到持笔等待的随机时长，默认 `[4000, 8000]` ms。
- 组合输入持续期间在等待与思考间交替，不会合本进入自由态休息；新有效按键最长经 `180ms` 退出片段抢占回写字，重复按键不重置退出进度。

### 3.3 书写变速
- `writing.initial / min / max`：默认 `110 / 60 / 180` ms。
- `writing.smoothing`：默认 `0.25`；`resetAfter` 默认 `1500` ms。
- 仅有效写字键（含 `Backspace`、`Enter`、`Shift + 字母`）计入节奏；变速前先累计已有相位，避免重头跳帧。

### 3.4 前后景装饰（`effects`）
- 复用 `art/production/candidate/decor/` 中的 3 张 32×32 RGBA8 装饰图（`charm_star5.png`、`charm_moon.png`、`charm_sparkle4.png`）。
- 每个装饰实例字段：`id`（稳定唯一）、`asset`、`layer`（`front` / `back`）、`x` / `y`（相对场景 `0–1`）、`size`（状态栏像素，候选按比例缩放）、`opacity` / `rotation`、`dx` / `dy` / `turn`、`period`。
- 状态切换默认 `250ms` 连续淡出，快速经过中间态不会透明度跳变；协议上限为 6 个同时显示的装饰实例。

### 3.5 主从同步与挂起恢复
- 仅状态栏持有主时钟，通过 `ImeTriggerGlobalEvent` 向 `candidate_html` 广播当前帧名与装饰快照。
- 宿主隐藏/挂起暂停时钟并同时冻结角色帧与装饰；长时间挂起恢复时先完整推进过期状态再响应新事件。
- 运行时始终播放动画，不读取旧动画开关或系统 `prefers-reduced-motion`；状态机内部的 `reduced` 参数仅保留用于静态代表帧与单元测试。

---

## 4. 状态栏控件与鼠标交互（`skin/status_html/controls.js`）

- **布局层级**：四个奶白底、薰衣草边框圆形按钮位于角色图层后方，左上/右上/左下/右下依次为：中英（`language`）、全半（`width-mode`）、简繁（`script-mode`）、更多（`more`）。`tools/lib/buttons.mjs` 只读读取 `art/production/buttons/masters/` 的共用底图与八个 240×240 字形母版，校验透明安全区后合成、4× 下采样为 `assets/button-{cn,en,a,half,full,jian,fan,more}.png`（60×60）。构建与预览使用同一生成器；修改母版后需重启预览服务。CSS 根据 `data-state` 选图，原文字保留供辅助技术读取，悬停/按下沿用亮度滤镜。
- **逐帧 Alpha 遮挡**：仅按钮未被角色不透明像素覆盖的露出区域响应按钮点击；被角色不透明像素覆盖的点击会被拦截，不再穿透触发身后按钮。
- **原生模式回报**：
  - 点击按钮仅经 `fi_btn_click` 发送目标命令（`cn` / `en` / `full` / `half` / `jian` / `fan`），UI 显示严格等待宿主 `ImeStatusInit` / `ImeStatusChange` 回报更新。
  - 收到大写锁定状态 `a` 时中英按钮显示 `A`。
- **5 项持久化设置**（经 `fi_set_var` / `fi_get_var` 读写，键名前缀 `ui_`）：
  - `size`：`large`（默认 148×164）或 `small`（角色与按钮同步缩放至 80%，宿主窗口保持 184×168 容纳设置面板）。
  - `hide_language`（默认 `false`）与 `hide_width` / `hide_script` / `hide_more`（默认 `true`）：启用后悬浮在角色不透明区域/按钮或打开面板时立即淡入显现，鼠标离开或关闭面板后延迟 `1000ms` 再淡出隐藏（延迟期间重新移入会取消隐藏）。
  - 已保存的异步读取不会覆盖用户刚刚修改的新值；旧配置项 `ui_animations` 已废弃，既不读取也不写入。
- **纯鼠标交互约束**：全部按钮 `tabIndex = -1`、无自动聚焦、无焦点轮廓/阴影、不拦截 `Tab` 或 `Escape`；点击关闭按钮、更多按钮、面板外区域或窗口失焦时关闭面板。

---

## 5. 候选框背景合成与三档蝴蝶结配置（`tools/lib/candidate.mjs`）

所有候选框底图均为零 H5 纯静态 PNG，左侧蝴蝶结按框体高度分三档布置（在构建期基于 `art/production/candidate/` 的 4× 透明源图层内存合成并高精度下采样至 1×，不修改源图）：

- **档位 1（较矮 / 单行：左上角带星长缎带深色结）**：直接复用 `art/production/candidate/split/` 正式单行底图：
  - `pinyin-single.png`（`136 × 128`，用于 `Scheme_H2` / `Scheme_V2` 拼音窗）：`pinyin_layout_horizontal=1,40,80`、`pinyin_layout_vertical=0,96,28`、`pinyin_marge=84,24,24,112`，经 `comp_flash0=candidate_html` 挂载右下同步角色（`100 × 102`，`0,0,0,0,0,2,0,2,5,0`）。
  - `candidate-single.png`（`72 × 64`，用于 `Scheme_H2` 横排候选窗）：`zhongwen_layout_horizontal=1,40,16`、`zhongwen_layout_vertical=0,32,28`、`zhongwen_marge=20,24,24,48`，不挂角色。
- **档位 2（高度适中 / 双行：左上浅色结 + 左下缎带结）**：
  - `candidate-h1.png`（`136 × 128`，用于 `Scheme_H1` 横排合窗）：左上角 1 枚浅色结（`bow_white`），左下角 1 枚带星长缎带深色结（`bow_navy_star`，长缎带自然垂出封面底沿进入底部 16px 透明留白区，零裁边）。
  - 切片：`layout_horizontal=1,40,80`、`layout_vertical=0,86,36`（`y=[86,92)` 6px 均质拉伸带）；文字边距：`pinyin_marge=56,5,24,112`、`zhongwen_marge=0,27,24,138`；`flash0=candidate_html` 挂载右下同步角色。
- **档位 3（较高 / 竖排多行：左上竖排 `浅 - 深 - 深` 3 枚微错位结 + 左下缎带结）**：
  - `candidate-v1.png`（`136 × 164`，用于 `Scheme_V1` 竖排合窗）：`layout_horizontal=1,40,80`、`layout_vertical=0,108,48`（`y=[108,116)` 8px 均质拉伸带）；文字边距：`pinyin_marge=58,6,24,112`、`zhongwen_marge=0,28,24,138`；左上按 `浅 - 深 - 深` 排布三枚轻微不同角度与横坐标的蝴蝶结（`bow_white` + `bow_polka` × 2），左下放 `bow_navy_star` 缎带结；`flash0=candidate_html` 挂载右下同步角色。
  - `candidate-v2.png`（`72 × 124`，用于 `Scheme_V2` 竖排候选窗）：`zhongwen_layout_horizontal=1,40,16`、`zhongwen_layout_vertical=0,68,48`（`y=[68,76)` 8px 均质拉伸带）、`zhongwen_marge=20,24,24,48`；同款左上 `浅 - 深 - 深` + 左下缎带结，右端完整收边、不挂角色。
- **紧凑自绘翻页箭头（`composePagerAssets()`）**：构建期以 4× 超采样生成 8 张 `14 × 16` RGBA PNG（`pageup-{on,hover,down,off}.png` 与 `pagedown-{on,hover,down,off}.png`），通过 `pageup_*`/`pagedown_*`（合窗）与 `cand_pageup_*`/`cand_pagedown_*`（分窗）锚定于纸面右下角，同时接管并隐藏原生翻页、展开、分隔线与三横线菜单四件套。
- **3× 高 DPI 静态回退预览（`rolePreview()`）**：`candidate-preview.png`（`300 × 306`）与 `status.png`（`552 × 504`）均按 3× 生成，规避搜狗 `UIPlugin.dll` `DrawPreview` 只缩不放导致的 125%–300% DPI 首次展开角色偏小问题。
