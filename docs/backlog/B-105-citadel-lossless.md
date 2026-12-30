---
type: reference
title: "B-105 Citadel Lossless choice"
created: 2026-12-30
tags: [backlog, citadel, ready-for-agent]
related: ['[[B-100-citadel-losses]]', '[[design-rules]]']
---

# B-105 Citadel Lossless choice

Status: `ready-for-agent` (2026-12-30). Part of [[B-100-citadel-losses]].

**Blocked by:** [[B-102-citadel-choice-selector]].

## What to build

A **Lossless** choice, offered when an army exists that loses nothing, found by a search that counts only deaths (worst of the four fights), with the active bonuses. Covers stories 2, 3, 26 to 28. Experiment 400 has a deaths-only search that reached 4 dead with one Archdemon VI: start there.

## Acceptance criteria

- [ ] Offered only when no unit dies in any of the four fights, as the replay confirms.
- [ ] Uses only units and stock the player has; never names a mercenary to hire.
- [ ] Its fight log can be opened.
- [ ] A test with an invented army where lossless is possible finds it; one where it is not offers none.
- [ ] Search time is measured and written in the ticket.
