# 402 — the computation budget, scaled

37 armies planned over four marches: 15 of TotalStack’s, 22 of ours. Whole campaigns, worst opening, in percent against the same stop at today’s budget (×1), a mean over the stops present at both; a cost below 0 is cheaper. The rating is the app’s own. Times are one thread, several runs side by side.


## The plan’s own search (before the last-strike pass)

| budget | stops | better / same / worse rated | armies with a worse stop | stops gone / new | damage | least / most | silver | gold | mercs lost | coins | queue | rating mean | median | s an army |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ×1 | 120 | 0 / 120 / 0 | 0 | 0 / 0 | 0.00 | 0.00 / 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 1.01 |
| ×4 | 118 | 5 / 111 / 2 | 2 | 2 / 0 | 0.41 | -0.04 / 26.41 | 0.55 | 3.89 | 3.46 | 0.04 | 2.26 | -1.05 | 0.00 | 1.21 |

## The last-strike pass, on every normal stop

| budget | stops | better / same / worse rated | armies with a worse stop | stops gone / new | damage | least / most | silver | gold | mercs lost | coins | queue | rating mean | median | s an army |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ×0.25 | 118 | 19 / 26 / 73 | 34 | 1 / 1 | -0.51 | -10.17 / 17.16 | 0.18 | 0.22 | 0.43 | 0.56 | 0.76 | -0.71 | -0.06 | 0.22 |
| ×1 | 119 | 0 / 119 / 0 | 0 | 0 / 0 | 0.00 | 0.00 / 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.35 |
| ×4 | 119 | 80 / 24 / 15 | 11 | 0 / 0 | 0.80 | -2.08 / 16.24 | -0.13 | -0.35 | -0.84 | -0.84 | -0.57 | 1.10 | 0.10 | 0.89 |
| ×16 | 119 | 84 / 25 / 10 | 8 | 0 / 1 | 1.35 | -1.91 / 20.91 | -0.14 | -0.16 | -1.37 | -0.02 | -0.74 | 1.67 | 0.11 | 3.02 |
| ×64 | 119 | 86 / 24 / 9 | 6 | 0 / 1 | 1.61 | -1.88 / 23.16 | -0.17 | -0.23 | -0.97 | -0.48 | -0.77 | 1.90 | 0.15 | 11.50 |

## The Max damage search

| budget | stops | better / same / worse rated | armies with a worse stop | stops gone / new | damage | least / most | silver | gold | mercs lost | coins | queue | rating mean | median | s an army |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ×0.25 | 37 | 11 / 3 / 23 | 23 | 0 / 0 | -0.99 | -3.84 / 0.50 | -0.81 | -2.06 | -1.00 | 0.17 | -2.04 | -0.37 | -0.42 | 0.42 |
| ×1 | 37 | 0 / 37 / 0 | 0 | 0 / 0 | 0.00 | 0.00 / 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 1.64 |
| ×4 | 37 | 25 / 8 / 4 | 4 | 0 / 0 | 0.44 | -0.72 / 2.54 | -0.07 | 1.59 | 1.19 | 0.14 | -0.18 | 0.07 | 0.20 | 6.53 |
| ×16 | 37 | 26 / 6 / 5 | 5 | 0 / 0 | 0.68 | -0.69 / 4.25 | -0.45 | 2.50 | 1.48 | 0.21 | -0.65 | 0.23 | 0.37 | 26.19 |

## Against Swan Song’s army, first march, TotalStack’s accounts

| stop | budget | ahead on damage | damage mean | least / most | silver | gold | mercs lost | coins | queue |
|---|---|---|---|---|---|---|---|---|---|
| hardest normal | ×0.25 | 2 of 15 | -10.98 | -41.38 / 7.24 | -17.18 | -12.47 | -10.63 | -22.73 | -15.61 |
| hardest normal | ×1 | 2 of 15 | -10.11 | -39.90 / 6.81 | -17.23 | -12.46 | -10.63 | -21.97 | -15.87 |
| hardest normal | ×4 | 2 of 15 | -8.93 | -37.11 / 6.40 | -17.16 | -12.46 | -10.63 | -21.75 | -15.78 |
| hardest normal | ×16 | 3 of 15 | -7.62 | -37.57 / 7.22 | -17.19 | -12.46 | -10.63 | -17.50 | -15.87 |
| hardest normal | ×64 | 3 of 15 | -6.94 | -36.41 / 9.51 | -17.16 | -12.46 | -10.63 | -22.52 | -15.63 |
| Max damage | ×0.25 | 7 of 15 | 1.26 | -4.41 / 14.87 | 0.23 | -10.99 | -4.86 | 0.00 | 0.16 |
| Max damage | ×1 | 13 of 15 | 2.70 | -3.66 / 17.06 | -0.28 | -13.16 | -9.38 | 0.00 | -0.24 |
| Max damage | ×4 | 13 of 15 | 3.24 | -2.15 / 17.97 | -0.25 | -12.46 | -10.63 | 0.01 | -0.30 |
| Max damage | ×16 | 13 of 15 | 3.60 | -1.80 / 19.22 | -0.62 | -12.46 | -10.63 | 0.00 | -0.54 |

Costs in this table are medians, over the accounts where Swan Song’s army has that cost.

## Army by army: campaign damage · rating against today’s budget

| army | normal ×4 | normal ×16 | normal ×64 | Max ×4 | Max ×16 |
|---|---|---|---|---|---|
| TotalStack: Early account | -0.07 · -0.13 | 0.65 · 0.57 | 0.73 · 0.62 | 0.19 · 0.20 | 0.19 · 0.20 |
| TotalStack: One captain | -1.54 · -1.04 | -1.00 · -0.95 | 0.81 · 0.78 | 0.23 · 0.23 | 0.24 · 0.23 |
| owner 2026-10-07 | 0.16 · 0.18 | 0.21 · 0.21 | 0.22 · 0.21 | 0.44 · 1.22 | 0.44 · 1.22 |
| first-run army, monster tiers 3–7 at 20 000 dominance (hunte | 1.70 · 2.04 | 3.56 · 3.60 | 2.85 · 2.85 | -0.72 · -1.07 | -0.69 · -0.85 |
| his camp of 2026-09-19, the localStorage dump (4 975 / 2 180 | 0.02 · 0.01 | 0.02 · 0.02 | 0.02 · 0.02 | 0.00 · 0.00 | 0.00 · 0.00 |
| TotalStack: Mid account | 2.73 · 2.20 | 4.80 · 4.28 | 5.76 · 5.25 | 0.61 · 0.58 | 0.94 · 0.81 |
| TotalStack: Three captains | 6.33 · 6.34 | 9.49 · 9.62 | 9.45 · 9.42 | 0.30 · 0.31 | 0.91 · 1.57 |
| owner 2026-10-11 | 0.83 · 1.32 | 1.30 · 2.56 | 1.76 · 2.73 | 0.67 · 2.14 | 1.06 · 4.93 |
| the 4 000-leadership case of 2026-09-15 (TotalStack’s query; | 0.27 · 0.27 | 0.29 · 0.29 | 0.31 · 0.37 | 0.01 · 0.00 | 0.01 · 0.00 |
| his camp of 2026-09-19, as his message reads it (5 100 / 2 2 | 0.76 · 0.86 | 0.95 · 1.14 | 0.92 · 1.11 | 0.06 · 0.46 | 0.04 · 0.49 |
| TotalStack: Max account | 3.36 · 5.71 | 4.87 · 7.17 | 5.36 · 6.95 | 0.87 · 0.30 | 1.10 · 0.43 |
| TotalStack: Guardsmen captains | 0.58 · 1.17 | 0.99 · 1.56 | 1.18 · 1.86 | 0.38 · 0.30 | 0.67 · 0.73 |
| first-run army, Bear V ×1 (20 000 leadership) | 0.00 · 0.00 | 0.01 · 0.01 | 0.00 · 0.00 | 0.00 · 0.00 | 0.00 · 0.00 |
| 2026-09-17 export, its setup (7 000 leadership) | 0.49 · 0.47 | 0.56 · 0.55 | 0.55 · 0.46 | 0.12 · 0.11 | 0.20 · 0.21 |
| his TotalStack profile of 2026-09-19 (5 225 / 2 120 / 100 do | 0.21 · 1.20 | 0.21 · 1.19 | 0.22 · 1.17 | 0.10 · 0.10 | 0.10 · 0.10 |
| TotalStack: Siege engines | 3.63 · 3.65 | 4.49 · 4.28 | 6.82 · 6.99 | 0.62 · 0.65 | 1.62 · 1.78 |
| TotalStack: Split bonuses | 0.85 · 0.85 | 1.94 · 2.28 | 3.35 · 3.31 | 0.77 · 0.75 | 1.84 · 3.04 |
| first-run army, Bear V ×2 (20 000 leadership) | 0.02 · 0.02 | 0.02 · 0.02 | 0.02 · 0.03 | 0.08 · 0.11 | 0.07 · 0.10 |
| 2026-09-17 export, 12 000 leadership | 0.03 · 0.09 | 0.06 · 0.08 | 0.06 · 0.03 | 0.11 · 0.10 | 0.25 · 0.13 |
| his usual setup of 2026-09-19 (Aydae alone, 5 200 / 2 000 /  | -0.43 · -0.07 | 0.27 · 0.28 | 0.27 · 0.28 | 0.11 · 0.08 | 0.13 · 0.40 |
| TotalStack: T6 Mercenaries | 0.71 · 1.00 | 0.97 · 1.11 | 1.02 · 1.04 | 0.25 · 0.33 | 0.36 · 0.37 |
| TotalStack: Wide roster | 4.63 · 6.23 | 3.87 · 2.62 | 5.81 · 7.51 | 1.21 · 1.29 | 1.56 · 1.62 |
| first-run army, Bear V ×3 (20 000 leadership) | 0.01 · 0.00 | 0.02 · 0.01 | 0.02 · 0.01 | 0.00 · 0.00 | -0.04 · -0.03 |
| live account of 2026-09-18 (one hired type, 20 000 leadershi | 0.09 · 0.06 | 0.11 · 0.07 | 0.12 · 0.08 | 0.53 · 3.81 | 0.82 · 5.86 |
| his browser setup of 2026-09-24 (Aydae 50 ★3, 5 600 / 2 180  | 0.00 · 0.00 | 0.00 · 0.00 | 0.00 · 0.00 | 0.00 · 0.00 | 0.00 · 0.00 |
| TotalStack: T9 Mercenaries | 0.92 · 1.85 | 3.24 · 6.07 | 4.32 · 5.50 | 2.37 · 2.61 | 3.24 · 3.10 |
| TotalStack: Leadership only | 5.31 · 5.29 | 7.45 · 7.41 | 10.27 · 10.26 | 0.86 · 0.76 | 1.27 · 1.91 |
| first-run army, Bear V ×10 (20 000 leadership) | 0.24 · 0.68 | 0.32 · 0.77 | 0.29 · 1.21 | 0.00 · 0.00 | 0.00 · 0.00 |
| live account, evening (hunters 83, legionaries unlimited, ch | 0.15 · 0.58 | 0.17 · 0.41 | 0.14 · 0.17 | 1.78 · -6.37 | 1.78 · -6.37 |
| TotalStack: High Authority | 0.95 · 0.85 | 3.14 · 3.07 | 3.82 · 4.15 | 0.85 · 1.42 | 1.13 · 1.96 |
| TotalStack: Three enemy squads | 1.07 · 1.26 | 2.56 · 2.51 | 3.05 · 2.91 | 0.39 · 0.35 | 0.46 · 0.43 |
| first-run army, Epic Monster Hunter VI ×83 (20 000 leadershi | 0.00 · 0.00 | 0.01 · 0.00 | 0.01 · 0.01 | -0.02 · -0.02 | -0.01 · -0.01 |
| Aydae alone, 4 975 (one captain, four hired types — experime | 0.06 · 0.82 | 0.07 · 0.82 | 0.07 · 0.82 | 2.54 · -8.96 | 4.25 · -17.82 |
| TotalStack: Half Dominance | 0.73 · 0.75 | 4.04 · 4.02 | 2.94 · 2.75 | -0.04 · 0.20 | 0.10 · 0.27 |
| owner 10-22 | 1.35 · 2.56 | 1.81 · 2.32 | 2.30 · 2.99 | 0.58 · 0.49 | 0.79 · 0.38 |
| first-run army, monster tiers 3–5 at 900 dominance (hunters  | 0.00 · -0.22 | 0.06 · -0.15 | 0.07 · -0.14 | 0.12 · 0.00 | 0.30 · 1.13 |
| the owner’s live camp of 2026-09-18 (arbalesters 485, legion | 0.41 · 0.59 | 0.45 · 0.77 | 0.62 · 1.65 | 0.00 · 0.00 | 0.00 · 0.00 |
