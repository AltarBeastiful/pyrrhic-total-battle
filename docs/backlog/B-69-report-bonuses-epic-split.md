---
type: reference
title: "B-69 Import report: Bonuses shows strength and strength against epic monsters apart"
created: 2026-12-17
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-61-report-bonuses-recap]]', '[[B-64-report-bonuses-share]]', '[[B-65-report-bonuses-merge-units]]', '[[design-rules]]']
---

# B-69 Import report: Bonuses shows strength and strength against epic monsters apart

Status: `ready-for-agent`. Owner, 2026-12-17: the Bonuses tab silently adds "strength against epic monsters" to strength, so it is hard to read; split them, in the tooltips too. Cite [[design-rules]]. Standing criteria: benchmark rating does not regress; `pnpm format:check` clean; no explanatory sentences.

**What to build:** Strength means plain strength only. A second metric, strength against epic monsters (the app's `epicMonster` glyph after the strength glyph, never colour alone), has its own share, bar/chip and raw figures, in the two top tiles (a third tile), each group card, each merged unit line, and every tooltip (report and Pyrrhic figures listed separately for each). It appears only when the report's target is an epic monster, and Pyrrhic's epic figure then includes its epic bonus whatever the Adapt ticks or the saved march type say. The old "epic monsters differ" mark goes. Sorting and worst-unit picks consider all three metrics. Unit lines merge only when all figures are identical.

**Blocked by:** None.

- [ ] On the sample, Rider I's strength compares 439.75 and its epic strength 257 on the report side.
- [ ] The share of each metric is shown separately in tiles, group cards, unit lines and tooltips.
- [ ] Unticking "Target and march type" (saved march not epic) changes nothing in the epic figures.
- [ ] A non-epic report shows no epic metric.
- [ ] Screenshots at 1400x900 and 390x844, including an open group and a tooltip.
