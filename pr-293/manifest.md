# PR #293 visual evidence

Pinned commit of this directory: see the comment on the PR (raw URLs use the pinned commit, not a branch name).

## Sides

| Group | Baseline | Head |
| --- | --- | --- |
| A (overlay/r3 fixes) | `da9f17f6` (Garhorne0813/pi-science, `feat/astryx-integration`) | `51a71fd9` (same repo, PR #293 head) |
| B (redesign vs dev) | `02c965d3` (2333sky/pi-science `dev`) | `51a71fd9` |

## Capture settings

- Chromium 1248 headless, DPR 1, `en-US`, `UTC`, `prefers-reduced-motion: reduce`.
- Pinned clock `2026-08-15T12:00:00.000Z` (`page.clock.setFixedTime`), light theme.
- A: 1440×1000, 375×812, 1024×620, 767×812, 768×812 (the 768 frame starts at 767, types the domain draft, then resizes).
- B: 1440×1000 and 375×812 for every screen.
- Fixture: each side's own `frontend/tests/visual/fixtures/mock-server.mjs`; per-screen route mocks add `/api/memory/*` (1 record `visual-memory-1`), `/api/mcp/*` (filesystem ready / github needs-auth / notion error), `/api/settings/network` (A head only), and `1LYS.pdb` in `/api/files`.
- Build: `./node_modules/.bin/tsc -b && ./node_modules/.bin/vite build` in each tree; servers on ports 4201 (A base), 4202 (A/B head), 4203 (B dev).

## What each A pair shows

| Screen | Change |
| --- | --- |
| `A-memory-phone-375` | Base 343×730.8 card at (16, 40.6), 12px radius, title clipped by the card's top edge; head 375×730.8 sheet pinned to the bottom (y 81.2 → 812), 16px top radius, full title visible. |
| `A-settings-menu-1024x620` | Menu box is the same on both sides (x 765, w 176, h 86, 4px above the trigger), because this fixture only has two options; the base `max-height: 352px` cap is gone in head (`max-height: none`, height derived from the anchor space). |
| `A-settings-menu-1440` | Same as above at 1440×1000; the 0.6% pixel change is shadow/border only. |
| `A-model-submenu-1440` | Root menu moves up 4px (y 836 → 832); the submenu rect is identical on both sides (x 1137.86, 220×159), so the 11px → 4px offset change is not observable in this fixture. |
| `A-settings-767-draft` | 0.0% — identical again; draft survives the resize on both sides. |
| `A-settings-768-draft` | Base remounts the dialog on the breakpoint change: the active tab resets to *General & appearance*, the header reads *This device*, and the typed domain `draft.example.org` is gone. Head keeps *Network access rules* selected with the draft intact and the header reads *All projects*. |
| `A-command-palette-1440` | 0.1% — visually the same layer; the palette fixes in r3 are interaction/focus level, not paint level. |

## dev → head pixel difference (B)

| Screen | 1440×1000 | 375×812 |
| --- | --- | --- |
| conversation | 1.9% | 6.7% |
| inspector-file | 8.1% | 6.2% |
| inspector-molecule | 7.1% | 0.9% |
| memory | 1.9% | 5.7% |
| projects | 2.7% | 8.2% |
| runs | 3.2% | 7.2% |
| settings-general | 37.6% | 9.0% |
| settings-agent | 42.2% | 21.1% |
| settings-mcp | 40.0% | 13.8% |

Threshold: per-channel delta > 8.

## Limitations

- **notebook**: not captured on either side. `RunsPage.tsx:103` computes `hasSessionKernel` from `activeSessionId === sessionId`; the static fixture cannot seed the active-session store, so the *Open session kernel* button never renders (checked 0/1.5/3/6 s, count 0 on both sides).
- **command-palette**: head only. `02c965d3` has no command palette at all (no trigger in the sidebar, `Control+K` does nothing), so there is no dev baseline to compare against.
- The A settings-menu and model-submenu fixtures do not exercise the height-cap / submenu-offset paths (2 options only, no flip), so those changes show up as geometry-neutral there.

## Files

| File | Size (px) | Bytes | sha256 |
| --- | --- | --- | --- |
| A-command-palette-1440-base.png | 1440×1000 | 112611 | `f8d9cfbc6b88aca2171ed63a62b0b89c548f017c5ba4ccabb8791f67f8819f7d` |
| A-command-palette-1440-head.png | 1440×1000 | 111217 | `5f723932bef26bdce078aed45f842312e332722480b451eba84a17e261ce0edf` |
| A-command-palette-empty-1440-base.png | 1440×1000 | 123007 | `7f5841de48120bed2c7d824db0f04813490ec9e13f996c86c50e56d9515921fa` |
| A-command-palette-empty-1440-head.png | 1440×1000 | 121611 | `98c07719fea5dcaee6195ad29e3fb7f4b2c4435f2b4814c2409640749456ae26` |
| A-memory-phone-375-base.png | 375×812 | 32947 | `dd63af815502d12b1c5db181d66a0dd1c5019b067ad7ff73b4c5c62e770824a7` |
| A-memory-phone-375-head.png | 375×812 | 34064 | `2bf0e8a388915d71f28c87074962019e41f46b4bf34130bd3f1fbfe3ce9da972` |
| A-model-submenu-1440-base.png | 1440×1000 | 140375 | `701c3511b358bd2c61881daf57c7dfe25d489cd0052825061600b78b18ba4586` |
| A-model-submenu-1440-head.png | 1440×1000 | 133995 | `f8ba747f1da30cce443dec7c16c5a6a980e0c65cece986ba68698c0c33eeec20` |
| A-settings-767-draft-base.png | 767×812 | 88486 | `78f740fe5a6d2f0099860bb7aa144cac7791fca588f32f076c21012d68f94583` |
| A-settings-767-draft-head.png | 767×812 | 88486 | `78f740fe5a6d2f0099860bb7aa144cac7791fca588f32f076c21012d68f94583` |
| A-settings-768-draft-base.png | 768×812 | 69927 | `021dd697dae678610e539e5a98749c1f395faef2c61787ee2f8a8cd24fb7493c` |
| A-settings-768-draft-head.png | 768×812 | 104255 | `89278e130032ba44d8332da9d2a105ce79c91bf4ac33b5a58b537fe871e29bb3` |
| A-settings-menu-1024x620-base.png | 1024×620 | 70123 | `8f40eb97e1e27881731392f133f84891cb95bca44b3fd42348e8c39182b41d14` |
| A-settings-menu-1024x620-head.png | 1024×620 | 66493 | `2985e63d15e733ae70745458143368cb8bd320e7bcd8f9e5bc54f7771400048a` |
| A-settings-menu-1440-base.png | 1440×1000 | 84384 | `912ce91891301775daa2ab97b9f185d2c12e3459f80757e26b0f1353f8578760` |
| A-settings-menu-1440-head.png | 1440×1000 | 80966 | `138e04e890f2d6e1784d29da8cb5543c96fc4a0c302963191075819eb06752bc` |
| B-command-palette-1440-head.png | 1440×1000 | 112611 | `f8d9cfbc6b88aca2171ed63a62b0b89c548f017c5ba4ccabb8791f67f8819f7d` |
| B-command-palette-375-head.png | 375×812 | 51197 | `c6d84275a23d7be3bfb5bd6218138ee3547ae8b035d5b04bcfd0376d4c8e9a40` |
| B-conversation-1440-dev.png | 1440×1000 | 58931 | `e0c4c646e4e034d67f07c45cf96df1581a2285b5a605e315775bfef10f0298a0` |
| B-conversation-1440-head.png | 1440×1000 | 60183 | `57e97a77ee2e7727cb08b9b2af1e5472096337a2f013d5b732c6aaace93ad4fe` |
| B-conversation-375-dev.png | 375×812 | 30301 | `f6ae79e541e949e24a24f5270549666b51d5811d0a3b72973d6203e8e9bb1ce5` |
| B-conversation-375-head.png | 375×812 | 29212 | `3b20b7a48cefd213c0cec1ba421370b245ed08dbbe9a8fff1391d13d2182ace5` |
| B-inspector-file-1440-dev.png | 1440×1000 | 141499 | `be2a020b7289f0c1d19a75404f48e7735afbee92d9298b306ef703d59d42a30a` |
| B-inspector-file-1440-head.png | 1440×1000 | 139318 | `83eb31a2e09abe6c65556afd8911abeac9e134b4c0bd72ea0b0cf4956a0f681d` |
| B-inspector-file-375-dev.png | 375×812 | 26855 | `a1d2d5d2f43c7e8be285962fd6bd31ce10cff7519d7b5cf8b3ad3c274e7515a1` |
| B-inspector-file-375-head.png | 375×812 | 25606 | `575755eef5de33c076b2b73d1a383e044608952c16bdd4647a380c6685477261` |
| B-inspector-molecule-1440-dev.png | 1440×1000 | 157086 | `500f0fa128a0baf4933a7b5ba9e65939a6000f6ed62b435bf2c66026932a3758` |
| B-inspector-molecule-1440-head.png | 1440×1000 | 153875 | `b0f84d9d3f272cff11256fffba80c0dd8375e2f1df805daa9b86f4c0af2ac5a3` |
| B-inspector-molecule-375-dev.png | 375×812 | 34291 | `35886be6bff7586e21e5b7a460d164c79a6c759f71e3060498c92b1341e367b9` |
| B-inspector-molecule-375-head.png | 375×812 | 34076 | `64b878f8d01049670ab695ce9449e612e028a04c47198ee8ee899bcc28c1640e` |
| B-memory-1440-dev.png | 1440×1000 | 60663 | `843a5abd650135689e1159ef9c71cf4be32dcdd2d4b66deb50800e804cf3ab50` |
| B-memory-1440-head.png | 1440×1000 | 59985 | `1970675a626f5059ad16431520ad7c985540d5dbc8ae45cf4bdfc2f4a0dfb886` |
| B-memory-375-dev.png | 375×812 | 34149 | `80566cde24e4df6a9cef2c5876a965d69096fb3f5c87f2afb1f267f288c9eb44` |
| B-memory-375-head.png | 375×812 | 33033 | `8a81d4eb7b7baabe36b5f08118916188dbdaa4e865b66df19fd677d055d31ca9` |
| B-projects-1440-dev.png | 1440×1000 | 71122 | `9c9ef0ec54ec353e37a1e04dd26261ce37157dc82f2c8457294d60ad4396d4bd` |
| B-projects-1440-head.png | 1440×1000 | 69058 | `6330cd503961d79ede67073f84055133c87f8ca96f18c8a303c58a24917bea99` |
| B-projects-375-dev.png | 375×812 | 42902 | `e4de45690e3313225999a4e52100becd6e299ed87e11edabf5040cd906cd25cf` |
| B-projects-375-head.png | 375×812 | 41258 | `5bf5dd82d2a178ac4a8d4ee336724b9b905d9448e42751ec1eb09dd8d10a24df` |
| B-runs-1440-dev.png | 1440×1000 | 64207 | `c0ee8621b888e1907cb0ec2ceda878a774ee7e4cdc0d34a3350311ac005699f0` |
| B-runs-1440-head.png | 1440×1000 | 64392 | `5f00f074b13a535c16e2da5760bf8bd59314d95a69d3e6669edf81fc17277974` |
| B-runs-375-dev.png | 375×812 | 33675 | `67b00a6d19d1d956344caec44c53e32828a6fd222176dcda10f890de1671934c` |
| B-runs-375-head.png | 375×812 | 33900 | `bb36526a04b550a13bf2d94acaec0ee6996ddd1f23057d3dfa243182c292079b` |
| B-settings-agent-1440-dev.png | 1440×1000 | 160311 | `20585b4d5b9f41a723d24da53ccae9aa195c06e308dffcc288936d1f62d60457` |
| B-settings-agent-1440-head.png | 1440×1000 | 147125 | `41635ce6ae1f5c154f0cce753f7a29c5455b5529ce9cd124b95fcfa57fa75678` |
| B-settings-agent-375-dev.png | 375×812 | 71288 | `49b760bfaf6bb9aa2aed1375b1d10c2ab80b7a139e3ac270b5ae76f2d2752ad2` |
| B-settings-agent-375-head.png | 375×812 | 68083 | `23ccb2eaa156f39d00254c82f24de46be4cbfe9d19cc38549ad90c9c6555a8a7` |
| B-settings-general-1440-dev.png | 1440×1000 | 101588 | `e291cb18988f1fa3a0e76072dd66854d526cbbd3b06289297b7ee299ef8d3d75` |
| B-settings-general-1440-head.png | 1440×1000 | 91543 | `d5d854d6ca0cdd588184737a6da6a01bae5d26893ee17502c96ea983251170fb` |
| B-settings-general-375-dev.png | 375×812 | 32749 | `fab1c27e8c66a1023602ad3c05f8d1b2353ec7c4629f8fb0dfd9a1cfe22daf1c` |
| B-settings-general-375-head.png | 375×812 | 32602 | `3afda924d27e51cfcac38fa897b0e3ac5eb07c6307cc80092c8edac453be2411` |
| B-settings-mcp-1440-dev.png | 1440×1000 | 127738 | `4a91b6142be1b39631140fa9e1006eb1d0d94e266ae45b149b2bacd9f92b0442` |
| B-settings-mcp-1440-head.png | 1440×1000 | 117781 | `abea1e18ce864615580c7af35342ffe06dbcb4d7afdf92af97bf6d2b41655784` |
| B-settings-mcp-375-dev.png | 375×812 | 57897 | `ec5c7585adf92cb3d3173bcd226f92497bfefbbbf79878fde08ea5eea4b91709` |
| B-settings-mcp-375-head.png | 375×812 | 56703 | `fcf570479086bb7c68d6b8d1b844742a172e9b813a8074b05855e5b229da30dd` |
