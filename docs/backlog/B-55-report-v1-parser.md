---
type: reference
title: "B-55 Import report: read the pyrrhic-v1 format"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-47-battle-report-import]]', '[[design-rules]]']
---

# B-55 Import report: read the pyrrhic-v1 format

Status: `ready-for-agent`. Slice of [[B-47-battle-report-import]]; cite [[design-rules]] in any UI brief. Standing criteria: the benchmark rating does not regress, tests run on the TS and the kernel path where the engine is touched, and `pnpm format:check` is clean on every file you touch.

Context (2026-12-15): the owner's example report URL serves a different format, `format: "pyrrhic-v1"`, kept at `/home/remi/pyrrhic-notes/pyrrhic-v1-sample.json` (outside the repo; the URL itself carries an access token and is never written into the repo). Shape: `meta` (entry_id, type, result, created, decoder_version, game_data, state, target{id,name,level}), `attacker` (captains[{hero_id,name,slot,level,stars}], dragon, artifacts, equipment[{equipment_id,name,tier,slot_type,hero_id}], units[{unit_id,name,tier,traits,count_start,count_lost,strength,health}]), `bonuses_by_unit` (unit id -> strength_pct, health_pct, crit_pct, strength_vs_epic_monsters_pct, sources[{effect_id,name,stat,pct}]), `defender`, `steps` (side A/D strikes). Owner decision: add this format, make it the one the importer reads, and retire the old `document`+`names` export.

**What to build:** Replace the report parser's input with `pyrrhic-v1`: map it to the existing `BattleReport` shape so the Adapt, Bonuses and Battle order tabs work on the sample. Per-unit strength, health, crit and epic-monster strength come from `bonuses_by_unit` (exact, no summing of effects; this replaces the guessed `unit_stats` key of B-54). Equipment matching by effect uses each piece's lines from `bonuses_by_unit[*].sources` (matched by piece name); slot comes from `slot_type`, replacing the name-keyword `slotOf` guess of B-49. Strike order comes from the `steps` where `side` is A. The refusals stay: not this format, not a monster attack (`meta.type`), no battle steps (`meta.state`/empty `steps`). Unknown `decoder_version`/`game_data` imports with the out-of-date banner. Keep a trimmed copy of the sample as the test fixture.

**Blocked by:** None (can start immediately).

- [ ] The sample imports; Adapt, Bonuses and Battle order tabs show real values through the dialog test.
- [ ] Per-unit values equal `bonuses_by_unit` exactly, epic-monster strength included in the label of B-51.
- [ ] Unmatched equipment is listed with the real slot from `slot_type`.
- [ ] The three refusals and the stale-data banner are covered through the dialog.
