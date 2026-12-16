---
type: reference
title: "B-68 Import report: Adapt tells 'matches' from 'cannot match', and the gem chip sits on Artifacts"
created: 2026-12-16
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-67-report-adapt-changes-clear]]', '[[design-rules]]']
---

# B-68 Import report: Adapt tells 'matches' from 'cannot match', and the gem chip sits on Artifacts

Status: `ready-for-agent`. Seen on the B-67 build: Equipment shows a check although 0 of 8 pieces match (a check reads as "all fine"), and an unlabelled gem chip `1` floats above the first row. Cite [[design-rules]]. Standing criteria: benchmark rating does not regress; `pnpm format:check` clean; no explanatory sentences.

**What to build:** A section has three states, not two: **matches** (dimmed check row, as B-67), **changes** (full row, as B-67), and **cannot match** (the report wants something the account lacks and Adapt cannot add it): a distinct row with a warning icon, not a check, no checkbox, the `n/m` chip in front and its expandable pill list of the missing items. Apply does not count it. A section that is partly matched and partly missing shows as **changes** for what can change, with the missing items listed under it as pills. The gem chip (artifact random lines Pyrrhic cannot express) moves onto the Artifacts row as a chip with its list; it is never free-floating. When every section is either matching or cannot-match, the top state reads the check only if nothing at all is missing; otherwise it shows the warning icon.

**Blocked by:** None.

- [ ] On the sample's fresh profile Equipment shows the warning state with `0/8`, not a check.
- [ ] After Apply and reopen, Equipment still shows the warning state; the others are checks; the top state is the warning, not the check.
- [ ] The gem chip is on the Artifacts row (or the Artifacts row, when that section matches).
- [ ] Dialog tests for the three states; screenshots at 1400x900 and 390x844 light and dark.
