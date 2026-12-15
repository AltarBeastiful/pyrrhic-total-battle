---
type: reference
title: "B-60 Import report: Bonuses recap per group, then the details"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-47-battle-report-import]]', '[[design-rules]]']
---

# B-60 Import report: Bonuses recap per group, then the details

Status: `ready-for-agent`. Slice of [[B-47-battle-report-import]]; cite [[design-rules]] in any UI brief. Standing criteria: the benchmark rating does not regress, tests run on the TS and the kernel path where the engine is touched, `pnpm format:check` clean on every file you touch.

Design (owner chose option A, 2026-12-15): the canvas https://claude.ai/artifact/3fXJxgbJkbTa7DCQcr7G1K (boards Main, Bonuses, Order) is the reference; copy its structure in the app's own kit (Mantine, `Glyph`, `StackPill`/`tierInk`/`tierGround`, `DeltaText` conventions), never hand-styled from prose. **The screen must read without sentences**: shape, icon and colour carry the meaning; no explanatory line in a footer or banner. Colour is never alone: arrow and sign beside it.

**What to build:** Rebuild the Bonuses tab as the canvas board 2 shows: two total tiles (strength 💪 and health ❤️ average gap, worst unit named), then one card per unit group sorted by biggest gap, each with strength and health bars and a gap chip; click a group to expand its units (tier-coloured pill as on the battle summary's StackPill, strength and health chips); groups with no gap collapse to a matching line; rows with no gap fade. Gap = report minus Pyrrhic in points; green within 0.5, amber to 5, red above, always with an arrow and a sign. Keep B-51's epic-monster label inside the strength figure.

**Blocked by:** B-59.

- [ ] The totals tiles and group cards read from the adapted scenario, whether or not it is applied.
- [ ] Groups sort by largest gap; a no-gap group is collapsed.
- [ ] Expanding a group lists units with tier pills and chips; a dialog test reads the figures for the sample.
- [ ] No sentence beyond figures and names.
