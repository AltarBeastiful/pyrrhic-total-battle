---
type: reference
title: "Captain star ladders: the table against the hosted heroes schema 3 (2026-12-22)"
created: 2026-12-22
tags: [research, captains, data]
related: ['[[import-gaps-2026-12-19]]']
---

# Captain star ladders against the hosted stars

Run of `node scripts/captains-stars-compare.ts` (GET only, nothing written) on build `2026-12-21-dc490b2d0d20`, `heroes` schema 3. The hosted stars are the bonus AT each star and replace the star below, the same as the table's `stars[k - 1]` (star 1 is 0). A star that omits a stat gives 0 of it. Lines are matched by stat and by the unit list's member ids. Amanitore's table strength and health are read from the hosted `UNIT_POWER_IN_CLAN_MARCH` and `UNIT_HEALTH_IN_CLAN_MARCH`.

**No existing captain was changed.** Headline for the 30 captains whose ladders were hand-entered from TotalStack: **all 36 ladders (strength, health or special, 252 stars) match the hosted data exactly, 0 mismatches.** The 11 ladders of the six captains added from the hosted data (Artemisia, Attila, Boudica, Hannibal Barca, Montezuma, Joan of Arc) match by construction.

Three hosted ladders have no counterpart in the table, so they are not mismatches but gaps: Proscope strength and health, and Xi Guiying's second strength line, all on a list of 14 units the app has no scope key for (the same size as the scouts' list in the import-gaps Q3). Their table row is empty (Proscope) or holds the ranged line only (Xi Guiying). Nothing was added; the owner decides whether the engine learns that list.

Star `cost` (items and amount per star) is in the data and is not read: the table has no place for it.

50 ladders (captain × stat): 47 match on all 7 stars, 3 do not.

| Captain | Stat | Table, stars 1 to 7 | Hosted, stars 1 to 7 | Same |
| --- | --- | --- | --- | --- |
| Logos | strength | 0 · 5 · 5 · 15 · 15 · 35 · 35 | 0 · 5 · 5 · 15 · 15 · 35 · 35 | yes |
| Logos | health | 0 · 0 · 5 · 5 · 15 · 15 · 35 | 0 · 0 · 5 · 5 · 15 · 15 · 35 | yes |
| Aydae | strength | 0 · 15 · 15 · 45 · 45 · 105 · 105 | 0 · 15 · 15 · 45 · 45 · 105 · 105 | yes |
| Aydae | health | 0 · 0 · 15 · 15 · 45 · 45 · 105 | 0 · 0 · 15 · 15 · 45 · 45 · 105 | yes |
| Proscope | UNIT_POWER (list of 14 units, no key) | — | 0 · 15 · 15 · 45 · 45 · 105 · 105 | **no** |
| Proscope | UNIT_HEALTH (list of 14 units, no key) | — | 0 · 0 · 15 · 15 · 45 · 45 · 105 | **no** |
| Ingrid | strength | 0 · 15 · 15 · 45 · 45 · 105 · 105 | 0 · 15 · 15 · 45 · 45 · 105 · 105 | yes |
| Ingrid | health | 0 · 0 · 15 · 15 · 45 · 45 · 105 | 0 · 0 · 15 · 15 · 45 · 45 · 105 | yes |
| Brann | strength | 0 · 5 · 5 · 15 · 15 · 35 · 35 | 0 · 5 · 5 · 15 · 15 · 35 · 35 | yes |
| Brann | health | 0 · 0 · 5 · 5 · 15 · 15 · 35 | 0 · 0 · 5 · 5 · 15 · 15 · 35 | yes |
| Ye Ho-Sung | strength | 0 · 15 · 15 · 45 · 45 · 105 · 105 | 0 · 15 · 15 · 45 · 45 · 105 · 105 | yes |
| Ye Ho-Sung | health | 0 · 0 · 15 · 15 · 45 · 45 · 105 | 0 · 0 · 15 · 15 · 45 · 45 · 105 | yes |
| Bernard | strength | 0 · 15 · 15 · 45 · 45 · 105 · 105 | 0 · 15 · 15 · 45 · 45 · 105 · 105 | yes |
| Bernard | health | 0 · 0 · 15 · 15 · 45 · 45 · 105 | 0 · 0 · 15 · 15 · 45 · 45 · 105 | yes |
| Lucius | strength | 0 · 15 · 15 · 45 · 45 · 105 · 105 | 0 · 15 · 15 · 45 · 45 · 105 · 105 | yes |
| Lucius | health | 0 · 0 · 15 · 15 · 45 · 45 · 105 | 0 · 0 · 15 · 15 · 45 · 45 · 105 | yes |
| Brunhild | strength | 0 · 15 · 15 · 45 · 45 · 105 · 105 | 0 · 15 · 15 · 45 · 45 · 105 · 105 | yes |
| Brunhild | health | 0 · 0 · 15 · 15 · 45 · 45 · 105 | 0 · 0 · 15 · 15 · 45 · 45 · 105 | yes |
| Sofia | health | 0 · 2.5 · 5 · 10 · 15 · 25 · 35 | 0 · 2.5 · 5 · 10 · 15 · 25 · 35 | yes |
| Xi Guiying | strength | 0 · 5 · 5 · 15 · 15 · 35 · 35 | 0 · 5 · 5 · 15 · 15 · 35 · 35 | yes |
| Xi Guiying | UNIT_POWER (list of 14 units, no key) | — | 0 · 0 · 5 · 5 · 15 · 15 · 35 | **no** |
| Cleopatra | strength | 0 · 15 · 30 · 60 · 90 · 150 · 210 | 0 · 15 · 30 · 60 · 90 · 150 · 210 | yes |
| Alexander | strength | 0 · 40 · 40 · 120 · 120 · 280 · 280 | 0 · 40 · 40 · 120 · 120 · 280 · 280 | yes |
| Alexander | health | 0 · 0 · 40 · 40 · 120 · 120 · 280 | 0 · 0 · 40 · 40 · 120 · 120 · 280 | yes |
| Minamoto | strength | 0 · 40 · 40 · 120 · 120 · 280 · 280 | 0 · 40 · 40 · 120 · 120 · 280 · 280 | yes |
| Minamoto | health | 0 · 0 · 40 · 40 · 120 · 120 · 280 | 0 · 0 · 40 · 40 · 120 · 120 · 280 | yes |
| Ramses II | health | 0 · 15 · 30 · 60 · 90 · 150 · 210 | 0 · 15 · 30 · 60 · 90 · 150 · 210 | yes |
| Wu Zetian | strength | 0 · 40 · 40 · 120 · 120 · 280 · 280 | 0 · 40 · 40 · 120 · 120 · 280 · 280 | yes |
| Wu Zetian | health | 0 · 0 · 40 · 40 · 120 · 120 · 280 | 0 · 0 · 40 · 40 · 120 · 120 · 280 | yes |
| Amanitore | strength | 0 · 15 · 30 · 60 · 90 · 150 · 210 | 0 · 15 · 30 · 60 · 90 · 150 · 210 | yes |
| Amanitore | health | 0 · 15 · 30 · 60 · 90 · 150 · 210 | 0 · 15 · 30 · 60 · 90 · 150 · 210 | yes |
| Leonidas | strength | 0 · 40 · 40 · 120 · 120 · 280 · 280 | 0 · 40 · 40 · 120 · 120 · 280 · 280 | yes |
| Leonidas | health | 0 · 0 · 40 · 40 · 120 · 120 · 280 | 0 · 0 · 40 · 40 · 120 · 120 · 280 | yes |
| Hercules | armyStrengthAgainstEpicMonsters | 0 · 30 · 90 · 180 · 300 · 510 · 860 | 0 · 30 · 90 · 180 · 300 · 510 · 860 | yes |
| Beowulf | strength | 0 · 70 · 140 · 210 · 280 · 350 · 420 | 0 · 70 · 140 · 210 · 280 · 350 · 420 | yes |
| Beowulf | health | 0 · 70 · 140 · 210 · 280 · 350 · 420 | 0 · 70 · 140 · 210 · 280 · 350 · 420 | yes |
| Skadi | strength | 0 · 140 · 280 · 420 · 560 · 700 · 840 | 0 · 140 · 280 · 420 · 560 · 700 · 840 | yes |
| Skadi | health | 0 · 140 · 280 · 420 · 560 · 700 · 840 | 0 · 140 · 280 · 420 · 560 · 700 · 840 | yes |
| Heimdall | strength | 0 · 110 · 220 · 330 · 440 · 550 · 660 | 0 · 110 · 220 · 330 · 440 · 550 · 660 | yes |
| Artemisia | strength vs players | 0 · 30 · 60 · 120 · 180 · 300 · 420 | 0 · 30 · 60 · 120 · 180 · 300 · 420 | yes |
| Artemisia | health vs players | 0 · 30 · 60 · 120 · 180 · 300 · 420 | 0 · 30 · 60 · 120 · 180 · 300 · 420 | yes |
| Attila | strength | 0 · 21 · 42 · 84 · 126 · 210 · 294 | 0 · 21 · 42 · 84 · 126 · 210 · 294 | yes |
| Attila | health | 0 · 21 · 42 · 84 · 126 · 210 · 294 | 0 · 21 · 42 · 84 · 126 · 210 · 294 | yes |
| Boudica | strength | 0 · 30 · 60 · 120 · 180 · 300 · 420 | 0 · 30 · 60 · 120 · 180 · 300 · 420 | yes |
| Boudica | health | 0 · 30 · 60 · 120 · 180 · 300 · 420 | 0 · 30 · 60 · 120 · 180 · 300 · 420 | yes |
| Hannibal Barca | strength | 0 · 10.5 · 21 · 42 · 63 · 105 · 147 | 0 · 10.5 · 21 · 42 · 63 · 105 · 147 | yes |
| Hannibal Barca | health | 0 · 10.5 · 21 · 42 · 63 · 105 · 147 | 0 · 10.5 · 21 · 42 · 63 · 105 · 147 | yes |
| Montezuma | strength | 0 · 30 · 60 · 120 · 180 · 300 · 420 | 0 · 30 · 60 · 120 · 180 · 300 · 420 | yes |
| Montezuma | health | 0 · 30 · 60 · 120 · 180 · 300 · 420 | 0 · 30 · 60 · 120 · 180 · 300 · 420 | yes |
| Joan of Arc | health vs players | 0 · 22.5 · 45 · 90 · 135 · 225 · 315 | 0 · 22.5 · 45 · 90 · 135 · 225 · 315 | yes |
