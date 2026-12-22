---
type: reference
title: "Import gaps, read-only run of 2026-12-19: findings and open owner calls"
created: 2026-12-19
tags: [research, profile-import, tb-analyze, data]
related: ['[[B-80-player-profile-import]]', '[[B-72-research-data]]', '[[0010-player-profile-import-from-the-game]]', '[[B-91-import-hosted-game-data-gaps]]', 'equipment-scope-census-c5d9eba7334a']
---

# Import gaps: findings and open owner calls

Names and ids only; no account values. Updated 2026-12-19 after B-92 to B-97: the first version of this file asked tb-analyze for exports; the hosted datasets turned out to hold them, so those requests are gone. Method of the run: `planImport` (pure) on the owner's `~/Downloads/total-battle-profile.json` (`tb-trees-v2`, read 2026-12-18) against `pyrrhic-my-account-2026-10-07.json`; nothing applied or written. Game data: server build `2026-12-18-c5d9eba7334a`, the build already in `version.json`.

## Findings (corrected)

1. **`pnpm data:fetch` is current, and the server has more than first read.** It reproduces the committed `equipment.json` (1405 rows) exactly. The server serves artifacts, customizations, dragons, equipment, heroes, heroes_artifacts, talents and titles. `talents` holds every tech tree (academy, Hall of Fame, Monsters, clan), and `titles` holds the titles with their effects. Research and titles are now built from them (B-93, B-95), pinned on the same build and hash as equipment. The first version of this file said the server had no research or titles dataset: that was wrong.
2. **Not applied on the 2026-12-18 read: 116 research, 35 clan, 1 Hall of Fame, 1 captain, 1 title, 10 artifact entries, 10 equipment entries**, all with reason `unknown`. After the corrections, an id the game knows that has no army effect reads "no effect" and is not a gap; titles resolve by game id; the artifact entries are 4.
3. **Artifacts: a Pyrrhic bug, fixed on 2026-12-19** (b743a3a). Only 4 of the 10 are whole artifacts missing from the table: Shadow Dagger (scouts' strength and health, the only one with a possible battle effect), Mythril Pickaxe, Torch of Olympus and Chronoglyph (all non-combat). The other 6 were random lines on artifacts we have: the import matched the calculator's label instead of the game's sentence. `src/gameImport/artifactSentences.ts` now maps each option id to the game's sentence and `artifactLines.test.ts` places every option of every artifact at every rarity. The layering slip in B-80 went with it.
4. **Equipment: all 10 unplaced entries are non-combat** (mine, construction, research speed, map mining, caravan, march speed, Sklep damage, tar, storage). The table is right to leave them out.
5. **Equipment: 624 combat pieces are absent from `equipment.json`**, because their unit list matches none of the known scope keys. Since B-92 a list is matched by its exact member ids, not by size and ends. The census (B-97, `equipment-scope-census-c5d9eba7334a.md`, run on the pinned build, hash c5d9eba7…) names the 8 dropped hosted groups, read from their member ids: 4 intersection classes (ranged guardsmen 24956, melee guardsmen 24958, mounted guardsmen 24960, melee specialists 24962; 96 pieces each) and 4 that are neither a union nor an intersection of known scopes: engines 25245 (22 units: 13 of the 16 engineers and 9 others; 48 pieces), the union-of-listed-units group 25202 (201 units; 48 pieces), flame units 25366 (units 3008, 3009; 96 pieces) and frozen melee 25359 (units 3006, 3007; 48 pieces). Group ids are build-specific (an earlier census of a different build, hash 72406ef2…, gave other ids for the same classes): lists are matched by member ids, never by id. Same 624 pieces on both builds. No union list is dropped and no conditioned effect is dropped. Whether the owner wears any of them is not known (Q1).
6. **Research is built from the hosted data.** `research.json` holds every tech that changes army strength, army health or a monster race's strike-two-squads chance (52 Army modernization, 28 Monsters boost, 20 clan, 2 Hall of Fame), matched by effect and never by name. Rebuilt from the 2026-12-18 dataset it equals the previous hand-built table byte for byte. `researchKnown.json` lists every other tech id: `quiet`, `noScope`, `elsewhere`, `clanFort`.
7. **The research gaps that might have touched a battle, resolved.** Monsters III (6000) and IV (5000) and the Monsters' cost and march-speed techs have no army effect (quiet). Hall of Fame 802 "Melee units' strength I" only gives building speed, tech speed and hero leadership: its label lies, it carries no army bonus. The troop-unlock techs are quiet. The seven `%level%` fortification names are Clan Capital and Clan Fort techs, quiet, with their level read by order (from level 3). **Still open:** the scouts' techs 1706 (Scouts' strength I), 1711 (Scouts' health I) and clan 10105 have an army effect on a unit list of scouts that the app has no scope for; they sit in `noScope` with their unit count (Q3).
8. **Titles: 67 of 248 carry army stats**, applied by game id; the two nameless test titles (302, 303) are not rows; the hand-entered titles keep their string ids as aliases. The server states the Dog and Punching Bag health penalty as -1 % where their text says -10 %.
9. **Captain "Hero"** (id 1, all effects empty) has no army effect and is quiet.

10. **Done 2026-12-19:** findings 3 and 4 and captain "Hero" now read "no battle effect" in the import, Shadow Dagger "no scope" (14 units), from `itemsKnown.json`. The other six captains the app lacks (Artemisia, Attila, Boudica, Hannibal Barca, Montezuma, Joan of Arc) stayed "unknown" because the hosted data (schema 1) gave their effect ids, not what they give. **Done 2026-12-21:** schema 2 lists what every level gives; the six are rows of `captains.json` and the import places them by name. Their star bonuses were in no data then (level only, said in their note). **Done 2026-12-22:** `heroes` schema 3 lists what every star gives; the six carry their star ladder and no caveat note (`captain-stars-hosted-vs-table-2026-12-22.md`).

## Requests to tb-analyze: answered or dropped

R1 to R5, R7 and R8 are answered by the hosted `talents`, `titles`, `heroes_artifacts` and equipment datasets (effect ids, unit ids, names, game ids): nothing is asked of tb-analyze now. R9 is done: the build, hash and schema of each dataset are pinned in `version.json` and `pnpm data:check` checks them. R6 (what scouts are in the army model) became Q3 below.

## Open owner calls

Built by default where a default was needed; nothing below is applied without an answer.

- **Q1. Which of the 624 pieces does the account wear or own?** An equipment export given to `pnpm data:census` answers it, with ids and names only. With it, decide the intersections scope: whether the engine should learn ranged, melee and mounted guardsmen and melee specialists (4 classes, 96 pieces each), and whether to ask for a unit list for the 4 other lists. No scope key is added and no engine behaviour changed.
- **Q3. Do scouts take part in a march or an Arena formation?** It decides the scouts' techs 1706, 1711 and clan 10105 and the artifact Shadow Dagger. Until then they are listed with their unit count (reason "no scope") and not applied.
- **Q4. Should a known id with no army effect read "no battle effect" or "unknown"?** Built by default as "no effect", folded in the details window; the banner counts only the gaps. Say if it should read "unknown" again.
- **Q5. Is "the report" the tb-analyze export or the B-80 "Final check"?** This work updated the B-80 "Final check" known gaps, this file and `docs/data/README.md`. If a tb-analyze report was meant, it is not touched.
- **`elsewhere` treatment.** 207 ids (VIP techs, Modernization II, Clan Duel) read "other realm", quiet and labelled apart from "no effect". Is that right, or should some count, for instance Modernization II if the account plays in that realm?
- **Branch 28 and the `duel_battler_group` realm assumption.** The converter treats a branch shut by `!IsCurrentRealm(...)` or `!IsCurrentRealmInGroup(...)` as figures for another realm, and the Clan Duel branches 27 and 28 as shut outside a realm group. Confirm that the account's realm is not one of those.
- **Dog and Punching Bag.** The server gives -1 %, their text says -10 %, TotalStack has -10. The table follows the server. Which is right in game?
- **Strike-two-squads.** For techs the converter reads the chance from the effect's scale coefficient in tenths of a percent (5 is +0.5 %); for titles it reads the description text with a strict pattern. Check one of each against the in-game text.
- **`pnpm data:research`.** Deleted by the owner on 2026-12-19; `pnpm data:fetch` gives the same table byte for byte.

## Pyrrhic-side work still open

- Whatever Q1, Q3 and the `elsewhere` calls decide: extend the known unit lists only for lists named by the census; any engine change keeps the benchmark from regressing, and the owner registers any new baseline.
- A stable key for artifact lines (the server's `random_effects` effect id) would be sturdier than the game's sentence.
- Never Apply on the owner's own account during any of it (CLAUDE.md).
