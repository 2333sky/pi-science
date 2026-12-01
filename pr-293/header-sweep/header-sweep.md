# #293 header sweep — 弹窗标题 / 关闭按钮几何实测

HEAD `82cb6a20`（r5）。Chromium 1248，DPR1，en-US/UTC，reducedMotion，时钟冻结 `2026-08-15T12:00:00Z`。
判据：标题 top < 弹窗 top（或 left < 弹窗 left）= 越界；关闭按钮 right > 弹窗 right − 8 = 贴边；关闭按钮 top < 弹窗 top − 0.5 = 越界。
红框图例：红线上边 = 弹窗（dialog）上边界，红线右边 = 弹窗右边界。

| 组件 | 视口 | 弹窗 rect (x,y,w,h) | 标题 top 偏移 | 标题 left 偏移 | × 内缩 right | × 内缩 top | 判定 |
|---|---|---|---|---|---|---|---|
| Memory 编辑器（MemoryDialog → DialogHeader） | 1024×620 | 132,31,760,558 | -5 | +1 | -7 | -7 | 越界 |
| Memory 编辑器 · 贴底 sheet | 375×812 | 0,81.2,375,730.8 | -5 | +1 | -7 | -7 | 越界 |
| Create project（Modal → DialogHeader） | 1024×620 | 232,217,560,186 | -6 | +0 | -8 | -8 | 越界 |
| Rename conversation（Modal → DialogHeader） | 1024×620 | 232,217,560,186 | -6 | +0 | -8 | -8 | 越界 |
| 审批模式确认（ApprovalModeMenu → DialogHeader） | 1024×620 | 302,176,420,268 | -5 | +1 | -7 | -7 | 越界 |
| Connect model service（Modal → DialogHeader） | 1024×620 | 212,16,600,588 | -6 | +0 | -8 | -8 | 越界 |
| Settings 主弹窗（自定义 header） | 1024×620 | 20,37.2,984,545.6 | +21 | +63 | +43 | +21 | 正常（对照组） |
| Memory 筛选 BottomSheet（自定义 header） | 375×812 | 0,0,375,812 | +166.8 | +17 | +17 | +158.8 | 正常（对照组） |

标题字号/字重/行高（DialogHeader 组）：20px / 600 / 28px；× 盒子 32×32、svg 16×16。对照组：Settings 标题 15px/600/20px、× 28×28、svg 16×16；BottomSheet 标题 text-ui-title、× 44×44、svg 18×18。

## 机制

- 越界组全部是 Astryx `DialogHeader` + `padding={0}`：`MemoryDialog.tsx:96`、`Modal.tsx:41`、`ApprovalModeMenu.tsx:173`。容器内边距被清零后，DialogHeader 用于光学对齐的负边距（标题 ≈ −4.5px、结束槽再 −8px）直接把标题顶出上边缘、把 × 推到右侧圆角外。
- 对照组（Settings 主弹窗、Memory filters BottomSheet）是自定义 header，不依赖容器内边距承载负边距，全部正常。
- 分隔线：DialogHeader 组源码都传了 `hasDivider`，分隔线元素存在且同样随 padding=0 上移到卡片外；对照组的分隔线在 header 内正常。

## 未覆盖

- Citation source 弹窗：未在 r5 UI 中找到可稳定复现的入口，未测。
- Manage / Credential 弹窗：需要已配置的 provider，r5 mock 无 provider，未测（Connect model service 本身已测）。
- 只测 Chromium 1248 + en-US；未测 zh 与其它浏览器。
