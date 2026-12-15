---
type: reference
title: "B-54 Import report: prefer a ready per-unit table when the export has one"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-47-battle-report-import]]', '[[design-rules]]']
---

# B-54 Import report: prefer a ready per-unit table when the export has one

Status: `ready-for-agent`. Slice of [[B-47-battle-report-import]]; cite [[design-rules]] in any UI brief. Standing criteria: the benchmark rating does not regress, and every test runs on the TS and the kernel path.

**What to build:** When the export carries a per-unit strength, health and crit table, the Bonuses tab uses it instead of summing effects. Story 27.

**Blocked by:** None, but it cannot be checked end to end until tba-analyze emits the table.

- [ ] A fixture with the table gives the Bonuses tab its exact values.
- [ ] A fixture without it behaves as today.
- [ ] Parsing is covered through the dialog.
