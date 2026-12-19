---
type: reference
title: "Import gaps, read-only run of 2026-12-19: brief for a tb-analyze session"
created: 2026-12-19
tags: [research, profile-import, tb-analyze, data]
related: ['[[B-80-player-profile-import]]', '[[B-72-research-data]]', '[[0010-player-profile-import-from-the-game]]']
---

# Import gaps: brief for a tb-analyze session

Names and ids only; no account values. Method: `planImport` (pure) on the owner's `~/Downloads/total-battle-profile.json` (`tb-trees-v2`, read 2026-12-18) against `pyrrhic-my-account-2026-10-07.json`; nothing applied or written. Game data: server build `2026-12-18-c5d9eba7334a`, the build already in `version.json`.

## Findings

1. **`pnpm data:fetch` is current and cannot close these gaps.** It reproduces the committed `equipment.json` (1405 rows) exactly. The server serves only artifacts, customizations, dragons, equipment, heroes, heroes_artifacts and talents. It has no research, Hall of Fame, monsters, clan or titles dataset.
2. **Not applied: 116 research, 35 clan, 1 Hall of Fame, 1 captain, 1 title, 10 artifact entries, 10 equipment entries**, all with reason `unknown`.
3. **Artifacts: a Pyrrhic bug, fixed on 2026-12-19.** Only 4 of the 10 are whole artifacts missing from the table: Shadow Dagger (scouts' strength and health, the only one with a possible battle effect), Mythril Pickaxe, Torch of Olympus and Chronoglyph (all non-combat). The other 6 were random lines on artifacts we have (Warden's Quiver ×2, Ruby Brooch, Knight of Dalarna, Valkyrie Diadem, Technobomb): the import matched the calculator's label ("Ranged strength and health") instead of the game's sentence ("Ranged units' strength and health"). It also broke Guardsmen's, Specialists' and Monsters' lines and the non-unit lines. Now `src/gameImport/artifactSentences.ts` maps each option id to the game's sentence, and `artifactLines.test.ts` places every option of every artifact at every rarity. On the owner's profile the artifact entries not applied went from 10 to 4.
4. **Equipment: all 10 are non-combat**, ids 4203, 4211, 4219 (mine, construction, research speed), 4300, 4316 (map mining, caravan, march speed), 4412, 4419, 4427, 4443 (Sklep damage, tar, storage). The table is right to leave them out; the import only labels them wrongly as `unknown`.
5. **Equipment: 624 combat pieces are absent from `equipment.json`.** The converter drops them because their unit list matches none of the 13 scope keys (`SCOPES` in `scripts/data-fetch.ts`). Unmapped lists: `19:1:9003`, `13:6:5001`, `13:11:5002`, `18:21:5070`, `201:71:888903`, `22:16:5018`, `30:105:4128`, `30:113:4135`, `110:31:4133`, `69:119:4134`, `2:3006:3007`, `2:3008:3009`, `171:11:8890000` and others, 48 to 96 pieces each. It is not known whether the owner wears any of them.
6. **Research table is thin.** `research.json` has 102 rows in 4 groups (armyModernization, clan, hallOfFame, monstersBoost) and only 2 Hall of Fame rows (800, 801). Of the profile's 250 `effects`, 21 match an effect id in the table.
7. **Research gaps that might touch a battle**, all else being economy, training, crypt, crafting, travel or fortification:
   - 6000 Monsters III, 5000 Monsters IV, 5001 Monsters' cost I, 5004 Monsters' march speed I.
   - Hall of Fame 802 Melee units' strength I.
   - 1706 Scouts' strength I, 1711 Scouts' health I.
   - Troop unlock techs: Archers, Spearmen, Riders I to IV; Swordsmen, Spies, Catapults, Siege engines.
   - Clan: Scouts' health I, Army carrying capacity I, March speed I, Troop training speed I, and 7 `%level%` fortification names whose placeholder is unresolved.
8. **Captain "Hero"** (id 1) and **title 375** have no table row.

## Requirements for the tb-analyze session

R1. Export one **effect table**: every `effectId` with its stat, unit-group (as unit ids, so the list resolves to a scope key) and value per level. The profile's `effects` list (250 ids, each with `source` and `count`) could then be checked directly against it.
R2. Extend the research dump to the **whole academy, Hall of Fame, Monsters and clan trees**: node id, name, tree, group, and per-level effect ids with their stats, including nodes that carry no stat (so "no effect" is stated, not absent).
R3. For each node in finding 7, state **whether it carries strength, health or double-damage** and on which units. Monsters III/IV and Hall of Fame 802 first.
R4. **Resolve the 7 `%level%` names** into real names and levels.
R5. Export **unit groups with unit names**, so each unmapped list in finding 5 is a named class and not a list of numbers.
R6. State what **Scouts** are in the army model (specialist, own scope, or outside a march), for 1706 and 1711 and Shadow Dagger.
R7. Say what **captain id 1 "Hero"** and **title 375** are, and whether a title carries army bonuses.
R8. Give **game ids to artifacts** (`heroes_artifacts` has them: ids 1 to 27) so the import stops matching by name.
R9. Keep the output **read-only and name-keyed**, with the server build and hash it was read from, so `data:check` can pin it.

## Questions for the owner

Q1. Which of the 624 combat pieces does the account wear or own? An equipment export for the account would answer it without a scope decision.
Q2. Do Monsters III and IV give a bonus, or only unlock tiers? Does the game screen show any figure on them?
Q3. Is Shadow Dagger relevant to any march or arena you plan (scouts in the formation)?
Q4. Should an economy or non-combat id be listed as `unknown` (a gap), or as `no battle effect` (quiet)? This changes the banner's tone: today 160 lines read as gaps and most are not.
Q5. Is "the report" the tb-analyze research and artifact export, or the Pyrrhic import report (B-80 "Final check")? Both need an update.

## Pyrrhic-side work this implies (not for tb-analyze)

- P1. Done 2026-12-19: artifact lines are matched on the game's sentence. A stable key (the server's `random_effects` effect id) would be sturdier still; it needs R8.
- P2. Add the 3 non-combat artifacts' and 7 non-combat pieces' ids to a "no battle effect" list, pending Q4.
- P3. Once R1 to R5 arrive: rebuild `research.json` (`pnpm data:research`), extend `SCOPES` only for lists R5 names, and re-run this plan; the benchmark must not regress, and the owner registers any new baseline.
- P4. Never Apply on the owner's own account during any of it (CLAUDE.md).
