---
type: reference
title: "B-52 Import report: drop a file onto the March section"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-47-battle-report-import]]', '[[design-rules]]']
---

# B-52 Import report: drop a file onto the March section

Status: `ready-for-agent`. Slice of [[B-47-battle-report-import]]; cite [[design-rules]] in any UI brief. Standing criteria: the benchmark rating does not regress, and every test runs on the TS and the kernel path.

**What to build:** The owner can drop a tba-analyze export onto the March section and the import dialog opens, besides the existing profile-menu entry. Story 1.

**Blocked by:** None (can start immediately).

- [ ] Dropping a JSON file on the March section opens the dialog with that report.
- [ ] Dropping something that is not a file does nothing.
- [ ] The refusal messages show for a wrong file, as with the picker.
