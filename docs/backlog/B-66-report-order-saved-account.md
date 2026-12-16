---
type: reference
title: "B-66 Import report: Battle order ranks the fought army with the saved account's bonuses"
created: 2026-12-16
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-58-report-hit-order]]', '[[B-63-report-order-compact]]', '[[design-rules]]']
---

# B-66 Import report: Battle order ranks the fought army with the saved account's bonuses

Status: `ready-for-agent`. Owner, 2026-12-16: the Battle order tab is meant to show the kill order Pyrrhic computes for the stacks in the left column (the report's army, at the report's counts) **with the bonuses of the saved account**, against the report's own order. Today `compareHitOrder` is given the request of the *adapted* scenario (the report's captains, artifacts and gear applied virtually), so the right column does not use the saved account. Cite [[design-rules]]. Standing criteria: benchmark rating does not regress; the ordering assertions are written once and run on the TS and the kernel path; `pnpm format:check` clean; no explanatory sentences.

**What to build:** Build the order tab's request from the saved profile and the active setup as stored (the same request the battle summary's HP profile is built from), not from `adaptScenario`. Counts stay the report's. Ticking or unticking Adapt sections must not change the Battle order tab. The other tabs are unchanged (Bonuses still compares on the adapted scenario).

**Blocked by:** None.

- [ ] Battle order does not change when Adapt sections are ticked or unticked.
- [ ] A test with an account whose health bonus differs from the report's setup shows the right column ordered by the saved account's health per unit (count x health), on both paths.
- [ ] With the account's setup equal to the report's, the column is what it was before.
- [ ] A screenshot on the sample at 1400x900 shows the tab renders as before.
