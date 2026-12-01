# #293 header sweep（改后）— 弹窗标题 / 关闭按钮几何实测

HEAD `829719ca73ccc22e81aa94cbcb3133e18317de3c`（#293 r6，含 `DialogHeaderInset`）。
Chromium 1248，DPR1，en-US/UTC，reducedMotion，时钟冻结 `2026-08-15T12:00:00Z`。采集脚本与改前同源同参数（`sweep-after.mjs`，仅增测 `[data-divider="true"]` 元素）；页面服务为仓库内 `frontend/tests/visual/fixtures/mock-server.mjs`（PORT=4206，服务该 commit 的 `frontend/dist` + fixtures）。构建 `tsc -b && vite build` exit 0，产物含 `assets/Dialog-DEFF8sNB.js`（含 `layout-padding-own-outer`，r5 产物没有该 chunk）→ 实测确为新代码，不是旧构建。

判据与改前一致：标题 top < 弹窗 top（或 left < 弹窗 left）= 越界；关闭按钮 right > 弹窗 right − 8 = 贴边；关闭按钮 top < 弹窗 top − 0.5 = 越界。红线图例：红线水平边 = 弹窗（dialog）上边界，红线垂直边 = 弹窗右边界。
改前数字引自同目录上一层 `pr-293/header-sweep/header-sweep.md`（pin `f479f4c6b5141ff7f212271eb7b070be4ba52b2e`），未重测。

## 对照表

偏移量单位 px，相对弹窗 rect。`改前 → 改后`。

| 组件 | 视口 | 弹窗 rect (x,y,w,h) | 标题 top | 标题 left | × 内缩 right | × 内缩 top | divider（改后） | 判定 |
|---|---|---|---|---|---|---|---|---|
| Memory 编辑器（MemoryDialog → DialogHeader） | 1024×620 | 132,31,760,558 → 132,31,760,558 | −5 → **+15** | +1 → **+17** | −7 → **+9** | −7 → **+13** | 有，header 底边 +57 | 越界 → 正常 |
| Memory 编辑器 · 贴底 sheet（375） | 375×812 | 0,81.2,375,730.8 → 不变 | −5 → **+15** | +1 → **+17** | −7 → **+9** | −7 → **+13** | 有，+85（标题两行 305×56） | 越界 → 正常 |
| Create project（Modal → DialogHeader） | 1024×620 | 232,217,560,186 → 232,197,560,226 | −6 → **+14** | 0 → **+16** | −8 → **+8** | −8 → **+12** | 有，+56 | 越界 → 正常 |
| Rename conversation（Modal → DialogHeader） | 1024×620 | 232,217,560,186 → 232,197,560,226 | −6 → **+14** | 0 → **+16** | −8 → **+8** | −8 → **+12** | 有，+56 | 越界 → 正常 |
| 审批模式确认（ApprovalModeMenu → DialogHeader） | 1024×620 | 302,176,420,268 → 302,156,420,308 | −5 → **+15** | +1 → **+17** | −7 → **+9** | −7 → **+13** | 有，+85（标题两行 350×56） | 越界 → 正常 |
| Connect model service（Modal → DialogHeader） | 1024×620 | 212,16,600,588 → 不变 | −6 → **+14** | 0 → **+16** | −8 → **+8** | −8 → **+12** | 有，+56 | 越界 → 正常 |
| Settings 主弹窗（自定义 header，对照） | 1024×620 | 20,37.2,984,545.6 → 不变 | +21 → +21 | +63 → +63 | +43 → +43 | +21 → +21 | 无（自定义 header） | 正常 → 正常 |
| Memory 筛选 BottomSheet（自定义 header，对照） | 375×812 | 0,0,375,812 → 不变 | +166.8 → +166.8 | +17 → +17 | +17 → +17 | +158.8 → +158.8 | 无 | 正常 → 正常 |

结论：5 个 DialogHeader 弹窗全部回到卡片内（标题 top +14…+15、left +16…+17；× right 内缩 +8…+9、top +12…+13），越界 0 个；2 个自定义 header 对照组数值与改前逐位相同，未被这次改动波及。

## 几何副作用（由 header 内边距带来，预期内）

- 自动高度弹窗多出 header 上下各 20px 内边距：高度 +40、y −20，弹窗中心不变。Create / Rename 186→226、y 217→197（中心 310）；审批 268→308、y 176→156（中心 310）。
- 触到 max-height 的弹窗（Memory 1024 h=558、Connect model h=588、375 sheet h=730.8）外框尺寸不变，增加的内边距由可滚动内容吸收。
- 字号与控件尺寸未变：标题 20px/600/28px；× 盒 32×32、svg 16×16；对照组 Settings 标题 15px/600/20px、× 28×28；BottomSheet 标题 20px/600/28px、× 44×44、svg 18×18。

## 分隔线

- 改后：5 个 DialogHeader 弹窗都存在 `[data-divider="true"]` 元素且可见，1px `rgb(235,235,235)`，贴着 header 底边。单行标题在 +56（project、rename、connect、memory-1024 实测行 253/253/72/88，相对 +56/+56/+56/+57）；两行标题在 +85（memory-375 行 166 相对 +84.8；approval 行 241 相对 +85）。
- 改前：卡片内看不到这条灰线。同一扫描窗口（弹窗 top+2 … top+110）内没有 235 灰整行；memory 改前在 +54/+55 出现的 `(224,231,254)` 蓝行是 Title 输入框的聚焦环，不是 divider。

## 图（改后，红线 = 弹窗上/右边界）

整图：

| 场景 | raw |
|---|---|
| Memory 编辑器 1024 | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/memory-editor-1024.png |
| Memory 编辑器 375 | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/memory-editor-375.png |
| Create project | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/project-create-1024.png |
| Rename conversation | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/rename-session-1024.png |
| 审批模式确认 | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/approval-confirm-1024.png |
| Connect model service | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/connect-model-1024.png |
| Settings 主弹窗（对照） | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/settings-main-1024.png |
| Memory 筛选 sheet（对照） | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/memory-filters-375.png |

4× 裁图（每场景 title / close 两张，窗口 y=弹窗 top−16、title x=弹窗 left−16 宽 388、close x=弹窗 right−84 宽 104，4× NEAREST）：

| 场景 | title 裁图 | close 裁图 |
|---|---|---|
| Memory 编辑器 1024 | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/memory-editor-1024-title-4x.png | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/memory-editor-1024-close-4x.png |
| Memory 编辑器 375 | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/memory-editor-375-title-4x.png | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/memory-editor-375-close-4x.png |
| Create project | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/project-create-1024-title-4x.png | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/project-create-1024-close-4x.png |
| Rename conversation | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/rename-session-1024-title-4x.png | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/rename-session-1024-close-4x.png |
| 审批模式确认 | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/approval-confirm-1024-title-4x.png | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/approval-confirm-1024-close-4x.png |
| Connect model service | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/connect-model-1024-title-4x.png | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/connect-model-1024-close-4x.png |
| Settings 主弹窗（对照） | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/settings-main-1024-title-4x.png | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/settings-main-1024-close-4x.png |
| Memory 筛选 sheet（对照） | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/memory-filters-375-title-4x.png | https://raw.githubusercontent.com/2333sky/pi-science/f7d1d37c32ebe95dfafc0bdbc429dc739fb71358/pr-293/header-sweep-after/crops/memory-filters-375-close-4x.png |

## 未覆盖

- Citation source 弹窗：仍无稳定复现入口，未测。
- Manage / Credential 弹窗：需已配置 provider，fixture 无 provider，未测（Connect model service 本身已测）。
- 只测 Chromium 1248 + en-US；未测 zh 与其它浏览器。
