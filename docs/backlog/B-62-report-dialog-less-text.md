---
type: reference
title: "B-62 Import report: less text on Adapt, right glyph, quieter skulls, visible hover line"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-47-battle-report-import]]', '[[B-59-report-dialog-shell]]', '[[B-60-report-bonuses-recap]]', '[[B-61-report-order-highlight]]', '[[design-rules]]']
---

# B-62 Import report: less text on Adapt, right glyph, quieter skulls, visible hover line

Status: `ready-for-agent`. Found 2026-12-15 by running the B-59 to B-61 build in Chrome against the real sample. Cite [[design-rules]]. Standing criteria: benchmark rating does not regress, ordering assertions stay written once and run on TS and kernel, `pnpm format:check` clean. The screen must read without sentences (owner).

**What to build:**
1. Adapt tab: drop the Target and Captains rows that repeat the section cards below them. Equipment shows a count chip like `0/8` (eye-level, with the matched/missing meaning in its accessible name) that opens a list of icon pills (captain, slot, tier) instead of eight "Not in your equipment: ..." lines and the "N of M pieces matched" sentence. The "not in Pyrrhic's artifact table" line becomes the same kind of chip/pill list.
2. Bonuses: the worst-unit pill in the total tiles shows the castle glyph for ARC I; use the unit's own category glyph like the group rows do.
3. Battle order: the wiped skull shows only when some stacks survive; when every stack is wiped (a loss) it is dropped.
4. Battle order: a hover or pinned line must stay readable on a long board (25 stacks): the far end's place is visible on the hovered pill (badge or ring) and the far pill is scrolled into view or the dialog scrolls with it; test at 1400x900 and 390x844.

**Blocked by:** None.

- [ ] Adapt shows no row duplicating a section card and no per-piece sentences; missing pieces are in an expandable pill list.
- [ ] ARC I's pill on the Bonuses tiles shows the archer glyph.
- [ ] No skull on a report where every stack is wiped; skull still shows when some survive (test both).
- [ ] On the 25-stack sample the hovered stack's counterpart is visible or scrolled into view, checked in screenshots at both widths.
