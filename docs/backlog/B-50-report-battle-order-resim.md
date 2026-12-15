---
type: reference
title: "B-50 Import report: Battle order from Pyrrhic's own re-simulation"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-47-battle-report-import]]', '[[design-rules]]']
---

# B-50 Import report: Battle order from Pyrrhic's own re-simulation

Status: `ready-for-agent`. Slice of [[B-47-battle-report-import]]; cite [[design-rules]] in any UI brief. Standing criteria: the benchmark rating does not regress, and every test runs on the TS and the kernel path.

**What to build:** The Battle order tab runs the adapted army through Pyrrhic's strike order for the same march and sets it beside the report's, with the first divergence highlighted. Units the static selection table lacks, such as mercenaries, are placed correctly rather than dropped to the end. Stories 28, 29, 30 as narrowed by the 2026-12-15 decision (attacker side only).

**Blocked by:** None (can start immediately).

- [ ] The Pyrrhic column comes from the engine's order for the adapted army, not from a table sort.
- [ ] Mercenary and unlisted units appear in their real position.
- [ ] The assertion is written once and runs on both the TS and the kernel path.
- [ ] The benchmark rating does not regress.

## Dropped 2026-12-15

The strike-order table and `compareOrder` were removed (B-63): redundant with the hit board. Only the hit-order comparison (B-58) remains.
