# 搜狗宿主已知行为、限制与边界

本文记录开发与调研过程中确认的宿主侧行为、非运行时接口边界以及仍需实机复核的限制项，避免后续重复排查或误改皮肤代码。

---

## 1. 切换窗口时状态栏整体闪烁

**现象（2026-12-04 实机观察）**：在不同应用窗口间切换焦点时，状态栏角色与控制按钮会整体消失一下再重新出现。

**排查与对照结论**：
1. H5 皮肤页面在 `statushide`、`blur` 或暂停时并未设置 `display: none` 或 `opacity: 0`。
2. 核对 `SGRender` 日志：CEF 实例仅在初始化等少数时间点创建，后续切换至 QQ / Chrome / Excel 时应用侧的 `t_flashStubImpl::CreateControl` 并未对应新的 CEF/renderer 创建，因此“每次切窗都重建 H5 页面”不成立。
3. **纯原生静态对照验证**：制作同尺寸、无 HTML/脚本的纯原生静态诊断包实机测试，**原生静态皮肤与 H5 动态皮肤出现完全相同的切窗整体闪烁**。
4. **结论**：该现象属于搜狗原生状态栏 / Windows 输入上下文交接层面的共有行为，并非 H5 动画换帧、预载或暂停逻辑引起。

**开发约束**：
- **不要**在透明动画下方硬铺常驻 `idle` 底图来试图掩盖闪烁（会导致透明帧重影）。
- **不要**无证据地反复发送 `fi_flash_init` 或随意调整其调用时机。

---

## 2. 窗口尺寸、动态缩放与高 DPI 预览图限制

- `fi_window_size` 官方文档仅说明用于 `popup`，**不能**假定可用于状态栏运行时动态缩窗。
- 状态栏如需支持不同角色尺寸或弹出设置面板，应在 `skin.ini` 中将宿主窗口尺寸固定为能容纳最大形态/面板的几何尺寸，在页面内部完成缩放与透明区域命中管理。
- **`flash*_preview` 在高 DPI 下的“只缩不放 + 居中”行为**（`UIPlugin.dll` `16.10.0.5813` 逆向实证）：
  - 切换横竖排（`H1` ↔ `V1`）或冷启动新建 H5 层时，在 `SGRender.exe` 尚未产出首帧截图（`m_pFlash->GetSnapShot()` 返回 `false`）期间，`t_wndFlashSubImpl::Paint`（`0x102ae710`）回退调用 `DrawPreview`（`0x102adf10`）绘制 `flash*_preview`。
  - `DrawPreview`（`0x102ae182..0x102ae23d`）计算缩放比时固定使用 `scale = min(1.0, dstW / imgW, dstH / imgH)`（仅在 `dst <= img` 时等比缩小，`dst > img` 时钳位在 `1.0`），并将绘制结果居中在物理目标矩形 `dstRect` 内。
  - 若 `flash*_preview` 仅按 1× 逻辑像素导出（如 `100 × 102`），在 150% DPI（`dstRect = 150 × 153`）下首帧预览会按 `100 × 102` 居中缩小显示，待 CEF 加载完成切回真渲染画面时再突然变大。
  - **对策**：`m_previewImg` 仅用于回退绘制而不参与窗口布局测量（窗口尺寸由 `flash*_width` / `flash*_height` 决定）；所有 `flash*_preview` 应保持精确纵横比并按 **3× 分辨率**导出（如 `300 × 306`、`552 × 504`），从而在 100%–300% DPI 下均命中等比缩小路径、无跳变且清晰贴齐。

---

## 3. 商城管理桥边界（与皮肤运行时无关）

静态分析搜狗 PC 皮肤商城前端（`pcskin.sginput.qq.com`）确认：

- 商城网页通过 `window.cefQuery` 发送 `{ funcName, param }` 管理皮肤生命周期：
  - `ime.skin.checkH5` →（必要时）`ime.skin.downH5Render` → `ime.skin.applySkin`
  - 持续监听事件：`__event.register.skinchange`、`__event.register.renderState`、`__event.register.skinthumbready`
- **关键区分**：这些接口仅属于商城壳的管理桥，**不是**皮肤内部的按键/状态动画接口。
- **普通浏览器 Mock 陷阱**：商城脚本在无 `window.cefQuery` 时会自动注入 mock，并让 `applySkin` 直接返回 `{ state: true }`；不能据此判断真实启用成功。

---

## 4. 需在宿主机实测复核的边界清单

以下行为在静态分析与浏览器模拟中无法 100% 封闭，每次涉及交互或布局改动时需在真实搜狗客户端上抽查：

- `ImeKey` 实际递送的完整键名集合，以及不同应用/权限窗口下的按键到达率。
- 连续输入、部分上屏、删空、鼠标选字、联想候选与隐藏候选 UI 时的 `comp` / `output` / `compshow` 真实事件序列。
- `fi_btn_click` 触发全半角、简繁切换后的原生状态回报值。
- 高 DPI / 多显示器缩放下的状态栏贴边、候选框文字基线、最短/九项长候选及翻页箭头避让。
- 搜狗客户端大版本升级后（如 16.10 → 16.11+）对 `H5DevEnable`、CEF 桥及渲染行为的潜在变化。
