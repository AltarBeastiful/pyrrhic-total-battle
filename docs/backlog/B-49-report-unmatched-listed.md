---
type: reference
title: "B-49 Import report: list what could not be matched or expressed"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-47-battle-report-import]]', '[[design-rules]]']
---

# B-49 Import report: list what could not be matched or expressed

Status: `ready-for-agent`. Slice of [[B-47-battle-report-import]]; cite [[design-rules]] in any UI brief. Standing criteria: the benchmark rating does not regress, and every test runs on the TS and the kernel path.

**What to build:** The Adapt tab names each equipment piece it could not match and each artifact random line Pyrrhic cannot express, instead of a bare count. The coverage line reads like "7 of 8 pieces matched, 1 missing". Stories 12, 15, 17.

**Blocked by:** None (can start immediately).

- [ ] Unmatched pieces are listed by name and slot.
- [ ] Random lines that map to no option are listed with their stats and the artifact they belong to.
- [ ] A dialog test covers a profile that matches some pieces and misses others.
