---
type: reference
title: "B-76 Game data: fetch and build the crypts datasets into the app"
created: 2026-12-18
tags: [backlog, game-data, profile-import, ready-for-agent]
related: ['[[B-77-profile-import-plan]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-76 Game data: fetch and build the crypts datasets into the app

Status: `ready-for-agent`. Owner, 2026-12-18. Follows ADR-0010 (game data is built in, never read at run time).

**Blocked by:** None.

`pnpm data:fetch` reads `https://crypts.92.5.91.253.sslip.io/api/gamedata/latest.json` (index: build, game_data hash, datasets with url, schema, schema_version) and the datasets `equipment` (v1), `customizations` (v2), plus `dragons`, `heroes`, `artifacts` where the app already has a table, and writes them into `src/data/tables/` in the app's own format (percent as shown). It records the build and hash in `version.json`. The snapshot is committed. No test and no CI step calls the server.

- Equipment: the game's pieces keyed by game id (number): name, slot, quality 1..8, set id and name, effects per piece (`stat`, `percent`, scope from `unit_group`/`unit_groups`). Stat mapping: UNIT_POWER strength, UNIT_HEALTH health, UNIT_CRIT double-damage chance. Scope: map unit ids to the 13 keys (army, melee, ranged, mounted, flying, engineers, guardsmen, specialist, monster, beast, giant, elemental, dragon); no unit list = army. Other stats (speeds, storage) are dropped.
- Old equipment string ids (`guardsmens-courage`...) stay as aliases (an alias table) so saved equipment entries load; a saved entry maps to a game id at the same quality. Sets are grouping only, no bonus.
- Customizations: frames, skins and clan appearances with additive percent and scope.
- `docs/data/README.md`: where each table comes from and how to refresh. A check (`data:check`) validates shape and warns when the snapshot's schema versions differ from what the converter knows.

- [ ] Running the script against a saved copy of the server's answer (a small invented fixture in `tests/`) writes the tables deterministically (two runs, same bytes).
- [ ] Equipment piece 4002 (uncommon hammer) reads strength 5, health 5 on every guardsman-and-monster scope the data names; unknown stats are dropped.
- [ ] A saved profile with the old equipment ids still loads and resolves to game ids.
- [ ] `pnpm data:check`, typecheck, lint, format, tests, build pass; benchmark untouched.
