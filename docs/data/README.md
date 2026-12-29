# Game data tables

Everything Pyrrhic knows about Total Battle lives in `src/data/tables/*.json`. The files are plain JSON:
you can fix a value or add a unit straight from the GitHub web editor, without installing anything and
without reading a line of application code. This page explains what each table holds, where to read the
value in game, and how to send the change as a pull request.

- Format decision and validation rules: [ADR-0007](../decisions/0007-game-data-format-and-contributions.md)
- How to open a pull request: [CONTRIBUTING.md](../../CONTRIBUTING.md)
- What changed and when: [`src/data/CHANGELOG.md`](../../src/data/CHANGELOG.md)

## Provenance

The v1 values were read on **2026-09-12** from the public data tables the community calculator TotalStack
ships, reshaped into our own format, and are **still to be verified one by one against the in-game
screens**. They are game facts (health, strength, costs), not anyone's creation, but a number that nobody
has re-read in game can be wrong: if a table disagrees with your unit sheet, the game wins — open a pull
request with a screenshot. `version.json` records the date the tables were last verified, and the app shows
it in its About panel.

`artifacts.json`, `capacities.json`, `research.json` and `talents.json` are not hand-edited at all: they are **generated** from
exports of the game's own data (see [Artifacts](#artifacts-artifactsjson),
[Capacities](#capacities-capacitiesjson) and [Talents](#talents-talentsjson)).

Player-versus-player values (everything the game labels "against players") are **not** kept: Pyrrhic is an
epic-monster calculator and PvP is out of scope. The exceptions: **artifact**, **dragon**, **title** and **Hall of
Fame** strength and health against other players are kept, marked `againstPlayers`, and apply in Prime Arena only.
The march calculator ignores them. In the Arena a title counts that part alone, never its plain bonus; the Hall of
Fame counts both.

## The tables

| File              | What it holds                                             | Where to read it in game                                    |
| ----------------- | --------------------------------------------------------- | ----------------------------------------------------------- |
| `troops.json`     | Leadership troops: guardsmen, specialists, engineers       | Unit sheet (tap a unit in the Barracks or in the army panel) |
| `monsters.json`   | Dominance monsters                                         | Unit sheet in the Lair                                       |
| `mercenaries.json`| Authority mercenaries                                      | Unit sheet in the Mercenary Camp                             |
| `captains.json`   | Captain health / strength / special progressions           | Captain screen, level and star rows                          |
| `citadels.json`   | The seven citadels (B-99): enemy squads and counts, unit sheets, the siege rule | Hand-kept from TotalStack's public pages; `pnpm data:fetch` leaves it alone |
| `equipment.json`  | The game's equipment pieces by game id (generated, B-76)   | Equipment item popup (rebuilt by `pnpm data:fetch`)          |
| `equipmentAliases.json` | Pyrrhic's equipment sets by quality, and the game piece each stands for | Equipment item popup, quality by quality |
| `customizations.json` | Frames, skins and clan appearances (generated, B-76)  | Profile and clan appearance screens (rebuilt by `pnpm data:fetch`) |
| `artifacts.json`  | Artifacts: what each level and star step gives (generated) | Artifact popup (rebuilt from the game export)                |
| `capacities.json` | What a captain and the hero lead at each level (generated) | Captain and hero screens (rebuilt from the game export)      |
| `titles.json`     | Titles by game id and their army bonuses (generated, B-93) | Titles screen (rebuilt by `pnpm data:fetch`)                 |
| `heroes.json`     | The three heroes                                           | Hero screen                                                  |
| `otherPills.json` | The fixed "+25 %" Personal / Clan / Kingdom bonuses        | Bonus list on the march screen                               |
| `events.json`     | Event effects the engine models                            | Event screen while the event runs                            |
| `vip.json`        | VIP level → army health and strength                       | VIP screen                                                   |
| `talents.json`    | Hero talent nodes of the four hero trees (B-21)            | Hero screen, Talents tabs (rebuilt from the recon dump)      |
| `research.json`   | Research and clan technologies with army figures (B-72)   | Academy, clan Technologies, Hall of Fame (built by `pnpm data:fetch`, B-95) |
| `researchKnown.json` | Tech ids the game knows that are not rows: quiet, no scope, elsewhere, clan fort | Built by `pnpm data:fetch` (B-95) |
| `itemsKnown.json` | Artifacts, equipment pieces and captains the game knows that are not rows | Built by `pnpm data:fetch` |
| `temple.json`     | Temple level → revival cost divisor                        | Temple building screen                                       |
| `orders.json`     | Default kill orders and the captain picker order           | —                                                            |
| `version.json`    | `dataVersion`, verification date, notes                    | —                                                            |

All percentages are written the way the game shows them: `39.5` means "+39.5 %". All costs, health and
strength are whole numbers, as displayed, **before** any bonus.

### Talents (`talents.json`)

Built, not hand-edited: `pnpm data:talents [path]` rebuilds it from the owner's recon dump of the game
(`/home/remi/projects/tb-analyze/recon/work/talents/talents.json`, produced by `tb-analyze/tools/talents.py`),
keeping only the four hero-ability trees (Battle tactics, Expert battle tactics, Economy, Archeology) and
only nodes the game places on a tree: 63, 71, 49 and 54 nodes, 4 319 ranks. Ten Economy and six Archeology
nodes with no place and no effect are left out. `values[r - 1]` is the total bonus in percent at rank `r`
(a negative figure is a price cut), `costs[r - 1]` the talent points that rank costs, `parents` the nodes that
must hold a rank first, `levelGate` the hero level the first rank needs.

### Game data from the crypts server (`equipment.json`, `customizations.json`, `titles.json`, research, B-76, B-93, B-95)

Built, not hand-edited: `pnpm data:fetch` reads the public game-data index
(`https://crypts.92.5.91.253.sslip.io/api/gamedata/latest.json`, GET only) and six datasets: `equipment` (schema 2),
`customizations` (schema 3), `titles` (schema 2), `talents` (schema 2, the research and clan trees),
`heroes_artifacts` (schema 1) and `heroes` (schema 2). It rewrites
`equipment.json`, `customizations.json`, `titles.json`, `research.json`, `researchKnown.json`, `itemsKnown.json`, and `captains.json` and `orders.json` (the captains the hosted data adds, see below), the same bytes on a
second run. It records the server's `build` and `game_data` hash, and the schema version of each dataset, in
`version.json` (`gameData`); every table the app reads from the server comes from that one build, and datasets from
different hashes are refused, so two builds never mix. The snapshot is
committed: the app never calls the server, and neither do the tests nor CI ([ADR-0010](../decisions/0010-player-profile-import-from-the-game.md)).
To refresh, run `pnpm data:fetch`, then `pnpm data:check` and the tests, and commit the rewritten tables and `version.json`.

- `equipment.json`: one record per game piece that gives an army figure, keyed by game id (`id`, a number): `name`,
  `slot`, `quality` (`poor` to `godlike`), `setId` and `setName` (grouping only: a set adds no bonus) and the figures in
  percent, `health`, `strength` and `special`. The same piece at each quality has its own id (4002 is the uncommon
  hammer of the set that 4001 begins). Pieces with no army figure are left out.
- `customizations.json`: every frame, skin (`city`) and clan appearance (`clan_capital`), with `health` and `strength`
  where it gives one (additive percent). Kept whole so they can be counted.
- Stats: UNIT_POWER is strength, UNIT_HEALTH health, UNIT_CRIT the double-damage chance (`doubleDamageChance`,
  `guardsmenDoubleDamageChance`...). Speeds, storage, rewards and the other stats are dropped.
- Scope: an effect without a unit list is the whole army. A unit list is one of the 13 keys only when its member ids are
  exactly a list the script knows (B-92: by member ids, not by size and ends; the lists are in
  `scripts/game-unit-lists.ts`); the app's unit tables carry no game unit ids, so the lists are written there. A list that matches no key (a guardsmen category, the
  mercenaries, the Prime Arena pairs) or a double-damage chance on a key with no `special` of its own is **not guessed**:
  the script prints it with the number of records it would have carried, and the figure is left out.
- `equipmentAliases.json` keeps the old Pyrrhic sets (`guardsmens-courage`...) that saved profiles name, with the figures
  the calculator totals (including the matchup lines the game data does not carry) and `gameIds`, the game piece each
  quality stands for. `resolveEquipmentId(id, quality)` turns an old id, at the same quality, into a game id; a game id
  resolves to itself. `skillful-engineer` and `warrior-of-ragnarok` have no equal game piece yet and no `gameIds`.
- `titles.json`: keyed by the game's numeric title id (`id`), with the game's `name`, the army effects mapped as equipment
  is (strength, health, double-damage chance) and `aliases`, the string ids of the older hand-entered titles, so saved
  profiles still load. A title with no army stat is a known row with an empty bonus. The two nameless test titles (302,
  303) are not rows. The older row with no server match is flagged in the fetch output, never dropped silently. The
  server states the Dog and Punching Bag health penalty as -1 % where their text says -10 %; the table follows the
  server.
- `captains.json`: the rows already in the table are kept exactly as they are (hand-entered, with their star ladders);
  `pnpm data:fetch` adds a row for every captain the hosted `heroes` dataset names and the table lacks, and lists it last
  in `orders.json`. The rate (`perLevel`) is the game's percent at level 1, accepted only when every listed level is
  that rate times the level; the scope is the unit list read by its member ids, or the key the table already gives the
  same list through a captain it has (the monsters' list). `UNIT_POWER_PVP` and `UNIT_HEALTH_PVP` go to
  `againstPlayers` (Prime Arena only); a stat with no place (`UNIT_POWER_EPIC_MONSTERS`...), a condition, a list with no
  key or a curve that is not a straight line leaves the captain out, named in the fetch output. **Stars (`heroes`
  schema 3):** each captain's `stars` gives, for star 1 to 7, the bonus AT that star (it replaces the star below, it is
  not added), so the ladder is `stars[k - 1]` = that star's percent of the stat, 0 where the star names no line. Lines are
  matched to the levels' stats by stat and by the unit list's member ids. A star line the levels do not have (another
  stat or list), a condition, or a repeated line keeps the captain's ladder at zeros with the note that says only the
  level counts, and is named in the fetch output ("keeps no star ladder"); no star is guessed. A row the converter built
  before stars existed (it carries that note) is built again by the next `pnpm data:fetch`; every other row is kept. A
  star's `cost` has no place in the table and is not read. `docs/research/captain-stars-hosted-vs-table-2026-12-22.md`
  compares the hand-entered ladders with the hosted ones (`node scripts/captains-stars-compare.ts`). A captain with no
  army effect is listed by name, like Aurora.
- Schema 2 of `talents`: a tech can have no `name` (`nameUnshown`, the Hall of Fame's four); the research row is named
  by the first line the game shows for its first level. A tech with `leftover: true` (its description starts with
  "(!!!)") is a leftover of an older design: with no army figure it is a known quiet id, as any other tech with none.
- Group ids (`unit_groups` keys) are build-specific: a new build renumbers them, so lists are matched by member ids and the census names them by class from their members. Since the 2026-12-19 schemas every effect line also carries `c` (the raw coefficient, 0 when none); the converters read no value from it yet.
- `pnpm data:check` validates the shape and warns when the schema versions in `version.json` differ from what the
  script knows. A dataset on another schema stops `data:fetch` before it writes anything.
- Refresh, pin and hash: the fetch itself is the only step that calls the server; CI and the tests never do (they use
  invented fixtures in `tests/data/fixtures/gamedata/`). A refresh that changes the build shows only real changes in git.

#### Equipment scope census (`pnpm data:census`, B-97)

Read-only. `pnpm data:census [equipment dataset path] [equipment export path]` lists every unit list the equipment
converter drops: its member count, whether it is a union of known scopes, the intersection of known scopes (a class
with no scope of its own, such as ranged guardsmen) or neither, the pieces and stats it carries and, when an equipment
export is given, which dropped pieces the account holds (ids and names only). It writes one table under
`docs/research/` (`equipment-scope-census-<build>.md`; the committed one is for build c5d9eba7334a, whose equipment the pinned build dc490b2d0d20 leaves unchanged: 8 lists, 624 pieces: ranged, melee and mounted guardsmen and melee specialists, 96 pieces each; engines 48, the union-of-listed-units group 48, flame units 96, frozen melee 48) and refuses to write inside `src/data/`. It changes no app table
and no engine behaviour; it informs the decision on whether the engine should learn intersections.

### Known lines with no row (`itemsKnown.json`)

So that an import can tell them from an id the data does not know: artifacts not in `artifacts.json` and equipment
pieces not in `equipment.json`. With no army stat a line reads "no battle effect" and says what it gives; with one
(Shadow Dagger's scouts, pieces on a unit list with no scope key) it is a gap with its unit count. Captains are listed
only when every level is empty (the hero): the hosted data does not say what a captain's effect ids give.

The import names Hall of Fame lines by what they give, never by the game's names, which are placeholders.

### Research (`research.json`, `researchKnown.json`)

Built, not hand-edited: `pnpm data:fetch` (B-95) reads the hosted `talents` dataset (the file holds every tech tree
as well as the hero talents), with the same index, origin, schema and hash checks as equipment, and joins on the tech id. Per level it reads the effect id, the stat, the exact
unit ids and the coefficient B as one ten-thousandth per percent point (10050 is +0.5 %). A figure is matched by its
effect, never by the tech's name: Hall of Fame 802, labelled "Melee units' strength I", only gives building speed,
tech speed and hero leadership, so it carries no army bonus; 800 (strength) and 801 (health) are unchanged.
`research.json` holds every tech that changes army strength, army health or a monster race's "strike two squads"
chance: 52 of Army modernization, 28 of Monsters boost, 20 clan technologies (the game's Allies branch) and the
2 army lines of the captains' Hall of Fame. `levels[n - 1]` is level `n`: the game's `effectId` (what a battle
report names) and the total bonus at that level, on the app's bonus keys. What a tech gives against other players
(800 and 801, on top of the army figure and higher than it from the upper levels) is the level's `againstPlayers`.
A profile stores only the Hall of Fame's army totals: each rises with every level, so the total names the level and
the Arena reads the against-players figure from it (`hallOfFameAgainstPlayers`); a total no level gives adds none. A unit list is a scope only when its member
ids are exactly a known list (`scripts/game-unit-lists.ts`). A stat or branch the converter does not know and that
could change an army figure stops the build, naming the tech; stats left out are counted by name in the fetch output.

`researchKnown.json` lists every other tech id the game has (with `labels`: its branch and its non-army stats), so the import can tell "known, no battle
effect" from "unknown": `quiet` (no army effect: economy, speeds, Monsters III and IV, Hall of Fame 802),
`noScope` (an army effect on a unit list the app has no scope for, with its member count: scouts 14, fortifications
15), `elsewhere` (VIP, which is `vip.json`, and Modernization II, which counts in the Skylands realm only) and
`clanFort` (the clan's Fortifications techs, reinforcements and fortifications only, with the level the game names:
the n-th repeat of a name is level 3 + n - 1). The hero-ability trees are `talents.json` and in neither table.

The hand-built `pnpm data:research` converter of the recon dump was deleted (owner, 2026-12-19): `pnpm data:fetch` rebuilds the same `research.json` byte for byte from the 2026-12-18 dataset.

The import reads `researchKnown.json` for the outcomes of an id it cannot place: a `quiet` id reads "no effect" (folded in the details window, not counted by the banner); a `noScope` id reads "no scope" with its unit count and stays a gap; an `elsewhere` id reads "other realm", quiet but labelled apart (an owner decision); a `clanFort` id is quiet and named with its level; an id in none of the tables is "unknown" and listed as not applied, as before.

## Fields

### `citadels.json`

| Field                  | Meaning                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| `siege.multiplier`     | What an engineer's strength is multiplied by against walls.                                 |
| `siege.fortifications` | Engineer id → its bonus against fortifications, percent.                                    |
| `units`                | The citadel's unit sheets: `id`, `name`, `tier`, `types`, `strength`, `health`, `strengthAgainst`. |
| `citadels`             | `id`, `family` (`elven`, `cursed`), `level`, `walls` and `squads` (`unit`, `count`), in the order the page offers them. |

### Units (`troops.json`, `monsters.json`, `mercenaries.json`)

| Field                | Meaning                                                                             |
| -------------------- | ----------------------------------------------------------------------------------- |
| `id`                 | kebab-case identifier, e.g. `archer-1`. **Never change one**: saved profiles use it. |
| `name`               | Display name with the tier in roman numerals, e.g. `Archer I`.                        |
| `label`              | Short pill label used in results, uppercase, no spaces: `ARC1`, `SG`.                 |
| `group`              | Troops only: `guardsmen`, `specialist` or `engineers`.                                |
| `tier`               | Tier as shown on the sheet (1–9 today).                                               |
| `category`           | `melee`, `ranged`, `mounted` or `flying`. Engineers have none.                         |
| `race`               | `beast`, `elemental`, `dragon` or `giant`, when the sheet gives one.                  |
| `tags`               | Mercenaries only: every bonus key the unit benefits from (role, category, race).      |
| `cost`               | Housing per unit: leadership, dominance or authority depending on the table.           |
| `health`, `strength` | Base values on the sheet, per unit.                                                    |
| `strengthAgainst`    | The "Strength against …" lines of the sheet, as percentages.                            |
| `doubleDamageChance` | The unit's own chance to deal double damage, percent. Omit when it has none.            |
| `revival`            | `{ "gold": n }` — revival cost per unit, at temple level 0.                             |
| `training`           | `{ "seconds": n, "silver": n, "dragonCoins": n }` — `dragonCoins` only for monsters.    |
| `event`              | Mercenaries only: the event that has to run for the unit's event bonus to count.        |

`strengthAgainst` keys: `melee`, `ranged`, `mounted`, `flying`, `engineers`, `beasts`, `elementals`,
`dragons`, `giants`, `epicMonsters`, `swarmUnits`.

### `captains.json`

A captain gives `level × perLevel + stars[star]` percent on one key, separately for health and strength:

```json
{
  "id": "skadi",
  "name": "Skadi",
  "health": { "key": "guardsmen", "perLevel": 2, "stars": [0, 140, 280, 420, 560, 700, 840] },
  "strength": { "key": "guardsmen", "perLevel": 2, "stars": [0, 140, 280, 420, 560, 700, 840] }
}
```

- `key` is one of the 13 bonus keys: the four categories, `guardsmen`, `specialist`, `engineers`,
  `monster`, `army`, `beast`, `elemental`, `dragon`, `giant`.
- `perLevel` is the percent one captain level is worth (read two levels apart on the captain screen and
  take the difference).
- `stars` has exactly **7** entries, one per star level 0 to 6, each the total the stars add at that level.
- `special` uses the same shape for a special-strength key, e.g. Hercules'
  `armyStrengthAgainstEpicMonsters`.
- `note` carries a restriction the game states, e.g. "only on group marches".
- `onlyOn` is that restriction in a form the app applies: the one kind of march (`solo`, `group` or `epic`)
  the bonus counts on. Amanitore carries `"group"` and Hercules `"epic"`. Once a march names its type, a
  captain whose `onlyOn` differs adds nothing to it; a march with no type counts every captain, as before
  (W17 C5-0). A `note` that states a march restriction needs the matching `onlyOn` (`data.test.ts` checks it).
- A captain the game has but whose numbers nobody has read yet is listed with **no** progression, so the
  picker still shows it. Filling one in is the easiest possible first contribution.

### `equipment.json`

One record per piece, one entry per quality (`poor` … `godlike`); each entry holds only what that quality
grants:

```json
{
  "id": "emerald-guardian",
  "name": "Emerald Guardian",
  "byQuality": {
    "godlike": {
      "health": { "melee": 128 },
      "strength": { "melee": 128 },
      "matchup": [{ "attacker": "melee", "target": "mounted", "value": 64 }]
    }
  }
}
```

`matchup` is the "melee strength against mounted" kind of line; `special` holds double-damage and
strike-two-squads chances.

### Artifacts (`artifacts.json`)

**Generated, not hand-edited**: `pnpm data:artifacts <directory>` rebuilds it from the `tb-analyze` hero and
artifact export (`artifacts.json` in that directory; the directory can also be named by
`HEROES_ARTIFACTS_EXPORT`, which makes `pnpm test` check that the committed table still equals the rebuild).
A wrong value is fixed in the export or in `scripts/artifacts-convert.ts`, never in the table.

It holds sixteen artifacts, the ones that can change something here. Each has what its 60 levels and its 25
star steps give, and the random bonuses it can roll. Its total is **the level row plus the star row plus the
random lines its star has opened** (line *k* from star *k*.0), and the rows may feed different stats:

```json
{
  "id": "zeus-lightning",
  "name": "Zeus' Lightning",
  "levels": { "1": {} },
  "stars": { "0.1": { "special": { "doubleDamageChance": 0.7 } } },
  "randomOptions": [
    {
      "id": "leadership",
      "values": {
        "rare": { "capacity": { "leadership": 1 } },
        "epic": { "capacity": { "leadership": 2 } },
        "legendary": { "capacity": { "leadership": 5 } }
      }
    }
  ]
}
```

A row that gives something against other players (Forest Crown, Mars' Twin Blades) holds it apart:

```json
{ "againstPlayers": { "health": { "army": 42 }, "strength": { "army": 42 } } }
```

- `levels` keys are artifact levels `"1"`…`"60"`; `stars` keys use the in-game star notation
  `"0.1"`…`"5.0"` (there is no 0.0; step 5 is `"1.0"`). A row holds `health`, `strength` and `special`
  maps, and is empty when the app carries none of its effects.
- `againstPlayers` holds the `health` and `strength` maps the row gives against other players only. In Prime
  Arena they are added to the others in the same additive bracket; nowhere else do they count.
- `capacity` holds the percent the row adds to Leadership and Dominance (Zeus' Lightning's levels and two of its
  random options). It raises the Prime Arena maximum of the squad carrying the artifact; it is no bonus total, and
  no march's housing moves with it.
- `randomOptions` lists every bonus the artifact can roll at random, each with exactly three values. A saved
  profile stores the option `id` and the rarity, never the figure, so **an `id` is never changed**. A value is
  a row (`health`, `strength`, `special`, `againstPlayers`, `capacity`) or `unused` (authority and march speed,
  never counted), a kind only these carry.

How the converter reads the export:

- A percentage is the game's coefficient minus 10 000, divided by 100. Strike-two-squads effects of a tech carry their
  value in the scale coefficient, in tenths of a percent; a title's effect carries none, so its chance is read from
  the description text by a strict pattern (`scripts/titles-convert.ts`).
- The export names a unit set only by its size. Which size is which bonus key is learned from the random
  option texts of the same export ("Guardsmen's health"), so no size is written in the code.
- Effects against other players go into `againstPlayers`.
- On level and star rows, authority and march speed are understood but not carried.
- An option's `id` is made from its effects (`armyStrengthAndHealth`, `armyStrengthAgainstPlayers`,
  `leadership`); the export's three entries of an option, one per rarity, become its three values.
- It stops, naming the record, on an unknown effect kind, a unit set no text names or two keys claim, a
  missing artifact, a level or star step that is missing or out of order, an artifact with no random option,
  an option that cannot be named, and an option without exactly one value per rarity.

### Capacities (`capacities.json`)

**Generated, not hand-edited**: `pnpm data:artifacts <directory>` rebuilds it, with `artifacts.json`, from the
same export (`hero_levels.csv` in that directory). With `HEROES_ARTIFACTS_EXPORT` set, `pnpm test` checks that
the committed table still equals the rebuild. A wrong value is fixed in the export or in
`scripts/capacities-convert.ts`, never in the table.

It holds two sets, `captain` (every captain leads the same figures) and `hero`, each with three lists of 600
whole numbers, one per level: index 0 is level 1.

| Field        | Meaning                                                                  |
| ------------ | ------------------------------------------------------------------------ |
| `leadership` | Leadership at that level.                                                |
| `authority`  | Authority at that level; the export calls it `mastery`.                  |
| `dominance`  | Dominance at that level.                                                 |

Prime Arena reads the captains' Leadership and Dominance to work out a squad's maximum. Nothing reads authority
or the hero's set yet, and the march calculator reads none of it.

How the converter reads the export:

- Each line is one character at one level: the columns `id`, `kind` (`HERO` or `CAPTAIN`), `level`,
  `leadership`, `mastery` and `dominance` are read.
- It stops, naming the record, on a missing column, an unknown kind, a level that is missing or out of order, a
  character without exactly 600 levels, an empty figure or one that is not a whole number, two captains that
  differ, no captain, or anything but one hero.

### `titles.json`, `heroes.json`, `otherPills.json`

`bonus` is a single contribution: `health` and `strength` maps on the 13 keys, plus `special`. Svyatogor
carries `"aloneOnly": true` because the game only grants it when the hero marches alone.

### `events.json`

`strength` is the flat percentage the event adds to every unit (Ragnarok: 130). `enemyFormation` replaces
the enemy squad counts while the event runs (Arachne's: two of each). `activatesStrengthAgainst` names the
strength-against key the event switches on (Arachne's: `swarmUnits`).

### `temple.json`

`multiplier` maps temple level to the **divisor** applied to revival costs: at level 30 a revival costs
`revival.gold / 3.84`.

### `orders.json`

`troops` and `monsters` are the default kill orders (first to die first) the custom-order editor starts
from; `captains` is the order the captain picker lists captains in. Every id must exist in its table — the
tests check it.

## Adding or fixing data

1. Edit the JSON (GitHub's web editor is fine).
2. Run `pnpm data:format` if you can; it sorts and re-indents the file so the diff shows only your value.
   If you cannot run it, say so in the pull request and a maintainer will run it for you.
3. Run `pnpm data:check` and `pnpm test`. CI runs both anyway and names the file, the record and the field
   when something is wrong.
4. Bump `dataVersion` in `version.json` and add a line to `src/data/CHANGELOG.md` (see below).
5. Attach the in-game evidence (a screenshot of the unit sheet or a battle report) to the pull request.

### Worked example — a new unit

Tier 10 archers arrive. Open `troops.json` and add, anywhere (the formatter moves it into place):

```json
{
  "id": "archer-10",
  "name": "Archer X",
  "label": "ARC10",
  "group": "guardsmen",
  "tier": 10,
  "category": "ranged",
  "cost": 1,
  "health": 4300,
  "strength": 1430,
  "strengthAgainst": { "melee": 150, "flying": 195 },
  "revival": { "gold": 36 },
  "training": { "seconds": 240, "silver": 4800 }
}
```

Then add `"archer-10"` to `orders.troops` at the position it should die (the list runs from the first unit
to die to the last), bump `dataVersion`, and add the changelog line. Monsters and mercenaries work the same
way, in their own file, with `cost` meaning dominance or authority.

### Worked example — a captain

You own Farhad and the screen shows +1 % flying health per level, +15 % at one star and +30 % at two:

```json
{
  "id": "farhad",
  "name": "Farhad",
  "health": { "key": "flying", "perLevel": 1, "stars": [0, 15, 30, 0, 0, 0, 0] }
}
```

Leave the star levels you have not reached at `0` and say so in the pull request — a partial progression is
better than none, and the next player completes it.

### Worked example — an equipment piece

Add only the qualities you can actually see:

```json
{
  "id": "dragon-scale-shield",
  "name": "Dragon Scale Shield",
  "byQuality": {
    "epic": { "health": { "army": 12 }, "strength": { "army": 12 } },
    "legendary": { "health": { "army": 17 }, "strength": { "army": 17 } }
  }
}
```

## `dataVersion` and the changelog

`version.json` carries `dataVersion` (an integer), `verifiedOn` (the date the tables were last checked
against the game) and a short note. Saved profiles record the `dataVersion` they were built with, so the app
can tell the user "these numbers were computed with data v3" and, later, migrate.

Rules of thumb:

- **Any** change to a table bumps `dataVersion` by one.
- Every bump gets a line in `src/data/CHANGELOG.md`: what changed, and how it was verified.
- Renaming or deleting an `id` is a breaking change (saved profiles reference ids). Say so explicitly in the
  changelog line so the migration can be written.

## What the checks enforce

`pnpm data:check` (also run in CI):

- every file parses and matches its zod schema — unknown keys included, so a misspelt field is an error;
- every file is in canonical form (sorted by id, fixed key order, Prettier).

`pnpm test` adds the cross-table rules: unique ids, kill orders and the captain picker referencing units
that exist, engineers without a category, specialists melee-only below tier 5, four monsters per tier, seven
star steps per captain progression, 60 levels and 25 star steps for each of the sixteen artifacts — and a
parity test proving the tables still carry exactly the numbers of the research capture they were reshaped from
(for artifacts, Heart of the Forest's level and star figures; the rest of that table now comes from the
game).
