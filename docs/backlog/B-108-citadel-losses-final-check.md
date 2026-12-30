---
type: reference
title: "B-108 Citadel losses: final check"
created: 2026-12-30
tags: [backlog, citadel, ready-for-agent]
related: ['[[B-100-citadel-losses]]', '[[design-rules]]']
---

# B-108 Citadel losses: final check

Status: `ready-for-agent` (2026-12-30). Part of [[B-100-citadel-losses]].

**Blocked by:** [[B-103-citadel-more-mercs-monsters]], [[B-104-citadel-merc-share]], [[B-107-citadel-missing-health]].

## What to build

The whole of B-100 checked together: citadel benchmark cases with and without one big mercenary, a timed Generate in a browser, and the known gaps written down.

## Acceptance criteria

- [ ] Citadel benchmark cases exist; existing rows do not move; only the owner registers a baseline.
- [ ] Generate is timed in a browser; a port to the kernel is filed only if it is too slow.
- [ ] The docs list the known gaps, including fight rules checked against one in-game report.
- [ ] The owner is asked for a battle report of a real lossless attack.
