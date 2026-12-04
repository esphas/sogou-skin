# 搜狗 Windows H5 皮肤架构与 SDK 协议

本文汇总 Windows 搜狗输入法 H5 皮肤的封装结构、`skin.ini` 挂载方式、`SGRender` 宿主事件机制及官方 `SGSkinJSBridge` 接口实证结论。

---

## 1. 皮肤包封装格式（`.ssf`）

搜狗 PC 皮肤存在两种常见 `.ssf` 封装：

1. **经典 ZIP 容器（本地开发与自制皮肤使用）**
   - 标准无加密 ZIP 归档，内含 `skin.ini`、图片与 H5 目录；可直接通过注册的搜狗安装器本地导入。
   - `skin.ini` 需使用 **UTF-16LE（带 BOM）+ CRLF 换行**。
   - 本工作区构建工具（`scripts/lib/archive.mjs`）生成确定性无压缩 ZIP `.ssf`。

2. **现代商城加密容器（官方线上免费/付费 H5 样本）**
   - 头部并非 ZIP，而是 `Skin`（ASCII）+ `uint32LE(3)`。
   - 封装链路：`Skin + uint32LE(3)` → AES-256-CBC → `uint32LE(解压长度) + zlib` → 文件偏移表 → UTF-16LE 文件名与内容。

---

## 2. `skin.ini` 挂载 H5 页面

`skin.ini` 沿用旧版 `flash` 字段命名，通过 `*_html=1` 声明该图层为 H5 页面而非 SWF：

### 状态栏（`[StatusBar]`）
```ini
[StatusBar]
pic=empty.png
flash_cnt=1
flash0=status_html
flash0_html=1
flash0_preview=status.png
flash0_display=1
flash0_pos=0,0
flash0_width=184
flash0_height=168
flash0_cursor=1
flash0_drag=0
```

### 候选窗口（`[Scheme_H1]` / `[Scheme_V1]` / `[Scheme_H2]` / `[Scheme_V2]`）
- **合并窗口（`Scheme_H1`、`Scheme_V1`）**：使用 `flash_cnt`、`flash0`、`flash0_html=1`、`flash0_align`、`flash0_width`、`flash0_height`、`flash0_preview` 等字段。
- **分窗口（`Scheme_H2`、`Scheme_V2`）**：挂载在候选窗口的 H5 层使用 `cand_flash` 前缀（如 `cand_flash_cnt`、`cand_flash0`、`cand_flash0_html=1`、`cand_flash0_align`）。
- 支持挂载多个独立 H5 层（例如样本 `637733` 同时挂载 `flash0=input_html` 与 `flash1=cat_html`）。
- 挂载目录以 `/index.html` 作为页面入口。

---

## 3. 宿主运行时机制（`SGRender.exe` 1.1.0.2778）

静态分析 `SGRender.exe` 确认的核心运行时事实：

- **宿主注入对象**：
  - `window.__ssrMeta__ = { apiVersion: <int>, ssrUrl: "<url>" }`（虚拟资源域可见 `https://file.ssr/`、`https://page.ssr/`）
  - `window.external.FsCommand(command, payload)`（页面向宿主发命令）
  - `window.cefQuery`（部分异步信息查询使用）
- **宿主调用页面 JS 的路径**：
  - `t_cefControlBase::CallJsFunction`（VA `0x472240`）将单参数调用拼接为 `functionName('payload');` 或 `functionName('');`。
  - 函数内对以下事件/状态组合存在专门识别表：
    - `ImeStatusInit`
    - `ImeKey`
    - `ImeStatusChange` 搭配 `statusshow` / `statushide` / `compshow` / `comphide`
  - 另存在双参数回调路径（如 `ImeStringChange(type, value)`、`ImeSetKeyValue(key, value)`）。
- **动画与声音启停控制**：
  - VA `0x466190` 存在成对控制调用：`ImeControlResumeAnimate` / `ImeControlResumeSound` 与 `ImeControlStopAnimate` / `ImeControlStopSound`（传空载荷）。
  - **注意**：官方随包 `sgskin_jsbridge.js` 未实现这四个全局回调；若皮肤需要响应宿主动画暂停/恢复，须自行在 `window` 上实现对应函数。

---

## 4. `SGSkinJSBridge` 协议与事件机制

四款官方样本随包的 `sgskin_jsbridge.js` 完全一致。初始化前会检查 `window.__ssrMeta__` 与 `window.external.FsCommand` 是否同时存在，缺失时直接返回（普通浏览器直接打开页面不会建立完整桥）。

### 4.1 初始化订阅命令

SDK 初始化时依次发送：
- `FsCommand('fi_add_ime_observer', name)`，共 7 项：
  - `Status`、`Input`、`Output`、`Key,,`（精确原文，带两个尾随逗号）、`StatusVisible`、`CompVisible`、`InputStatistics`
- `FsCommand('fi_flash_init', '')`
- `FsCommand('fi_register_func', 'ImeTriggerGlobalEvent')`

### 4.2 输入事件与回调

| 宿主回调 / SDK 方法 | 参数格式与实证行为 | 边界与注意事项 |
| :--- | :--- | :--- |
| `ImeKey(param)` → `setRawKeyListener(cb)` | 宿主传 `"type,key"` 单字符串，SDK 按逗号拆分调用 `cb(type, key)`。`type` 为 `Down` / `Up` / `Continue`；`key` 为键名字符串（样本实证含 `Space`、`M`）。 | 仅单回调（后注册覆盖前注册）；SDK 未提供完整键名表，也未声明 `Continue` 重复阈值。 |
| `ImeStringChange(type, value)` → `setInputStringListener(cb)` | 双参数原样透传。`SogouPY.ime` 静态实证的 4 个小写 `type`：`comp`（当前组合串）、`compread`（组合串读音）、`firstcand`（首选候选）、`output`（上屏结果串）。 | **关键时序结论见 4.3 节**：`output` 不能充当对 `comp` 的无条件清零。 |
| `ImeStatusInit(status)` / `ImeStatusChange(status)` → `setStatusChangeListener(cb)` | 过滤空串后转小写并送入同一回调。实证值含 `cn`/`en`/`a`、`full`/`half`、`jian`/`fan`、`statusshow`/`statushide`/`compshow`/`comphide`。 | 无法仅凭回调参数区分来自 `Init`（初始化/切焦点）还是 `Change`。 |

### 4.3 未上屏组合状态与事件顺序（关键结论）

基于 `SogouPY.ime`（16.10.0.6125）静态分析：

1. **字段相互独立**：`comp`（共享状态 `+0x250`）、`compread`（`+0x374`）、`firstcand`（`+0x12c`）和候选框显隐 `CompVisible`（`compshow`/`comphide`）分别由独立字段驱动。
2. **`output` 不可用于清零组合态**：原生函数 `0x100b7f40` 先更新并通知组合串与候选，随后在命中上屏路径再更新并通知 `output`；且字符串通知器在值未变化时跳过发送。`output` 不携带会话 ID，也不代表组合已彻底结束（例如部分上屏）。
3. **推荐皮肤状态策略**：
   - 仅保存布尔态 `hasComp`（收到 `type === 'comp'` 时按 `value` 是否非空更新）与 `compVisible`（仅由 `compshow`/`comphide` 更新），不缓存或转发任何输入文本内容。
   - 使用 `hasComp || compVisible` 判定输入/候选表现态；不依赖 `Enter`、`Space`、`Esc` 或 `output` 推断组合结束。

### 4.4 控制、配置、统计与跨页面同步

| 能力 | SDK 方法 | 底层协议与注意事项 |
| :--- | :--- | :--- |
| 触发输入法按钮 | `invokeImeButton(name)` | `FsCommand('fi_btn_click', name)`。常用按钮名：`cn`/`en`/`a`、`full`（全角）/`half`（半角）、`jian`/`fan`、`skinmanager` 等。注意：早期旧版 Flash 网页教程曾把 `full`/`half` 释义写反，应以 SDK 常量为准。 |
| 配置持久化 | `getConfigString(k, cb)` / `setConfigString(k, v)` / `clearConfigString(k)` / `clearAllConfigString()` | 键名仅允许 `[A-Za-z0-9_]+`。读写自动加 `this.` 前缀并对值执行 `encodeURIComponent`（`fi_get_var` / `fi_set_var` / `ImeSetKeyValue`）。注意官方 SDK 中 `clearConfigString` 直接发 `str_key` 未加 `this.`。 |
| 跨页面自定义事件 | `registerGlobalEvent(name, cb)` / `triggerGlobalEvent(name, obj)` | 给对象注入 `_ime_event_: name`，经 `JSON.stringify` → `encodeURIComponent` → `btoa` 编码后调用 `FsCommand('fi_call_func', 'ImeTriggerGlobalEvent,' + encoded)`。SDK 不回放历史状态，建议主从页面通过自定义握手或持续快照同步。 |
| 输入统计 | `getInputStatistic(cb)` | 发送 `fi_get_input_st`，回调 `ImeInputStatistic(data)` 返回对象含 `count_today`、`count_all`、`speed_current`、`speed_fastest`、`count_history`、`speed_history`。原始载荷非标准 JSON（官方 SDK 内部用 `eval` 解析）。 |
| 文件读写 | `getFileData(name, cb)` / `saveFileData(name, b64, cb)` | 文件名仅允许 `[A-Za-z0-9_.]+`；读取走 XHR `GET __ssrMeta__.ssrUrl + name`（要求 HTTP 200 返回 `Uint8Array`），写入走 `fi_save_file` / `ImeSaveFileData`。 |
| 其他接口 | `openWebUrl(url)` / `getImeHRV` / `getUserInfo` / `getSdkVer` | `openWebUrl` 仅允许 `http://` 或 `https://`；后三项走 `window.cefQuery`（`fe_get_hrv`、`fe_get_user_info`、`fe_get_sdk_version`）。 |

### 4.5 SDK 限制与官方样本实现模式

- **无内置动画引擎**：`SGSkinJSBridge` 只负责宿主通信，不提供帧动画/音频播放器。
- **回调管理简陋**：事件监听器均为单回调覆盖且无注销方法；全局事件数组只能累加无法移除；反序列化缺少 `try/catch`；自研皮肤宜封装更健壮的桥接层。
- **官方样本常见实现**：已解包的 4 款免费 H5 样本均以切换 APNG、DOM 显隐或 `new Audio()` 为主（并非所有 H5 皮肤都实现了逐键驱动动画）。
