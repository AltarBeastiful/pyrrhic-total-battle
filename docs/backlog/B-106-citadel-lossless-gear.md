---
type: reference
title: "B-106 Citadel gear for Lossless"
created: 2026-12-30
tags: [backlog, citadel, ready-for-agent]
related: ['[[B-100-citadel-losses]]', '[[design-rules]]']
---

# B-106 Citadel gear for Lossless

Status: `ready-for-agent` (2026-12-30). Part of [[B-100-citadel-losses]].

**Blocked by:** [[B-105-citadel-lossless]].

## What to build

The lossless search also tries the captains (at most three, with the hero), artifacts (at most three) and equipment the player owns, at their current levels, and shows the loadout with the army. Nothing is applied to the Bonuses. Covers stories 19 to 23.

## Acceptance criteria

- [ ] Loadouts hold only owned gear, imported or entered in the app.
- [ ] Captains limited to group or epic monster marches are never picked.
- [ ] The loadout is shown with the army; the player's Bonuses are unchanged.
- [ ] The planner receives loadouts already resolved to totals and stays pure.
- [ ] Loadouts are screened before armies are searched; search time is measured.
