# 安安美术素材说明（`skins/manosaba-anan/art/`）

本目录保存当前皮肤使用的开放源图、对应高清母版、可编辑分层及预备分窗口素材。构建流水线只读取运行图，不修改任何源素材。

---

## 1. 目录结构

| 路径 | 规格与用途 | 构建读取 |
| :--- | :--- | :---: |
| `production/frames/` | **23 张角色运行源帧**（`512 × 384`，RGBA8 非交错透明 PNG） | 是 |
| `production/masters/` | 对应 23 帧的 **3× 高清正式母版**（`1536 × 1152`） | 否 |
| `production/candidate/` | v0.5 横竖共用活页本底图、16×16 线圈及其 4× 母版 | 是 |
| `production/candidate/layers/` | v0.5 活页本 4× 独立透明分层（`01_cover`、`02_paper`、`03_bow_ribbon`） | 否 |
| `production/candidate/decor/` | 7 件模块化装饰件及 4× 母版（其中 `charm_moon` / `charm_star5` / `charm_sparkle4` 已接入动画） | 部分（3 件） |
| `production/candidate/split/` | H2 分窗口单行活页本预备素材、4× 母版/分层、`layout.json` 与独立预览页（**尚未接入运行皮肤**） | 否 |

---

## 2. 23 帧角色清单（`production/frames/`）

全部帧为 `512 × 384` RGBA8 透明 PNG，共享同一角色比例与腰部锚点；不可镜像左右关系。构建时按 `tools/lib/geometry.mjs` 固定裁剪（状态栏 `[112,40,408,368]`、候选窗 `[112,40,408,352]`），任意像素超出裁剪框均会触发构建报错。

| 编号 | 文件名 | 所属状态 | 说明 | 候选窗使用 |
| :--- | :--- | :--- | :--- | :---: |
| S00 | `status_idle.png` | `idle` | 自由态抱本常驻 | 否 |
| S01 | `status_blink_01.png` | `idle` | 抱本半闭眼 | 否 |
| S02 | `status_blink_02.png` | `idle` | 抱本闭眼 | 否 |
| SL00 | `status_sleepy_00.png` | `sleepy` | 长静置犯困 | 否 |
| SL01 | `status_sleepy_01.png` | `sleepy` | 闭眼小憩 | 否 |
| SH00 | `status_happy.png` | `happy` | 自由态悬停/点击高兴 | 否 |
| SO00 | `status_open_00.png` | `opening` / `closing` | 抱本与写字单帧过渡 | 是 |
| R00 | `rest_00.png` | `rest` | 持写字板等待（全套锚点基准） | 是 |
| R01 | `rest_01.png` | `rest` | 持板半闭眼 | 是 |
| R02 | `rest_02.png` | `rest` | 持板闭眼 | 是 |
| W00–W05 | `write_00.png` ～ `write_05.png` | `write` | 6 帧连续写字循环 | 是 |
| TE00–TE01 | `think_enter_00.png` ～ `01.png` | `think_enter` | 抬笔进入思考 | 是 |
| TH00–TH02 | `think_00.png` ～ `02.png` | `think` | 托笔思考循环 | 是 |
| TX00–TX01 | `think_exit_00.png` ～ `01.png` | `think_exit` | 落笔退出思考 | 是 |

---

## 3. 候选框 v0.5 紧凑活页本规格（`production/candidate/`）

- **运行底图**：`candidate_notebook_shared.png`（`136 × 128`，母版 `544 × 512`），仅含纸面、薄封面与左上固定蝴蝶结缎带（不含线圈、角色、文字）。
- **独立线圈**：`candidate_spiral_tile.png`（`16 × 16`，母版 `64 × 64`），构建时在内存叠加至 `x = 8, 24, 40`、`y = 42`。
- **切片坐标**（1× 运行像素，左/上闭区间、右/下开区间）：
  - 横向（`1,40,80`）：左固定 `[0,40)` | 16px 循环中段 `[40,56)` | 右固定 `[56,136)`
  - 纵向（`0,92,28`）：顶固定 `[0,92)` | 8px 均质拉伸带 `[92,100)` | 底固定 `[100,128)`
  - 纸面范围：`x=[12,64)`、`y=[52,108)`；封面范围：`x=[8,64)`、`y=[55,112)`；左侧蝴蝶结缎带约束在 `x=[2,23)`、`y=[38,90)` 内，不触边且不侵入纵向拉伸带。
- **可编辑分层（`layers/`，均为 `544 × 512` 4× 透明 PNG）**：`01_cover.png`（硬壳封面）、`02_paper.png`（纸面与叠页线）、`03_bow_ribbon.png`（左上蝴蝶结与短缎带）。
- **分窗口预备素材（`split/`）**：包含单行拼音底图（`pinyin_single.png` `136 × 128`）与单行候选底图（`candidate_single.png` `72 × 64`）及其 4× 母版、分层、装饰和参数表 `layout.json`。详见 `production/candidate/split/README.txt`。
