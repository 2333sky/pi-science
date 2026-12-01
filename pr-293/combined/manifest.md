# PR #293 三栏对照证据

三栏：左 dev `02c965d3`（改造前）、中 #291 `da9f17f6`（UI 改造）、右 #293 `3a91ff0c`（修复层）。
口径：1440×1000 / 375×812 / 1024×620，DPR1，en-US/UTC，reducedMotion，冻结时钟 `2026-08-15T12:00:00Z`，同一套 fixture（mock-server + 页内桩）。

| 屏 | 改了什么（旧→新） | 该看哪里 | 合成图 | 差异热力图 |
|---|---|---|---|---|
| Projects（1440） | 视图切换控件：旧「灰底分段容器 + 白色滑块 + 蓝色图标」→ 新「无容器、选中项灰色方块 + 深色图标」；统计卡与项目卡片未变。 | 右上工具栏最右侧的网格/列表两个图标 | `pr-293/combined/combined-projects-1440.png` | `pr-293/combined/heatmap-projects-1440.png`（2.7%） |
| Projects（375） | 视图切换控件：旧「灰底分段容器 + 白色滑块 + 蓝色图标」→ 新「无容器、选中项灰色方块 + 深色图标」；统计卡与项目卡片未变。 | 右上工具栏最右侧的网格/列表两个图标 | `pr-293/combined/combined-projects-375.png` | `pr-293/combined/heatmap-projects-375.png`（8.2%） |
| Conversation（composer + activity）（1440） | 侧栏顶部新增 Ctrl+K 搜索按钮，项目名被挤到 31px、显示为「vi…」（旧 106px）；composer 新增麦克风按钮；顶栏标题由会话名「Data analysis notes」改为首条消息文本并截断；正文列左缘 +32px（消息气泡 left 697→729）。 | 左上角项目名旁的 Ctrl+K 按钮；顶栏标题；输入框右侧麦克风 | `pr-293/combined/combined-conversation-1440.png` | `pr-293/combined/heatmap-conversation-1440.png`（2.4%） |
| Conversation（composer + activity）（375） | 侧栏顶部新增 Ctrl+K 搜索按钮，项目名被挤到 31px、显示为「vi…」（旧 106px）；composer 新增麦克风按钮；顶栏标题由会话名「Data analysis notes」改为首条消息文本并截断；正文列左缘 +32px（消息气泡 left 697→729）。 | 左上角项目名旁的 Ctrl+K 按钮；顶栏标题；输入框右侧麦克风 | `pr-293/combined/combined-conversation-375.png` | `pr-293/combined/heatmap-conversation-375.png`（10.3%） |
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
