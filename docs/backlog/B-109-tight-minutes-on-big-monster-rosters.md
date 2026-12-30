---
type: reference
title: "B-109 Tight takes minutes on big monster rosters"
created: 2026-12-30
tags: [backlog, performance, ready-for-agent]
related: ['[[0028-beating-swan-song]]']
---

# B-109 Tight takes minutes on big monster rosters

Status: `ready-for-agent` (2026-12-30).

## What happens

On TotalStack's "Max account" (`tools/theorycraft/384-swan-song.data.ts`, third entry) planned over one march, the Tight
raise of the "Merc saver" stop takes **334 s** in the kernel (`positionTrades(request, base, ['tight'])`); the three other
stops take 1 to 4 ms. That stop fields 14 monster types at 20 to 90 each and leaves almost all the dominance free, so
every monster slot of the search box is thousands wide. Generate prices every stop before it draws the march, so a player
with such an account waits for all of it.

## Acceptance criteria

- [ ] The raise search has a work limit counted in vectors or sweeps, never a clock, so every device answers the same.
- [ ] No golden and no benchmark row moves; only the owner registers a baseline.
- [ ] The "Merc saver" stop of the Max account is raised in under 100 ms, and never below the plan's own march.
- [ ] A test holds the limit on that account.
