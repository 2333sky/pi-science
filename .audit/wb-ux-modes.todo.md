# wb-ux-modes

Goal: align Pi-Science workbench UI/UX with shared Astryx/app patterns, add single-chain/multi-chain linkage modes with automatic homomultimer detection, and push verified evidence to the current PR.

## Baseline / audit

- [x] Capture real-app baseline: DOM, computed styles, accessibility tree, screenshots, raw-control count, keyboard/Escape, widths, themes, locales.
- [x] Trace workbench shell/hub/mapping/sequence data flow and shared UI primitives.
- [x] Define typed mode state model: mode, active chain, mapped chains, homomer eligibility/reason, filtered copies, sequence detector.

## Prototyping and decisions

- [x] Prototype experiment-decidable choices behind default-off flags: settings surface, mode/chain control placement, chain switch behavior, default toolbar density.
- [x] Measure and choose; productize chosen choices, remove temporary flags.
- [x] Record decisions in .audit/wb-ux-modes.tsv with options, evidence, choice, flip location.

## Implementation

- [x] Homomultimer detection from raw polymer sequence with terminal unresolved-residue tolerance; tests for 1LVM, heteromer, single chain, missing copies.
- [x] Hub link-state + structure single/multi resolution + active chain switching + footer/details filtering + disabled reason; preserve existing linkage behavior.
- [x] Mode/chain UI controls using shared/Astryx primitives; i18n en/zh parity; keyboard access.
- [x] UI alignment: shared controls/Astryx subpaths and tokens across Workbench list/board/panel headers/settings/footer/details/overlays/loading/error/empty states; no barrel imports; document viewer exceptions.
- [x] Add guardrail tests/scripts (mode behavior, UX audit, axe/keyboard, source control/import audit).

## Verification / delivery

- [x] Re-run mode + UX audit before/after; record numbers and screenshots.
- [ ] Run targeted tests, Playwright visual/interaction, axe/keyboard, i18n coverage, typecheck, lint, format, build, bundle budget, existing scientific linkage checks. (in progress)
- [ ] Commit relevant work and push to current PR #347; report evidence and decisions. (pending)
