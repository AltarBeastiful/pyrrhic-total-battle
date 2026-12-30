---
type: reference
title: "B-109 Tight takes minutes on big monster rosters"
created: 2026-12-30
tags: [backlog, performance, done]
related: ['[[0028-beating-swan-song]]']
---

# B-109 Tight takes minutes on big monster rosters

Status: **done** (2026-12-30).

## What happens

On TotalStack's "Max account" (`tools/theorycraft/384-swan-song.data.ts`, third entry) planned over one march, the Tight
raise of the "Merc saver" stop takes **334 s** in the kernel (`positionTrades(request, base, ['tight'])`); the three other
stops take 1 to 4 ms. That stop fields 14 monster types at 20 to 90 each and leaves almost all the dominance free, so
every monster slot of the search box is thousands wide. Generate prices every stop before it draws the march, so a player
with such an account waits for all of it.

## What was done

`raisePairwise` read every pair of stacks whole, from 65 starts. Two limits, for the two Tight positions only, counted in
work and never in time (`RAISE_BUDGET`, `PAIR_WHOLE`, `PAIR_SIDE`, `PAIR_FINER` in `kernel/assembly/index.ts`):

- no new start once 400,000 vectors are scored, and the one under way stops; the first descent is always finished;
- a pair of over 100 vectors is read on a grid of 5 steps a side, refined by 3 around its best down to single units.

| stop, over one march | before | after |
|---|---|---|
| Max account, Merc saver | 334 s | 1.0 s |
| our army with monsters 3 to 7 at 20,000 dominance, Merc saver | 391 s | 0.4 s |
| High Authority, Merc saver | 38 s | 0.6 s |
| T9 Mercenaries, Merc saver | 26 s | 1.0 s |

Of 155 stops compared before and after (benchmark armies, TotalStack's accounts, the owner's exports), 154 have the same
rating and one goes from 94.92 to 94.81 (the 391 s one). The slowest of 167 stops takes 1.0 s. No march of the goldens
moves: six rows of `raise.json` and `raise-kernel.json` hold a new `scored`, the count of vectors read.

## Acceptance criteria

- [x] The raise search has a work limit counted in vectors, never a clock, so every device answers the same.
- [x] No benchmark row and no golden march moves.
- [ ] The "Merc saver" stop of the Max account is raised in under 100 ms: **not met**, it takes 1.0 s.
- [x] It is never below the plan's own march, and a test holds the limit on that account (`tests/kernel/last-strike.test.ts`).
