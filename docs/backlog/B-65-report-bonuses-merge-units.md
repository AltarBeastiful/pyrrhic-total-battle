---
type: reference
title: "B-65 Import report: Bonuses merge units with identical figures, one line each"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-64-report-bonuses-share]]', '[[design-rules]]']
---

# B-65 Import report: Bonuses merge units with identical figures, one line each

Status: `ready-for-agent`. Owner rule, 2026-12-15: do not display redundant data. Seen in the B-64 build: an expanded group lists ARC I, II, III, IV with the same figures four times, and an epic line reading "257.0% → 257.0%". Cite [[design-rules]]. Standing criteria: benchmark rating does not regress; `pnpm format:check` clean; no explanatory sentences.

**What to build:** In an expanded group, units that carry identical strength, health and epic figures collapse to one line labelled by the range of tiers (`ARC I–IV`, each tier numeral in its tier ink, or the single tier). Each line is one row of about 28 px: pill, strength chip, health chip; raw `report → Pyrrhic` figures stay in the tooltip only. The 👹 epic mark appears beside the strength chip only when the epic part differs between report and Pyrrhic, and never as its own line of equal figures. Lines sort by largest gap first, rows with no gap fade or fold as before.

**Blocked by:** None.

- [ ] The sample's Guardsmen group shows ARC I–IV, SP I–IV and RD I–IV as three lines, not twelve.
- [ ] No row shows equal "a → a" figures as a line of its own.
- [ ] A test reads the merged lines for the sample; a unit that differs stays its own line.
- [ ] Screenshots at 1400x900 and 390x844 light and dark, Read and checked; the expanded card is visibly shorter.
