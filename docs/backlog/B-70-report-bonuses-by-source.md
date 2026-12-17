---
type: reference
title: "B-70 Import report: Bonuses shows what is compared, by source"
created: 2026-12-17
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-60-report-bonuses-recap]]', '[[B-69-report-bonuses-epic-split]]', '[[design-rules]]']
---

# B-70 Import report: Bonuses shows what is compared, by source

Status: `done`. Owner, 2026-12-17: the report knows the artifacts and heroes used but maybe not the kingdom, clan and personal bonuses, VIP or equipment, so they may be what makes the figures differ. The report's `bonuses_by_unit[].sources` lists every contributing effect. Cite [[design-rules]]. Standing criteria: benchmark rating does not regress; `pnpm format:check` clean; no explanatory sentences.

**What to build:** A "By source" block under the tiles of the Bonuses tab: one row per category (captains, artifacts, equipment, research, other: VIP, clan, titles and the rest), with the report's figure, Pyrrhic's figure and the share chip, for strength, strength against epic monsters (epic targets) and health, averaged over units as the tiles are. Pyrrhic's figures are what `resolveSources` gives for the adapted march, grouped by source kind. The raw entry names open from the row. A side with nothing shows a dash and a warning icon, never 0 %. Report names that match no category go to "other", and the category sums equal the tile totals.

**Blocked by:** [[B-69-report-bonuses-epic-split]].

- [x] The category sums equal the tile totals, report and Pyrrhic.
- [x] An unrecognised report entry name counts in "other".
- [x] A side with nothing in a category shows a dash and a warning icon.
- [x] A row opens onto the entry names of both sides.
- [x] Screenshots at 1400x900 and 390x844.
