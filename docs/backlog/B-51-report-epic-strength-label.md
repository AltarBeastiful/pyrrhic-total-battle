---
type: reference
title: "B-51 Import report: label the target-specific strength"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-47-battle-report-import]]', '[[design-rules]]']
---

# B-51 Import report: label the target-specific strength

Status: `ready-for-agent`. Slice of [[B-47-battle-report-import]]; cite [[design-rules]] in any UI brief. Standing criteria: the benchmark rating does not regress, and every test runs on the TS and the kernel path.

**What to build:** The Bonuses tab labels the artifacts' strength against epic monsters that is folded into strength, so a reader knows that part only counts against this target. Story 25.

**Blocked by:** None (can start immediately).

- [ ] A strength row says how much of it is target-specific.
- [ ] The label is absent on a march that is not against an epic monster.
- [ ] A dialog test covers both.
