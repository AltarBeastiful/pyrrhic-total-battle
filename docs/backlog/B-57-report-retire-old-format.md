---
type: reference
title: "B-57 Import report: retire the document+names export"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-47-battle-report-import]]', '[[design-rules]]']
---

# B-57 Import report: retire the document+names export

Status: `ready-for-agent`. Slice of [[B-47-battle-report-import]]; cite [[design-rules]] in any UI brief. Standing criteria: the benchmark rating does not regress, tests run on the TS and the kernel path where the engine is touched, and `pnpm format:check` is clean on every file you touch.

Context (2026-12-15): the owner's example report URL serves a different format, `format: "pyrrhic-v1"`, kept at `/home/remi/pyrrhic-notes/pyrrhic-v1-sample.json` (outside the repo; the URL itself carries an access token and is never written into the repo). Shape: `meta` (entry_id, type, result, created, decoder_version, game_data, state, target{id,name,level}), `attacker` (captains[{hero_id,name,slot,level,stars}], dragon, artifacts, equipment[{equipment_id,name,tier,slot_type,hero_id}], units[{unit_id,name,tier,traits,count_start,count_lost,strength,health}]), `bonuses_by_unit` (unit id -> strength_pct, health_pct, crit_pct, strength_vs_epic_monsters_pct, sources[{effect_id,name,stat,pct}]), `defender`, `steps` (side A/D strikes). Owner decision: add this format, make it the one the importer reads, and retire the old `document`+`names` export.

**What to build:** Remove the old tba-analyze `document`+`names` parser path, its fixture, the `unit_stats` branch (B-54), the effect-summing comparison and the name-keyword slot guess, once pyrrhic-v1 is the only input. Update every test to the pyrrhic-v1 fixture and update the B-47 spec's Parsing and Bonus comparison paragraphs to say so. Run `prettier --write` on `src/report` and `src/ui/report` so `pnpm format:check` passes.

**Blocked by:** B-55.

- [ ] No code reads `document`, `names` or `unit_stats`.
- [ ] A file in the old format gets the "not a battle report Pyrrhic reads" refusal.
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and the report tests are green.
