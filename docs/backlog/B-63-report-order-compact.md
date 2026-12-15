---
type: reference
title: "B-63 Import report: compact Battle order, in the app's own troop style"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-61-report-order-highlight]]', '[[B-62-report-dialog-less-text]]', '[[design-rules]]']
---

# B-63 Import report: compact Battle order, in the app's own troop style

Status: `ready-for-agent`. Owner review of B-61/B-62, 2026-12-15: the "Who gets hit first" heading is redundant; the large pills and icons are not pretty and do not match the rest of the app; the tab is too long; the skull on every line is redundant. Cite [[design-rules]]. Standing criteria: benchmark rating does not regress; the ordering assertions stay written once and run on TS and kernel; `pnpm format:check` clean.

**What to build:** Rebuild the hit board compactly, copying what the app already draws for a troop in the battle summary's troop detail and the march rows (`src/ui/domain`: `MarchRow`, `UnitTile`, `TierBadge`, `Glyph`; look at the live app, not the large `StackPill` block). One quiet line per stack, about 28 px: place, small category glyph, code and tier in the tier ink, count in dim figures. No section heading, no skull anywhere (the wiped state is dropped from this tab). Keep the two columns, the ▲/▼ n or = shift and the hover, focus and tap line with its far-end badge (B-61/B-62), and the first-difference row as one compact line. Shorten the tab: show the first 10 stacks of the hit order, which is what the plan sizes against, and fold the rest behind one "all N stacks" disclosure that keeps the same board. The strike-order table from B-50 stays beneath, folded.

**Blocked by:** None.

- [ ] No heading above the board, no skull on any row, no large pill blocks.
- [ ] Rows use the app's own tier colour and glyph vocabulary and read like the troop detail in the battle summary.
- [ ] 10 stacks visible by default; the rest behind a disclosure; the hover line and badges still work across the fold.
- [ ] Screenshots at 1400x900 and 390x844 show the tab at roughly a third of its former height on the 25-stack sample.

## Done 2026-12-15

Hit board rebuilt as 28 px rows in the app's troop vocabulary (glyph, code and tier in the tier ink, dim count), first 10 stacks plus an "All N stacks" disclosure, no heading, no skull. **The strike-order table (B-50) was dropped entirely, not folded**: it was redundant with the hit board. `compareOrder`, `ReportStriker`/`strikeOrder` in the parser and their tests are deleted. The import dialog is one fixed box (`Dialog fixed`: width of its size, height `min(46rem, 100dvh - 3rem)`), content scrolling inside, so it does not move between tabs. Rule from the owner: do not display redundant data; if two things say the same, keep one.
