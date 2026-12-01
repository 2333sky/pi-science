# PR #293 三栏对照证据

三栏：左 dev `02c965d3`（改造前）、中 #291 `da9f17f6`（UI 改造）、右 #293 `3a91ff0c`（修复层）。r5 头部修复（`82cb6a20`）的单屏证据见 `pr-293/combined/r5-sidebar/`。
口径：1440×1000 / 375×812 / 1024×620，DPR1，en-US/UTC，reducedMotion，冻结时钟 `2026-08-15T12:00:00Z`，同一套 fixture（mock-server + 页内桩）。

| 屏 | 改了什么（旧→新） | 该看哪里 | 合成图 | 差异热力图 |
|---|---|---|---|---|
| Projects（1440） | 视图切换控件：旧「灰底分段容器 + 白色滑块 + 蓝色图标」→ 新「无容器、选中项灰色方块 + 深色图标」；统计卡与项目卡片未变。 | 右上工具栏最右侧的网格/列表两个图标 | `pr-293/combined/combined-projects-1440.png` | `pr-293/combined/heatmap-projects-1440.png`（2.7%） |
| Projects（375） | 视图切换控件：旧「灰底分段容器 + 白色滑块 + 蓝色图标」→ 新「无容器、选中项灰色方块 + 深色图标」；统计卡与项目卡片未变。 | 右上工具栏最右侧的网格/列表两个图标 | `pr-293/combined/combined-projects-375.png` | `pr-293/combined/heatmap-projects-375.png`（8.2%） |
| Conversation（composer + activity）（1440） | 侧栏顶部新增 Ctrl+K 搜索按钮，项目名被挤到 31px、显示为「vi…」（旧 106px；r5 `82cb6a20` 已收到 32×32 图标按钮与 68px 项目名，见文末 r5 段）；composer 新增麦克风按钮；顶栏标题由会话名「Data analysis notes」改为首条消息文本并截断；正文列左缘 +32px（消息气泡 left 697→729）。 | 左上角项目名旁的 Ctrl+K 按钮；顶栏标题；输入框右侧麦克风 | `pr-293/combined/combined-conversation-1440.png` | `pr-293/combined/heatmap-conversation-1440.png`（2.4%） |
| Conversation（composer + activity）（375） | 侧栏顶部新增 Ctrl+K 搜索按钮，项目名被挤到 31px、显示为「vi…」（旧 106px；r5 `82cb6a20` 已收到 32×32 图标按钮与 68px 项目名，见文末 r5 段）；composer 新增麦克风按钮；顶栏标题由会话名「Data analysis notes」改为首条消息文本并截断；正文列左缘 +32px（消息气泡 left 697→729）。 | 左上角项目名旁的 Ctrl+K 按钮；顶栏标题；输入框右侧麦克风 | `pr-293/combined/combined-conversation-375.png` | `pr-293/combined/heatmap-conversation-375.png`（10.3%） |
| Runs（列表 + 详情）（1440） | 主区整体右移 35px（标题 left 272→307）；右侧详情面板变窄，代码块可用宽度 418→390px，`in values]` 由一行变成换行。 | 左上「Executions」标题位置；右栏代码块最后一行 | `pr-293/combined/combined-runs-1440.png` | `pr-293/combined/heatmap-runs-1440.png`（10.2%） |
| Runs（列表 + 详情）（375） | 主区整体右移 35px（标题 left 272→307）；右侧详情面板变窄，代码块可用宽度 418→390px，`in values]` 由一行变成换行。 | 左上「Executions」标题位置；右栏代码块最后一行 | `pr-293/combined/combined-runs-375.png` | `pr-293/combined/heatmap-runs-375.png`（16.9%） |
| Settings · General & appearance（1440） | 设置弹层：圆角 18→12px、去掉 1px 描边（rgba(15,23,42,0.16)）、遮罩由 blur(4px)+黑 40% 改为纯色压暗；标题栏新增「All projects」作用域标签（实测弹层 1040×880 → 1038×878）。 | 弹层外缘与背景（旧背景是虚化的，新背景是清晰但压暗的） | `pr-293/combined/combined-settings-general-1440.png` | `pr-293/combined/heatmap-settings-general-1440.png`（37.6%） |
| Settings · General & appearance（375） | 设置弹层：圆角 18→12px、去掉 1px 描边（rgba(15,23,42,0.16)）、遮罩由 blur(4px)+黑 40% 改为纯色压暗；标题栏新增「All projects」作用域标签（实测弹层 1040×880 → 1038×878）。 | 弹层外缘与背景（旧背景是虚化的，新背景是清晰但压暗的） | `pr-293/combined/combined-settings-general-375.png` | `pr-293/combined/heatmap-settings-general-375.png`（5.5%） |
| Settings · Agent behavior（1440） | 弹层遮罩/描边同上；另 #293 把下拉触发器外层从 Astryx Popover 换成自研 overlay，导致该区块内容整体上移 12px（状态行 top 302→290）。 | 「Default approval…」下方状态行与下一张卡片的垂直位置 | `pr-293/combined/combined-settings-agent-1440.png` | `pr-293/combined/heatmap-settings-agent-1440.png`（41.9%） |
| Settings · MCP connectors（1440） | 弹层遮罩/描边同上；连接器列表与详情展开布局未变（291 与 293 像素级 0.0%）。 | 弹层外缘（列表/详情本身无变化） | `pr-293/combined/combined-settings-mcp-1440.png` | `pr-293/combined/heatmap-settings-mcp-1440.png`（40.8%） |
| Memory（1440） | 列表、筛选与行布局沿用；6.0% 差异集中在文字栅格化与 4px 级行内垂直位移，未发现结构性改动。 | 标题与列表整体垂直位置 | `pr-293/combined/combined-memory-1440.png` | `pr-293/combined/heatmap-memory-1440.png`（6.0%） |
| Memory（375） | 列表、筛选与行布局沿用；6.0% 差异集中在文字栅格化与 4px 级行内垂直位移，未发现结构性改动。 | 标题与列表整体垂直位置 | `pr-293/combined/combined-memory-375.png` | `pr-293/combined/heatmap-memory-375.png`（11.7%） |
| Inspector（文件预览）（1440） | 预览面板顶栏：旧「report.md ×」标签白卡 + 下划线选中 → 新「去掉 × 的标签 + 下划线」，关闭 × 移到右侧图标组最左；会话列左缘随全局内边距位移，正文换行点改变。 | 右侧预览面板顶栏的 × 位置；正文换行 | `pr-293/combined/combined-inspector-file-1440.png` | `pr-293/combined/heatmap-inspector-file-1440.png`（7.4%） |
| Inspector（文件预览）（375） | 预览面板顶栏：旧「report.md ×」标签白卡 + 下划线选中 → 新「去掉 × 的标签 + 下划线」，关闭 × 移到右侧图标组最左；会话列左缘随全局内边距位移，正文换行点改变。 | 右侧预览面板顶栏的 × 位置；正文换行 | `pr-293/combined/combined-inspector-file-375.png` | `pr-293/combined/heatmap-inspector-file-375.png`（6.2%） |
| Settings · 下拉 14 项（Memory 分类）（1024） | 下拉菜单高度策略：旧「固定 max-height: min(22rem,70dvh)」→ 新「按触发器旁可用空间自适应（flex + min-h-0）」，15 项菜单高度与滚动位置改变；另该宽度下旧弹窗是居中小卡、新为贴底全高面板（响应式形态差异）。 | 展开后的分类菜单区域高度 | `pr-293/combined/combined-dropdown14-1024.png` | `pr-293/combined/heatmap-dropdown14-1024.png`（46.4%） |

## 口径与限制

- 三棵树分别由 `tsc -b && vite build` 构建，各自跑 `tests/visual/fixtures/mock-server.mjs`（端口 dev 4203 / 291 4201 / 293 4202），截图脚本 `/tmp/pr293/capture3.mjs`。
- dev 与 291 的 Command palette 不存在（该功能在 #291 才加入），所以本清单不含该屏；Notebook 屏需要活动会话内核，静态 fixture 下两侧都无法播种 `Open session kernel`，未出图。
- 下拉 14 项 fixture 由页内桩注入（`/api/memory/categories` 14 类），只为把菜单限高差异显出来，不代表真实分类数量。
- 像素差异百分比按单通道差 > 8/255 统计；抗锯齿、滚动条与 1px 栅格化都会计入。
- 本证据只描述可见变化，不做设计好坏评价。

## r5 追加（head `82cb6a20`，2026-12-01）

代码层面 `82cb6a20` 相对 `3a91ff0c` 只改一个 hunk：`frontend/src/app/layout/ProjectsLayout.tsx`（+1/−2），去掉 Ctrl+K 按钮里的 `<kbd>` 文本、按钮收成 `w-8 p-0`。

| 项 | 3a91ff0c | 82cb6a20（r5） |
|---|---|---|
| Ctrl+K 按钮 rect | 68.9×32（x=124.1） | 32×32（x=161） |
| 项目名 span 宽 | 31.1px（ellipsis，显示 `vi…`） | 68px（ellipsis，显示 `visual-d…`） |
| 项目名全文宽 | 82.2px（Inter 600 / 14px） | 82.2px（不变） |

- 测量方式：会话页 `visual-session-2`，`getBoundingClientRect()`；可见字符用 Range 逐字前缀宽 + 省略号 13.4px 反推（`visual-d` 53.4 + 13.4 = 66.8 ≤ 68；再加一个字母 74.9 > 68）。
- 375×812 默认收起侧栏（`aside` 0×0）；点 `Expand sidebar` 展开后同测：按钮 68.9×32 → 32×32，项目名 31.1 → 68px。
- **Projects 屏不含侧栏**（`/` 页 `document.querySelector("aside")` 为 null），所以 r5 在该屏不可见：`3a91ff0c` 与 `82cb6a20` 的 projects 两档截图逐字节相同（最大通道差 0），dev→293 差异仍是 2.67%（1440）/ 8.19%（375）。因此本目录的 `combined-projects-*` / `heatmap-projects-*` 未替换（替换后字节不变）。
- 带侧栏的屏上，r4→r5 的差异只落在 x 67..183、y 16..47（1440 会话页复拍，0.055%），即按钮与项目名两个元素。
- 图：`pr-293/combined/r5-sidebar/sidebar-header-before-after.png`（上排 1440 常显、下排 375 展开抽屉，2× 放大，红/绿标签区分版本）。
