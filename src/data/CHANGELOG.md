# Game data changelog

Every change to `src/data/tables/` is listed here, newest first, together with the `dataVersion` it ships
in. Saved profiles record the `dataVersion` they were built with, so this file is also the migration log:
a renamed or removed `id` must be called out explicitly.

How to read a line: **what changed** — how it was verified.

## v3 — 2026-12-29

- **Citadels** (`citadels.json`, B-99) — the seven citadels (10, 15, 20, 25, 30 Elven; 20, 25 Cursed), their enemy
  units and squad counts, read off the TotalStack citadel page (`docs/research/totalstack-data/citadels.json`), and each
  engineer's bonus against fortifications with the ×20 siege multiplier, read from TotalStack's public client bundle.
  Three captured fights replay hit by hit with these figures (`citadel.test.ts`). To be checked against a game battle
  report and replaced by a game-data extract. No existing value changed.

## v2 — 2026-11-27

- **Heroes schema 3: the star bonuses of the six captains** (2026-12-22, same build `dc490b2d0d20`) — `version.json`
  pins `heroes` on schema 3 (the converter refuses schema 2); every captain now lists `stars`, the bonus at each star
  1 to 7 (it replaces the star below). `captains.json`: Artemisia, Attila, Boudica, Hannibal Barca, Montezuma and
  Joan of Arc get their ladder from it (Attila 0 · 21 · 42 · 84 · 126 · 210 · 294, Artemisia, Boudica and Montezuma
  0 · 30 · 60 · 120 · 180 · 300 · 420, Hannibal Barca 0 · 10.5 · 21 · 42 · 63 · 105 · 147, Joan of Arc's health against
  players 0 · 22.5 · 45 · 90 · 135 · 225 · 315) and lose the note "Star bonuses are not in the game data yet"; the
  against-players ones stay Prime Arena only. The other 30 captains, and every other table, are byte-identical; their
  hand-entered ladders all match the hosted stars (`docs/research/captain-stars-hosted-vs-table-2026-12-22.md`). The
  hosted star cost is not read (no place for it). Per-level figures unchanged. Verified by `captainsFromHeroes.test.ts`
  and `gameDataFetch.test.ts`; no existing value changed, so no bump.

- **Build `dc490b2d0d20` (2026-12-21) and six captains** — `version.json` is pinned to the new build (`heroes` and
  `talents` on schema 2; every other dataset unchanged in data). `captains.json` gains Artemisia, Attila, Boudica,
  Hannibal Barca, Montezuma and Joan of Arc, built from the hosted `heroes` dataset (`scripts/captains-from-heroes.ts`):
  the rate per level is read from the game's own per-level effects (all six are a straight line, level 1 × level).
  The `_PVP` stats (Artemisia's strength and health, Joan of Arc's health) are `againstPlayers` and count in Prime Arena
  only, the same gate as artifacts, titles and the Hall of Fame; Attila (guardsmen), Boudica (specialists), Hannibal
  Barca (army) and Montezuma (monsters) count on every march. **The data holds no star bonus**: the six carry a ladder
  of zeros and a note that says so, until the game's star values are read. `orders.json` lists them last in the picker.
  `research.json` 800 and 801 are renamed "Army strength" and "Army health": the game no longer gives them a name (it
  was a placeholder, "Ranged units' strength I"), so the name is the first line the game shows for the tech; no figure
  moved. `equipment`, `customizations`, `titles`, `itemsKnown` and `researchKnown` are byte-identical to the previous
  build. Verified by `captainsFromHeroes.test.ts`, `gameDataFetch.test.ts`, `researchFromTalents.test.ts` and the
  derive, Arena ranking, chip and import tests; no existing value or id changed, so no bump.

- **Hall of Fame against other players** (2026-12-19, build `c5d9eba7334a`) — every level of `research.json` 800 and
  801 carries `againstPlayers` strength or health; it counts in Prime Arena only. No existing value or id changed,
  so no bump. Verified by `researchFromTalents.test.ts`.

- **Titles against other players, and what has no row** (2026-12-19, build `c5d9eba7334a`) — `titles.json` carries
  `againstPlayers` strength and health on 29 titles (20 with nothing else); it counts in Prime Arena only.
  `researchKnown.json` gains `labels` (branch and stats of each id), and the new `itemsKnown.json` lists the
  artifacts, equipment pieces and captains the game knows that no table holds. No existing value or id changed, so
  no bump. Verified by `gameDataTitles.test.ts`, `gameDataFetch.test.ts` and `researchFromTalents.test.ts`.

- **Research table** — `research.json` carries the 102 research nodes, clan technologies and Hall of Fame lines
  that change an army figure, level by level with the game's effect ids, from the recon dump of the game's
  talents. No total of a march reads it yet. Verified by `researchConvert.test.ts`: every research line of the
  two sample reports matches a level of this table or a rank of `talents.json`.

- **Four artifacts: Horn of Silence, Spectral Censer, Whispering Pearl, Celestial Scales** — added to
  `artifacts.json` (20 artifacts) from the game-data service's `heroes_artifacts` dataset (build 2026-12-15), same
  decoder as the other sixteen. Their experience and valor bonuses are carried as `unused` (`experienceBonus`,
  `valorBonus`), like march speed: no total uses them. The sixteen older rows are unchanged: the new data gives
  Mars' Twin Blades' bonuses against players as 30.5 % at level 1 where the table has 42 %, so those 120 values
  wait for the owner (which source is right). Not added: Shadow Dagger (the Scouts set is not a bonus key) and the
  six economy artifacts (speed, production, capacity, crypts), which change no battle. Verified by
  `artifactsConvert.test.ts` and `data.test.ts`.

- **Dragon table** — `dragons.json` carries what each of the 300 levels and 8 grades of the Red dragon gives in the
  game's own percentages: army strength and health, the same against players (Prime Arena only), the capacity
  lines and the experience and Dragon Orbs each rung costs. A profile's dragon takes a level and a grade and adds
  the two rows to the typed lines, so the importer no longer needs the army figures typed. No existing value or id
  changed, so no bump; saved profiles are unchanged (the two fields are optional). Built by `pnpm data:dragons`
  from the game-data service's dragon dataset (build 2026-12-15, schema 2); verified by `dragonsConvert.test.ts`.

- **Zeus' Lightning raises Prime Arena capacity (B-44)** — its level rows now carry `capacity` (the same percentage
  for Leadership and Dominance, 2.5 at level 1 to 25 at level 60). In Prime Arena it and the open Leadership and
  Dominance lines are added to the other capacity bonus %, each pool taking its own, when Zeus is in the squad;
  march housing and march totals do not move. Part of v2, which had not shipped yet, so no further bump. No
  existing value or id changed. The capacity basis of a saved profile may now name the artifact (schema 25 to 26,
  nothing else moves): a squad already carrying Zeus gets the new maximum when the page next opens. Verified by
  `artifactsConvert.test.ts` (rebuilds the table from the export), `arenaCapacity.test.ts` and
  `migrations.test.ts`.

- **Five random artifact bonus lines (B-42)** — every artifact now carries all the bonuses it can roll as
  `randomOptions`, each with its rare, epic and legendary value; it replaces the list of option names
  `randomBonusOptions`. New option ids: those ending in `AgainstPlayers`, `leadership`, `dominance`,
  `authority` and `marchSpeed`. No existing id, level row or star row changed. Part of v2, which had not
  shipped yet, so no further bump. The one typed random bonus becomes line 1 in saved profiles, with the
  nearest of the three values, the lower on a tie, or is dropped when the artifact cannot roll that option
  (schema 24 to 25). Verified by `artifactsConvert.test.ts` (rebuilds the table from the export),
  `data.test.ts`, `derive.test.ts` and `migrations.test.ts`.

- **Artifact bonuses against other players (B-41)** — level and star rows of Forest Crown and Mars' Twin Blades
  now carry what they give against other players, apart, as `againstPlayers`. It counts in Prime Arena only,
  in the same additive bracket as the other bonuses; march totals do not move. Part of v2, which had not
  shipped yet, so no further bump. No existing value or id changed. Verified by `artifactsConvert.test.ts`
  (rebuilds the table from the export), `derive.test.ts` and `primeArenaInputs.test.ts`.
- **Artifacts come from the game (B-39)** — `artifacts.json` is now generated by `pnpm data:artifacts` from the
  `tb-analyze` hero and artifact export and holds, for sixteen artifacts, what each of its 60 levels and 25 star
  steps (0.1 to 5.0) gives; the total is the level row plus the star row. New id: `mars-twin-blades` (Mars'
  Twin Blades). No existing id changed. Heart of the Forest keeps every figure of the research capture.
  Three corrections change results: **Medallion of Unity loses army strength** (it gives guardsmen health
  only); **Ghostflame Lantern loses plain army strength** (it gives strength against epic monsters);
  **Zeus' Lightning loses army strength and gains its capacity bonuses**: its stars give double damage chance,
  and what its levels give is Leadership and Dominance capacity, which the app understands but does not count
  yet (B-44). The typed artifact percentages are deleted from saved profiles (schema 22 to 23: a level below 1
  becomes 1, star 0.0 becomes 0.1). Verified by `artifactsConvert.test.ts` (rebuilds the table from the
  export), `data.test.ts`, `derive.test.ts` and `migrations.test.ts`.
- **Captain and hero capacities (B-43)** — new table `capacities.json`, built by the same command from the export's
  `hero_levels.csv`: leadership, authority (the game's "mastery") and dominance for levels 1 to 600, one set for
  captains (the export gives every captain the same one, which the converter checks) and one for the hero. Prime
  Arena fills Leadership and Dominance from it (schema 23 to 24 adds the other capacity bonus % and the capacity
  basis; typed pools are kept). No id changed. Verified by `capacitiesConvert.test.ts` (rebuilds the table from the
  export), `data.test.ts` and `arenaCapacity.test.ts`.

## v1, amended 2026-11-20 (no bump)

- **Schema 15 → 16 (B-25)** — the "Hero Talents" permanent source keeps only strength and health on the nine keys the talent tree can touch (army, melee, ranged, mounted, flying, monster, guardsmen, specialist, engineers); values saved in any other field of that source are deleted on load. No table changed, so `dataVersion` stays 1. Verified by `migrations.test.ts`.

## v1, amended 2026-11-19 (no bump)

- **Hero talents** — new table `talents.json` (B-21): 237 nodes of the four hero-ability trees (63 Battle
  tactics, 71 Expert battle tactics, 49 Economy, 54 Archeology), with the game's own per-rank bonus table,
  point cost per rank, hero-level gates and parent prerequisites. Rebuilt by `pnpm data:talents` from the
  owner's recon dump `/home/remi/projects/tb-analyze/recon/work/talents/talents.json` (`tb-analyze/tools/talents.py`);
  the game lists 59 and 60 nodes for Economy and Archeology, but ten and six of them have no place on the
  tree and no effect, so they are left out. No existing value or id changed, so `dataVersion` stays 1.
  Verified by `data.test.ts` and `tests/data/talentsConvert.test.ts` (rebuilds the table from the dump).

## v1, amended 2026-10-10 (no bump)

- **VIP** — `vip.json` now runs from level 0 to 25 with real values, the same for army health and army
  strength: 0.5 % a level up to level 8 (4 %), 1 % a level from 9 (5 %) to 24 (20 %), 25 % at level 25. Read
  from the VIP screen by the owner. Replaces the all-zero placeholders for levels 0 to 15.
- **Battle selection order** — new table `battleSelection.json`: the 61 troops and 20 monsters in the
  order the game's battle selection screen lists them, top to bottom, for the March's pills (Critical 04).
  Read by the owner from the screen on 2026-10-10; the counts shown beside each name were dropped. The
  screen did not list `corax-1/2`, `royal-lion-1/2`, `devastator-1/2`, `fire-phoenix-1/2`, `kraken-1/2`
  and `trickster-1/2`, so the table leaves them out rather than guessing a place. Display only: the
  engine never reads it and no value changed, so `dataVersion` stays 1, as for the 2026-10-09 amendment;
  the owner decides whether it should be bumped anyway. Verified by `data.test.ts`: every id is a known
  unit, listed once.

## v1, amended 2026-10-09 (no bump)

- **Captains** — Amanitore carries `"onlyOn": "group"` and Hercules `"onlyOn": "epic"`: the restriction
  their `note` already stated, in a form the derivation applies once a march names its type (W17 C5-0).
  No number and no id changed, so `dataVersion` stays 1, on purpose against the "any change bumps" rule of
  `docs/data/README.md`: a bump makes every older share link say its values may have changed, and none
  did. The owner decides whether it should be bumped anyway. Verified against the two notes; `data.test.ts` checks that
  every note is one of these restrictions.

## v1 — 2026-09-12

First set of tables (S-02). Reshaped from the research capture in `docs/research/totalstack-data/`, which
was read on 2026-09-12; the parity test in `src/data/data.test.ts` proves the reshaping kept every number.
**These values still have to be verified one by one against the in-game screens** — see the provenance note
in `docs/data/README.md`.

- **Units** — 65 leadership troops, 28 dominance monsters, 69 authority mercenaries, with base health,
  strength, housing cost, strength-against, own double-damage chance, revival gold and training time/cost.
- **Captains** — 30 captains in picker order; 21 of them with their health, strength or special progression
  (`perLevel` + 7 star steps). The nine the capture had no numbers for (Proscope, Tengel, Doria, Stror,
  Carter, Dustan, Aurora, Farhad, Helen) are listed without a progression so the picker shows them.
- **Equipment** — 12 pieces, bonuses per quality, including the category-versus-target lines.
- **Artifacts** — 15 artifacts with the key each progression feeds and the random-bonus options. Only
  _Heart of the Forest_ has its level and star tables; for the others the app asks for the value.
- **Titles, heroes, pills** — 28 titles, 3 heroes (Svyatogor marked `aloneOnly`), 5 fixed +25 % pills.
- **Events** — Arachne's Invasion (enemy formation of two per category, switches on `swarmUnits` bonuses)
  and Ragnarok - Fenrir (+130 % strength).
- **Temple** — revival-cost divisor for levels 1 to 45.
- **Orders** — default troop and monster kill orders, captain picker order.
- **VIP** — levels 0 to 15 as placeholders, all zero (filled 2026-10-10, see above).

Player-versus-player values present in the capture were dropped on purpose: PvP is out of scope (PLAN §1).
