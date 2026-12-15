---
type: reference
title: "B-48 Import report: before and after on every Adapt section"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-47-battle-report-import]]', '[[design-rules]]']
---

# B-48 Import report: before and after on every Adapt section

Status: `ready-for-agent`. Slice of [[B-47-battle-report-import]]; cite [[design-rules]] in any UI brief. Standing criteria: the benchmark rating does not regress, and every test runs on the TS and the kernel path.

**What to build:** Each Adapt section (target and march type, captains, artifacts, equipment, tier ranges) shows what it holds now and what Apply would make it, so the owner sees exactly what changes. Many captain level changes collapse into one expandable summary line. Stories 3, 4, 8.

**Blocked by:** None (can start immediately).

- [ ] Every ticked section shows before and after in the dialog; the dragon and tier lines already do.
- [ ] Captain level changes appear as one expandable summary line.
- [ ] A dialog test reads the lines for a known profile and the sample report; nothing is written until Apply.
