---
type: reference
title: "B-107 Citadel health missing for Lossless"
created: 2026-12-30
tags: [backlog, citadel, ready-for-agent]
related: ['[[B-100-citadel-losses]]', '[[design-rules]]']
---

# B-107 Citadel health missing for Lossless

Status: `ready-for-agent` (2026-12-30). Part of [[B-100-citadel-losses]].

**Blocked by:** [[B-106-citadel-lossless-gear]].

## What to build

With no lossless army, even after trying the player's gear, the page shows the health bonus at which one of their units would absorb the hits, beside the bonus it has now. Covers stories 24 to 26.

## Acceptance criteria

- [ ] Shown only when no lossless army was found with any owned loadout.
- [ ] Names only units the player has.
- [ ] At the health shown, the planner finds a lossless army (tested with invented units).
- [ ] Readable without sentences.
