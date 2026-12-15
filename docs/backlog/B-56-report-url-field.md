---
type: reference
title: "B-56 Import report: a URL field with a drop-the-file fallback"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-47-battle-report-import]]', '[[design-rules]]']
---

# B-56 Import report: a URL field with a drop-the-file fallback

Status: `done`. Slice of [[B-47-battle-report-import]]; cite [[design-rules]] in any UI brief. Standing criteria: the benchmark rating does not regress, tests run on the TS and the kernel path where the engine is touched, and `pnpm format:check` is clean on every file you touch.

Context (2026-12-15): the owner's example report URL serves a different format, `format: "pyrrhic-v1"`, kept at `/home/remi/pyrrhic-notes/pyrrhic-v1-sample.json` (outside the repo; the URL itself carries an access token and is never written into the repo). Shape: `meta` (entry_id, type, result, created, decoder_version, game_data, state, target{id,name,level}), `attacker` (captains[{hero_id,name,slot,level,stars}], dragon, artifacts, equipment[{equipment_id,name,tier,slot_type,hero_id}], units[{unit_id,name,tier,traits,count_start,count_lost,strength,health}]), `bonuses_by_unit` (unit id -> strength_pct, health_pct, crit_pct, strength_vs_epic_monsters_pct, sources[{effect_id,name,stat,pct}]), `defender`, `steps` (side A/D strikes). Owner decision: add this format, make it the one the importer reads, and retire the old `document`+`names` export.

**What to build:** Add a URL input to the import dialog (and the profile menu entry) that fetches the report in the browser. The example host used to send no `Access-Control-Allow-Origin` header and answer OPTIONS with 405; the owner fixed it on 2026-12-15 (`Access-Control-Allow-Origin: *`, OPTIONS answers 204), so the browser fetch works. A host that still blocks is the fallback: on any fetch failure show "The site blocks this fetch. Download the file and drop it here." and keep the file picker and drop zone in view. No proxy. Stories 37 and 38.

**Blocked by:** None (the fetched text goes through the same path as a dropped file).

- [x] A URL that fetches fills the dialog exactly as a dropped file does.
- [x] A blocked or failed fetch shows the fallback message, never an unexplained error.
- [x] Tests stub `fetch` for both outcomes; no real network.
