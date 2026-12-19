---
type: reference
title: "B-91 Import: close the game-data gaps from the hosted datasets"
created: 2026-12-19
tags: [backlog, game-data, profile-import, done]
related: ['[[B-76-game-data-fetch]]', '[[B-72-research-data]]', '[[B-80-player-profile-import]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-91 Import: close the game-data gaps from the hosted datasets

Status: `done` (2026-12-19, branch import-game-data-gaps). Owner, 2026-12-19. Follows ADR-0010 (game data is built in, the profile is never bundled, no network call at run time). Rules: CLAUDE.md. Standing criteria: the benchmark never regresses (only the owner registers a baseline); tests are written once and run on both paths; `pnpm data:check`, typecheck, lint, `pnpm format:check`, tests and build pass; UI follows `docs/design-rules.md`.

**Blocked by:** None for phases 1 and 2. Phase 3 is a census only. Anything that needs the owner's answers is listed in "Open owner calls" and is not built here.

Evidence: the read-only run of 2026-12-19 and the hosted-data check are in `docs/research/import-gaps-2026-12-19.md` (its findings 1, 6, 7 and R1 to R9 predate the corrections below; read this ticket first). The artifact line fix is already on main (b743a3a).

## Problem Statement

I import my game account and Pyrrhic tells me which lines it could not place. On the 2026-12-18 read that is 116 research, 35 clan, 1 Hall of Fame, 1 captain, 1 title, 4 artifacts and 10 equipment lines, all reading "unknown". Most are harmless (economy, crypts, training, travel), but they are mixed with the few that are not, so I cannot tell which gaps could change a march. Three real holes remain: titles have no game ids, so none of my 67-of-248 army-stat titles can be applied; the research table is hand-built and has 102 rows, so a research id outside it is invisible; and 624 equipment pieces with army stats are dropped at build time because their unit list is not one of the 13 scope keys, so I do not know whether my equipment totals are low.

## Solution

Game data comes from the crypts server's hosted datasets, which already hold what was missing: `talents` (every tech tree, with effect ids and unit ids) and `titles` (248 titles with effects). Pyrrhic builds its titles and research tables from them, pinned on the same build and hash as the equipment, so an id in my profile is found by its game id. The import then separates three things that look alike today: an id with an army effect that I could not place (a gap), an id the game knows that has no army effect (quiet), and an id the game data does not know (listed as before). For equipment, a census of the 624 dropped pieces says, per unit list, which known scopes it is made of, so the owner can decide what the engine should learn.

## User Stories

1. As a player, I want my title applied by its game id, so that a title that gives my army strength or health is counted in my battle bonuses.
2. As a player, I want a title with no army effect (such as "Crypt Delver", a crypt and leadership title) to import quietly, so that it is not listed as a gap.
3. As a player, I want a title the game data does not know listed as not applied, so that a missing row is visible and never guessed.
4. As a player with titles saved before this change, I want my saved title selections to still load and resolve to the game's ids, so that I lose nothing.
5. As a player, I want the two internal test titles with no name ignored, so that they never show up as choices or gaps.
6. As a player, I want the Hall of Fame matched on its effect and not its label, so that "Melee units' strength I" (id 802, which only gives building speed, tech speed and hero leadership) is not shown as a missing strength bonus.
7. As a player, I want the Hall of Fame levels that give strength (800) and health (801) to keep counting exactly as before, so that my totals do not move.
8. As a player, I want Monsters III and Monsters IV known as "no effect, only unlocks tiers", so that they are not listed as possible gaps.
9. As a player, I want every research and clan id that has no army effect recognised as known and quiet, so that the gaps list shows only what could matter.
10. As a player, I want a research id the game data does not know still listed as not applied, so that a changed game cannot slip through.
11. As a player, I want the fortification techs whose names carry an unresolved `%level%` shown with their real level, so that the list reads without placeholders.
12. As a player, I want the fortification and Clan Capital techs recognised as not affecting a crypt or field battle, so that they do not look like gaps.
13. As a player, I want research effects read as the game writes them (per level, effect id, stat, unit ids), so that no figure is typed by hand.
14. As a player, I want a research effect on a unit list the app has no scope for (the scouts' techs 1706, 1711 and the clan scouts' health 10105) reported with its unit count and not silently dropped, so that I can decide whether it matters.
15. As a player, I want the build and hash of every table shown and checked, so that I know which game version my numbers come from.
16. As a player, I want `pnpm data:fetch` to refuse a dataset on a schema it does not know, so that a changed server never produces a wrong table.
17. As a player, I want `pnpm data:fetch` to refuse datasets from different game-data hashes, so that titles, research and equipment never mix two builds.
18. As a player, I want the fetch to send only GET requests to the public endpoints, and CI and tests never to call the server, so that nothing leaks and builds are reproducible.
19. As a player, I want the same server answer to give the same bytes twice, so that a refresh shows only real changes in git.
20. As a player, I want the unmapped equipment lists named by what they are made of (known scopes, or a class the app has no scope for), so that the owner knows what the engine would have to learn.
21. As a player, I want each of the 624 dropped pieces counted per unit list, so that I can see how much equipment is affected.
22. As a player, I want the census to say which dropped pieces I actually wear or own, when an equipment export is given, so that I can judge whether my equipment totals are low.
23. As a player, I want a union list (such as group 25202, mostly top-tier guardsmen plus witches, frozen wardens and hunter and event units) matched by its member ids and not by its size and end units, so that two different lists never share a key.
24. As a player, I want no scope key guessed for a list that is not exactly a known one, so that "the game wins" and nothing is mislabelled.
25. As a player, I want the import banner to separate "could not place, may matter" from "no battle effect", so that the gap count means something.
26. As a player, I want the quiet ids still available behind a fold in the details window, so that nothing is hidden.
27. As a player, I want colour never to carry the difference between a gap and a quiet line, so that the details read on any screen.
28. As a player, I want Apply, Undo and Auto apply to behave exactly as before for the categories that did not change, so that nothing else moves.
29. As a player, I want the import to touch only what the profile contains, so that the titles I own and the ones I do not are never confused.
30. As a maintainer, I want the build to fail loudly when a stat in the hosted data is one the converter does not know and that could be an army stat, so that a new game stat is never dropped without notice.
31. As a maintainer, I want the dropped non-army stats counted by name in the fetch output, so that a refresh shows what was left out.
32. As a maintainer, I want tests that use invented server answers and invented profiles, so that no real export is committed.
33. As a maintainer, I want the docs to say where titles and research now come from and how to refresh them, so that the next refresh needs no archaeology.
34. As a maintainer, I want the old hand-built research script and its table documented as superseded once the new build matches it on the rows we already had, so that there is one source.
35. As the owner, I want a written list of the questions only I can answer, so that nothing waits on a guess.

## Implementation Decisions

**Phase 1: titles by game id.**
- The game-data fetch reads one more dataset, `titles` (schema 1), under the same index, origin and hash checks as equipment and customizations. A dataset on another schema, another origin or another hash stops the fetch.
- The titles table is keyed by the game's numeric title id. Each row keeps the game name, and the army effects mapped through the same stat mapping as equipment (unit power is strength, unit health is health, unit crit is double-damage chance; every other stat is dropped and counted by name). A unit list is read as one of the app's scope keys only when it is exactly a known list, matched by member ids. Titles with no name (302, 303) are not rows.
- Today's 28 hand-entered titles keep their string ids as aliases to the game id, as equipment does, so saved profiles load. The one with no server match (a title named "Noble Governor") keeps its row and is flagged in the fetch output, never deleted silently.
- A title row with no army stat is kept as a known row with an empty bonus. The import places a title by game id; a title id absent from the table is listed as not applied (reason unknown), as today.
- The owned-title list in the profile stays untouched except for ids now resolvable; ids still unresolved are left as they are.

**Phase 2: research from the `talents` dataset.**
- The research table is built from the `talents` dataset by joining on tech id. Per level it takes the effect id, the stat and the unit ids, and the coefficient B read as one ten-thousandth (10050 is +0.5 %). Hall of Fame, army modernization, Monsters boost and clan techs that carry an army stat are rows with their bonus per level, as today.
- Matching is by effect, never by name: the Hall of Fame row whose label says strength but whose effects are building speed, tech speed and leadership carries no army bonus. The existing rows (800 strength, 801 health, and all current ones) must produce the same totals to the unit; this is the acceptance check for replacing the hand-built script.
- Every other tech id the hosted data has is recorded as known in a compact id list (ids only, no rows), split into "no army effect" and "army effect on a unit list the app has no scope for". The import uses it to name three outcomes: placed, known and quiet, and not applied. Monsters III and IV (no effect, only unlock tiers) are in the quiet list.
- Techs that act only on a Clan Capital or Clan Fort (the `%level%` fortification techs, levels 3 to 7 by order) are known, quiet, and shown with their level.
- Effects on a unit list the app has no scope for (scouts: 14 unit ids) are not applied and are listed with the unit count. Whether to carry them is an open owner call (Q3), not decided here.
- The import's plan keeps its pure shape: it reads the profile and the built tables and returns changes plus not-applied lines. A new reason, "no battle effect", sits beside "unknown" and "level". The banner counts only the gaps; the details window shows the quiet lines folded.

**Phase 3: equipment scope census (no engine change).**
- A read-only census, run by a script, takes the hosted equipment dataset and, for every unit list the converter drops, reports: member count, which known scope keys it equals or is a union of, which known unit classes it is (for example ranged guardsmen, melee specialists, giants), pieces affected and stats carried. It also reports, when given an equipment export, which dropped pieces the account holds. Output goes to `docs/research/` as a table; nothing is written to the app tables.
- Scope matching in the converter changes from "number of units, first unit, last unit" to the exact member set, so two lists with the same ends can never be confused. A list equal to a known scope by members maps to that key; anything else stays dropped and counted.
- No scope key is added and no engine behaviour changes in this ticket. Whether the engine should learn intersections such as ranged guardsmen is the owner's call after the census.

**Cross-cutting.**
- The pinned build and hash are written to the version file for every dataset the app now reads, and the check refuses a mix.
- The data docs describe the three datasets, the refresh command and the quiet-id lists.
- Dates, ids and counts in this ticket come from the 2026-12-18 build (`c5d9eba7334a`).

## Testing Decisions

- A good test drives external behaviour only: what the tables contain after a build, and what the plan returns for a profile. It does not look at how a converter is written.
- **Seam 1: the fetch.** `fetchGameData` with an injected `get` and a small invented server answer for each dataset. Titles: a title with an army stat reads strength and health on the right scope; a title with only crypt and leadership effects is a known row with an empty bonus; a nameless title is not a row; an unknown stat is dropped and counted. Research: B read as a ten-thousandth; matching by effect (the mislabelled Hall of Fame row carries no army bonus); a tech with no effect is in the quiet list; a unit list with no scope is counted and reported; two lists with the same size and ends but different members are not confused. Schema, origin and hash mismatches stop the fetch. Two runs give the same bytes.
- **Seam 2: `planImport(game, saved)`.** Invented profiles only (the invented fixtures of the import tests). A title id resolves and applies; a title with no army stat is quiet; an unknown id is listed unknown; a known no-effect research id is "no battle effect", not unknown; Monsters III and IV are quiet; a fortification tech shows its level. The totals for the research rows we already had are unchanged to the unit.
- Prior art: the converter tests for equipment and customizations (invented server fixture, deterministic bytes) and the import tests (`artifacts`, `equipment`, `account`, `frames`) with the invented profiles; the artifact line test that places every option of every artifact at every rarity is the model for table-driven coverage here.
- Tests are written once and run on both the TypeScript and kernel paths wherever the engine is involved; the import and converters are pure, so they have no separate kernel path.
- The benchmark is untouched; a baseline is registered only by the owner.

## Out of Scope

- Any engine change: a scope for scouts, ranged or melee guardsmen, or intersections. The census informs that decision; it is not part of this ticket.
- Importing Shadow Dagger, and carrying the scouts' techs (1706, 1711, clan 10105): both wait on whether scouts take part in a march (Q3).
- Whether the owner's captain "Hero" (id 1, 600 levels, all empty effects) needs a row: it has no army effect, so it is quiet.
- Mythril Pickaxe, Torch of Olympus, Chronoglyph and the other non-combat artifacts: no battle effect, quiet only.
- The units dataset. Unit names and traits come from the 2026-11-19 client files until a hosted one exists.
- Earn conditions of titles; the hosted data carries only the shown source line.
- Applying an import on the owner's own signed-in account; never done while testing (CLAUDE.md).

## Further Notes

- Corrections this ticket rests on (all checked against the hosted data on 2026-12-19): the server's `talents` dataset holds every tech tree, so research does not need a new export; `titles` is live (248 rows on the pinned build); the hosted unit list 25202 is a union of listed units, not one class; titles do carry army stats (67 of 248).
- Open owner calls, not decided here: **Q1** which of the 624 pieces the account wears (an equipment export answers it); **Q3** whether scouts take part in marches or Arena formations (decides Shadow Dagger and the scouts' techs); **Q4** whether a known id with no army effect shows as "no battle effect" (the default in this ticket, banner quiet) or stays "unknown"; **Q5** whether "the report" is the tb-analyze export or the B-80 "Final check" (both need an update, this ticket updates the latter).
- Suggested order: phase 1 (titles) is the smallest and gives the first real gain; phase 2 replaces the hand-built research and must match the old totals before the old script is retired; phase 3 is read-only and can run in parallel.
- Related docs to update on completion: B-80 "Final check" known gaps (titles, Hall of Fame 802, the layering slip is already fixed for artifacts), `docs/data/README.md`, and `docs/research/import-gaps-2026-12-19.md`.
