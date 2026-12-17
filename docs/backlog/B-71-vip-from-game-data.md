---
type: reference
title: "B-71 Bonuses: no manual VIP figure"
created: 2026-12-17
tags: [backlog, bonuses, game-data, ready-for-agent]
related: ['[[design-rules]]']
---

# B-71 Bonuses: no manual VIP figure

Status: `ready-for-agent`.

Owner, 2026-12-17: no forms for bonuses the game data covers; VIP 8 is 4 %. `vip.json` is filled, so the manual VIP fallback (`sources.vipManual`, `vipNeedsManual`, its inputs and caveat, docs/data/README) goes. Cite [[design-rules]]. Standing criteria: benchmark rating does not regress; engine totals for an existing saved profile do not change unless the ticket says so; `pnpm data:check` and `pnpm format:check` clean; no explanatory sentences.

**Blocked by:** None.

- [ ] No VIP figure can be typed; only the level is chosen and the table value is shown.
- [ ] A stored profile with `vipManual` loads, keeps its level, and the field is dropped (schema migration, tested).
- [ ] A level with no table row gives 0 and says so with an icon, never a silent guess.
