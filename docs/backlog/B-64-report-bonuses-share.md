---
type: reference
title: "B-64 Import report: Bonuses read as Pyrrhic's share of the report, no signed gap"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-60-report-bonuses-recap]]', '[[B-63-report-order-compact]]', '[[design-rules]]']
---

# B-64 Import report: Bonuses read as Pyrrhic's share of the report, no signed gap

Status: `ready-for-agent`. Owner review, 2026-12-15: the Bonuses tab is hard to read and the minus sign is ambiguous (it meant Pyrrhic minus report; the design board wrongly said report minus Pyrrhic); and show no redundant data. Cite [[design-rules]]. Standing criteria: benchmark rating does not regress; `pnpm format:check` clean; no explanatory sentences.

**What to build:** Make each figure say one thing. The lead figure of a row is Pyrrhic as a share of the report ("63 %"; under 100 means Pyrrhic is weaker), drawn with the bar that already shows it, coloured by the same level, direction on the ▼/▲ arrow, and no minus sign anywhere. Drop the second copy of the same data: a group row is glyph, bar and share chip only; the raw "741.1% → 469.3%" and the exact points go in a tooltip and in the expanded unit rows. Put a small "Report | Pyrrhic" legend once (icon-led, not a sentence) wherever raw figures show, so the order is never guessed. The avg and worst tiles use the same share. Keep the 👹 epic-monster mark on the strength figure. Reuse the app's tier pills and Glyph; follow the compact style of B-63 (28 px lines, app tokens).

**Blocked by:** None.

- [ ] No minus sign on the tab; every chip is a share with an arrow and a colour, never colour alone.
- [ ] A group row shows glyph, bar and share only; raw figures are in a tooltip and the expanded unit rows.
- [ ] The tiles and rows use the same share; a test reads the figures for the sample.
- [ ] Screenshots at 1400x900 and 390x844, light and dark, Read and checked.
