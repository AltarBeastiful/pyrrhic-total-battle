---
type: reference
title: "B-61 Import report: Battle order with tier pills and a hover line"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-47-battle-report-import]]', '[[design-rules]]']
---

# B-61 Import report: Battle order with tier pills and a hover line

Status: `ready-for-agent`. Slice of [[B-47-battle-report-import]]; cite [[design-rules]] in any UI brief. Standing criteria: the benchmark rating does not regress, tests run on the TS and the kernel path where the engine is touched, `pnpm format:check` clean on every file you touch.

Design (owner chose option A, 2026-12-15): the canvas https://claude.ai/artifact/3fXJxgbJkbTa7DCQcr7G1K (boards Main, Bonuses, Order) is the reference; copy its structure in the app's own kit (Mantine, `Glyph`, `StackPill`/`tierInk`/`tierGround`, `DeltaText` conventions), never hand-styled from prose. **The screen must read without sentences**: shape, icon and colour carry the meaning; no explanatory line in a footer or banner. Colour is never alone: arrow and sign beside it.

**What to build:** Rebuild the Battle order tab as the canvas board 3 shows: the report's hit order on the left, Pyrrhic's kill order on the right, each stack as the same tier-coloured pill as the battle summary's troop detail (glyph, code, coloured numeral, count). Displaced stacks get a faint amber hue and a ▲/▼ n shift badge on the Pyrrhic side, same-place ones a quiet "=". Hovering or tapping a stack draws a curved line in its tier ink to its place in the other column and fades the rest; a tap pins it. Keep the first-difference line as a figure-led row, and the strike-order table from B-50 beneath. Touch devices get the tap path; keyboard focus does the same as hover.

**Blocked by:** B-59.

- [ ] Pills match the battle summary's; displaced stacks are marked by hue, badge and line, not colour alone.
- [ ] Hover, focus and tap highlight the matching stack in the other column with a line.
- [ ] A dialog test reads the shifts for the sample and the pinned state.
- [ ] The ordering assertions still run on the TS and the kernel path.
