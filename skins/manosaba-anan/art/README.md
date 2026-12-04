# 安安美术素材说明（`skins/manosaba-anan/art/`）

本目录保存当前皮肤使用的开放源图、对应高清母版、可编辑分层及预备分窗口素材。构建流水线只读读取运行图及指定分层母版，不修改任何源素材。

---

## 1. 目录结构

| 路径 | 规格与用途 | 构建读取 |
| :--- | :--- | :---: |
| `production/buttons/masters/` | 9 张 **240×240** 透明母版（共用圆底 + 8 个字形），构建合成为八张 60×60 运行按钮 | 是 |
| `production/frames/` | **23 张角色运行源帧**（`512 × 384`，RGBA8 非交错透明 PNG） | 是 |
| `production/masters/` | 对应 23 帧的 **3× 高清正式母版**（`1536 × 1152`） | 否 |
| `production/candidate/candidate_spiral_tile_master.png` | 4× 独立螺旋线圈母版（`64 × 64`），用于构建期与活页本分层合成 | 是 |
| `production/candidate/layers/` | 活页本 4× 独立透明分层（`01_cover`、`02_paper`、`03_bow_ribbon`）；构建 `candidate-h1` / `candidate-v1` 时只读读取封面与纸面 | 部分（2 件） |
| `production/candidate/decor/` | 7 件模块化装饰件及 4× 母版（3 件星月用于角色动画，3 件 4× 蝴蝶结母版 `bow_white_master` / `bow_polka_master` / `bow_navy_star_master` 用于构建期三档框体合成） | 部分（6 件） |
| `production/candidate/split/` | H2 / V2 分窗口活页本运行图（`pinyin_single.png`、`candidate_single.png`）及其 4× 母版与分层（构建 `candidate-v2` 时只读读取 `candidate_single_cover/paper`） | 是 |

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
| SH00 | `status_happy.png` | `happy` | 自由态悬停高兴 | 否 |
| SO00 | `status_open_00.png` | `opening` / `closing` | 抱本与写字单帧过渡 | 是 |
| R00 | `rest_00.png` | `rest` | 持写字板等待（全套锚点基准） | 是 |
| R01 | `rest_01.png` | `rest` | 持板半闭眼 | 是 |
| R02 | `rest_02.png` | `rest` | 持板闭眼 | 是 |
| W00–W05 | `write_00.png` ～ `write_05.png` | `write` | 6 帧连续写字循环 | 是 |
| TE00–TE01 | `think_enter_00.png` ～ `01.png` | `think_enter` | 抬笔进入思考 | 是 |
| TH00–TH02 | `think_00.png` ～ `02.png` | `think` | 托笔思考循环 | 是 |
| TX00–TX01 | `think_exit_00.png` ～ `01.png` | `think_exit` | 落笔退出思考 | 是 |

---

## 3. 候选框活页本素材与三档合成规格（`production/candidate/`）

- **三档运行底图（构建期由 4× 分层与蝴蝶结母版无损合成并下采样至 1×）**：
  - 档位 1（单行：`H2` / `V2` 拼音窗与 `H2` 候选窗）：直接使用 `split/pinyin_single.png`（`136 × 128`）与 `split/candidate_single.png`（`72 × 64`）。
  - 档位 2（双行合窗 `H1`）：合成 `candidate-h1.png`（`136 × 128`，横向 `1,40,80`、纵向 `0,86,36`），左上浅色结 + 左下缎带结。
  - 档位 3（竖排多行 `V1` / `V2`）：合成 `candidate-v1.png`（`136 × 164`，纵向 `0,108,48`）与 `candidate-v2.png`（`72 × 124`，纵向 `0,68,48`），左上竖排 3 枚微错位结（浅 - 深 - 深）+ 左下缎带结。
- **独立线圈母版**：`candidate_spiral_tile_master.png`（`64 × 64`），合成至 `x = 24, 40`（保持 16px 周期循环中段 `[40, 56)`）。
- **可编辑分层**：合窗母版位于 `layers/`（`544 × 512` 4× PNG），分窗母版与分层位于 `split/`（含 `pinyin_single_master.png`、`candidate_single_master.png` 及 `split/layers/`）。
