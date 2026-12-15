---
type: reference
title: "B-59 Import report: a bigger dialog where only Adapt looks like an action"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-47-battle-report-import]]', '[[design-rules]]']
---

# B-59 Import report: a bigger dialog where only Adapt looks like an action

Status: `ready-for-agent`. Slice of [[B-47-battle-report-import]]; cite [[design-rules]] in any UI brief. Standing criteria: the benchmark rating does not regress, tests run on the TS and the kernel path where the engine is touched, `pnpm format:check` clean on every file you touch.

Design (owner chose option A, 2026-12-15): the canvas https://claude.ai/artifact/3fXJxgbJkbTa7DCQcr7G1K (boards Main, Bonuses, Order) is the reference; copy its structure in the app's own kit (Mantine, `Glyph`, `StackPill`/`tierInk`/`tierGround`, `DeltaText` conventions), never hand-styled from prose. **The screen must read without sentences**: shape, icon and colour carry the meaning; no explanatory line in a footer or banner. Colour is never alone: arrow and sign beside it.

**What to build:** Make the import dialog larger and easier to read, and split Apply from Compare by look alone. The Adapt tab is the filled, action-coloured tab with a pencil icon, and its footer is one button, "Apply N sections". Bonuses and Battle order are outlined with a dashed border and an eye icon; their footer holds only a "Back to Adapt" button and no sentence. The read-only state is the eye icon badge (tooltip and accessible name "Read only"), not a line of prose. Section rows get more room and bigger type (design rule 19). Extract each tab into its own file under `src/ui/report/` (Adapt, Bonuses, BattleOrder) so the next two tickets do not collide.

**Blocked by:** None.

- [ ] Only Adapt carries the filled action tab and the Apply button; the other tabs are dashed with an eye.
- [ ] No explanatory sentence in any footer or banner; the eye badge has a tooltip and an accessible name.
- [ ] The dialog is wider and its figures at least 13 px; on a phone the tabs stay one row.
- [ ] Each tab is its own component file; dialog tests still pass and read the tab names.
