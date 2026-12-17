---
type: reference
title: "B-72 Data: academy research and clan technologies table"
created: 2026-12-17
tags: [backlog, bonuses, game-data, ready-for-agent]
related: ['[[B-71-vip-from-game-data]]']
---

# B-72 Data: academy research and clan technologies table

Status: `ready-for-agent`.

Owner, 2026-12-17: the game data should drive these bonuses. Source: the recon dump `/home/remi/projects/tb-analyze/recon/work/talents/talents.json` (read only), which `scripts/talents-convert.ts` reads for hero trees and whose research and clan branches it leaves out. Build `src/data/tables/research.json` the same way (generated, `pnpm data:research <dump>`, schema, data:check, docs/data): every academy research and clan technology node that changes an army strength, health or double-damage figure, with its game effect ids, name, tree, group (academy, army modernization, monsters boost, clan) and the total bonus per level as BonusKeys. Unknown stats throw, naming the node. Cite [[design-rules]]. Standing criteria: benchmark rating does not regress; engine totals for an existing saved profile do not change unless the ticket says so; `pnpm data:check` and `pnpm format:check` clean; no explanatory sentences.

**Blocked by:** None.

- [ ] The table is generated, validated and documented; no node with an army bonus is silently skipped.
- [ ] The research lines listed in the two sample reports ("Guardsmen's strength III, research level 20" = 85, and so on; effect ids in `bonuses_by_unit[].sources`) each match a node and level of the table (test against `src/report` fixtures).
