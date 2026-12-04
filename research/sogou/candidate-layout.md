# 搜狗 PC 候选框布局、拉伸平铺与角色锚点参数

本文汇总搜狗 Windows 皮肤候选框的布局模式、底图缩放模式实证（拉伸 vs 平铺）、文字留白与 H5 角色锚点参数。

---

## 1. 四种候选窗口模式

| INI 节名 | 含义 | H5 层字段前缀 |
| :--- | :--- | :--- |
| `[Scheme_H1]` | 横排合窗口（拼音与候选在同一底图） | `flash*`（如 `flash_cnt`、`flash0`） |
| `[Scheme_H2]` | 横排分窗口（拼音与候选分开） | 拼音窗 `comp_flash*`；候选窗 `cand_flash*`（经 `UIPlugin.dll` `0x102a70a0` 实证） |
| `[Scheme_V1]` | 竖排合窗口 | `flash*` |
| `[Scheme_V2]` | 竖排分窗口 | 拼音窗 `comp_flash*`；候选窗 `cand_flash*` |

---

## 2. 底图缩放模式（`layout_horizontal` / `layout_vertical`）

配置格式为三元组：`mode, startFixed, endFixed`

- 后两位分别为 **左/右固定带宽度**（横向）或 **上/下固定带高度**（纵向），中间区域随候选内容宽/高动态扩展。
- **模式 `0`（中段拉伸）**：
  - 实证来源：样本 `637733` `Scheme_H1`（底图 400×160，`layout_horizontal=0,155,233`，官方合成预览 472×160）。
  - 左侧 155px 保持原坐标，右侧 233px 整体右移 72px，中间 12px 区域扩展为 84px。适合纯色或低频纹理背景。
- **模式 `1`（中段周期平铺）**：
  - 实证来源：样本 `638534` `Scheme_H1`（底图 `skin1.png` 450×163，`layout_horizontal=1,202,233`，官方合成预览 `comp_638534.png` 472×163）。
  - 源中段 `x=[202, 217)`（宽 15px），输出中段 `x=[202, 239)`（宽 37px）。
  - 对两种预测（按 `mod 15` 周期平铺 vs 最近邻拉伸）存在像素差异且完全不透明的 **541 个区分点**逐一核对：**周期平铺匹配 541/541，拉伸匹配 0/541**。
  - 结论：模式 `1` 在横向扩展时以源中段宽度为周期进行无缝平铺（例如活页本的 16px 螺旋线圈）。

---

## 3. 文字边距（`pinyin_marge` / `zhongwen_marge`）与字体设置

格式为四元组：`上, 下, 左, 右`

- 第三、四位分别设置左侧和右侧留白；当右侧放置固定宽度角色或自绘翻页按钮时，需在第四位预留足够的文字避让空间，避免长候选或翻页箭头与角色重叠。
- 竖排合并（`V1`）候选框增高时，纵向保持中段拉伸（`layout_vertical=0, topFixed, bottomFixed`）可保护顶部装饰与底部边缘不变形。
- **双行合窗纵向堆叠公式**（`UIPlugin.dll` `16.10.0.5813` 实证）：
  - 拼音行起点 `y = pinyin_marge.top`，高 `H_pinyin`；
  - 候选行起点 `y = pinyin_marge.top + H_pinyin + pinyin_marge.bottom + zhongwen_marge.top`；
  - 因此合窗中两行的真实间距等于 `pinyin_marge.bottom + zhongwen_marge.top`。若两者均为 `0`，拼音光标会与首行候选紧贴；适当提高 `pinyin_marge.bottom`（如 `5`–`6px`）并等量减小 `pinyin_marge.top` 可在不撑高总窗体的前提下拉开行距。
- **字体解析与外观覆盖**（`UIPlugin.dll` `0x102a6b70`、`0x100f74d0`）：
  - `[Display]` 解析 `font_size`、`font_ch`、`font_en`、`use_gdip`（引擎本身不读取 `LargeFontSupport` 键）；
  - 当用户在搜狗「属性设置 → 外观」中开启自定义字体或字号时，引擎通过 `IgnoreSkinFontSetting` / `IgnoreSkinFontSizeSetting` 覆盖皮肤字体与字号，文字高度按实际字体重算。

---

## 4. 候选框锚点定位元组（`*_align`）与内置翻页/菜单按钮接管

官方教程说明：可先用同尺寸 `custom` 图片定位，确认坐标后保留位置参数并将 `custom` 改为 `flash`，再补齐 `flash*_html=1`、宽高与静态预览图。

以下两组 10 位锚点元组已通过官方皮肤 `638534`、`638535` 的 472×163 合成预览像素采样（每 4px 采样）和 `637733` 的 V1/V2 H5 配置实证：

| 对齐效果 | 锚点元组 | 像素匹配 / 静态分析实证 |
| :--- | :--- | :--- |
| **精确贴合右下角** | `0,0,0,0,0,2,0,2,5,0` | `638534` 590/590、`638535` 510/510 匹配于 `(332, 23)`（140×140 图）；`637733` 的 `V1` `flash0_align` 与 `V2` `cand_flash0_align` 均采用此值 |
| **精确贴合左下角** | `0,0,0,0,0,2,1,0,5,0` | `638534` 194/194、`638535` 180/180 匹配于 `(0, 63)`（100×100 图） |
| **右下内缩定位** | `0,B,0,R,0,2,0,2,5,0` | 经 `UIPlugin.dll` `Calc1D`（`0x1015f110..0x1015f240`）实证：正数向窗口内侧收缩，右边缘 `W - R`、底边缘 `H - B`（常用于将自绘翻页按钮精确定位于纸面右下角） |
| **中心格四边铺满** | `0,0,0,0,1,2,1,2,5,0` | 经 `UIPlugin.dll` `SkinAlignEx::Load`（`0x102a8890`）、`0x10182b20`、`0x101b1ad0` / `0x101b1da0` 与 `Calc1D`（`0x1015f110`）实证：前 4 位为上/下/左/右偏移，第 5–6 位为上/下锚定（`1` 顶、`2` 底），第 7–8 位为左/右锚定（`1` 左、`2` 右），**第 9 位为 3×3 九宫格槽位编号 `1..9`**（`5` 为中心主窗口格 `(row=1, col=1)`；填 `1..4`/`6..9` 会撑开外围行/列导致窗口出现大块空白），第 10 位为挂接层分组（窗口自身需为 `0`）。另注意 `0x1015e350` 测量主窗口格时会取所有子控件 `width`/`height` 的最大值作为窗口最小尺寸，铺满装饰层的 `*_width`/`*_height` 不得大于底图最小宽高 |

### 4.1 内置翻页 / 展开 / 分隔线 / 三横线菜单按钮与皮肤接管机制（`16.10.0.5813` 实证）

- **内置四件套共享单一可见开关**：`t_wndCandString::Create`（`0x101c5cc5..0x101c60e0`）内置创建四个子控件：`child[51]` `t_wndCandTurnPage`（`◄ ►`）、`child[52]` 多行展开按钮（`[▼]`）、`child[53]` `IDR_SEPARATOR_CANDEX`（`|`，`1×20`，左右边距各 `6px`）、`child[54]` `IDR_RIGHTMENU_CANDEX`（`≡`，`20×20`，左右边距各 `6px`）。四者统一受 `m_candString + 0x2b8` 单一开关控制（`0x101c3eed`、`0x101c47d0..0x101c48ef`、`0x101c5755..0x101c58a9`）；`t_wndCandRightMenuItem::Paint`（`0x1020e550`）与命中测试（`0x1020e9c0`）只读自身 `+0x1bc`，不存在仅隐藏三横线 `≡` 而保留原生翻页控件的独立 INI 键。
- **横竖排换行差异**：横排模式下引擎将这组内置控件设为行内右对齐（`+0x36c = 3`，`0x1017a2a7..0x1017a37e`）；竖排模式下将 `child[51]` 设为左对齐换行（`+0x36c = 1`，`0x1017a417`），使竖排底部额外占出两整行空间。
- **通过声明自绘 `pageup` 接管并整体隐藏内置四件套**：
  - 合窗 `t_wndComp`（`0x1016f674` 查 `Scheme_H1`、`0x1016f697` 查 `Scheme_V1`）与分窗候选窗 `t_wndCand`（`0x10179ffb..0x1017a051` 查 `Scheme_H2`/`Scheme_V2`）均调用 `SkinHasButton(..., BTN_PAGEUP /*8*/)`（`0x10189780`）。
  - 只要对应节中声明了 `pageup` 且 `*_display=1`（`0x1018a126..0x1018a215`），内置四件套总开关即置为 `0`（全部隐藏）；皮肤只需按需声明 `pageup` 与 `pagedown`、不配置 `rightmenu`/`separator`，即可在四模式下彻底移除 `≡` 与 `|` 并消除竖排底部多余占行。
- **INI 键名前缀与多子态贴图语法**（`0x102a70b2..0x102a7161`、`0x102a65f0`、`0x102a8c50..0x102a8f60`、`0x1099df00`、`0x10188150`）：
  - **前缀**：合窗 `[Scheme_H1]` / `[Scheme_V1]` 无前缀（`pageup_*`、`pagedown_*`）；分窗 `[Scheme_H2]` / `[Scheme_V2]` 候选窗前缀为 `cand_`（`cand_pageup_*`、`cand_pagedown_*`）。
  - **态图键名**：常态图**无后缀**（`pageup=` / `cand_pageup=`），悬停为 `*_hover=`，按下为 `*_down=`。
  - **双子态逗号语法**：`pageup` 与 `pagedown` 各支持两个子态（`0 = 可翻页`、`1 = 不可翻页灰态`），使用英文逗号分隔：`pageup=pageup-on.png,pageup-off.png`。

> 注：不同 DPI 缩放下的实际贴边、最短/九项长候选、翻页按钮位置以及双向拉伸层的实时 CEF 视口缩放仍需在搜狗宿主机上实测确认。

---

## 5. 最小可用配置参考（合并窗口 H1/V1）

```ini
[Scheme_H1]
pic=candidate-shared.png
layout_horizontal=1,40,80
layout_vertical=0,92,28
pinyin_marge=60,0,24,112
zhongwen_marge=0,28,24,112
flash_cnt=1
flash0=candidate_html
flash0_html=1
flash0_preview=candidate-preview.png
flash0_display=1
flash0_align=0,0,0,0,0,2,0,2,5,0
flash0_width=100
flash0_height=102
flash0_cursor=0
flash0_drag=0
```
