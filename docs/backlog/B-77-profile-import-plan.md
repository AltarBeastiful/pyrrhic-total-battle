---
type: reference
title: "B-77 Profile import: read the game profile and plan what it changes"
created: 2026-12-18
tags: [backlog, profile-import, ready-for-agent]
related: ['[[B-76-game-data-fetch]]', '[[B-78-profile-import-ui]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-77 Profile import: read the game profile and plan what it changes

Status: `ready-for-agent`. Owner, 2026-12-18.

**Blocked by:** B-76.

Pure functions, no UI. `parseGameProfile(json)` (zod, format `tb-trees-v1`/`tb-trees-v2`, unknown extra keys allowed) and `planImport(profile, current)` returns a list of **changes** grouped by category, each with the current and the new bonus (strength, health and special per scope) and the fields it will write, plus a list of **not applied** lines (id unknown to the built-in data). `applyImport(current, plan, ticked)` returns the new Pyrrhic profile and an **undo snapshot** of exactly the fields it changed.

Categories and rules (the game wins; anything not listed is never touched):
- Research levels (groups research, fame, clan when present) become bonus totals with `research.json` and fill the permanent entries Army modernization, Monsters boost, Hall of Fame, Clan technologies (clan only when the profile holds the clan group).
- Captain talents (group talents) set the hero talent ranks and fill the Hero talents entry with the sum, from `talents.json` (including double-damage chance).
- Captains (level, stars), artifacts (level, star, rolled lines), titles, VIP level, dragon level and grade replace the Pyrrhic lists.
- Owned equipment replaces the owned equipment list by game id; pieces still owned keep their ticked state, new pieces start unticked.
- Owned frames and skins with a bonus fill a new permanent entry "Frames and skins" (one total, owned names in its note).
- Never touched: Customization, Union of Triumph, monuments, personal technologies, arena bonus, custom sources, setups, army counts, mercenaries, selected captain or hero, the active pills.
- Quiet when nothing differs: `planImport` returns no changes when the new bonuses equal the saved ones.

- [ ] Fixtures are invented (no real export). A fixture with research at known levels gives the expected sums per scope.
- [ ] An id the built-in data does not know is listed as not applied and changes nothing.
- [ ] Applying then undoing returns the profile byte-identical; fields outside the categories never change.
- [ ] A profile without the clan group leaves the saved Clan technologies.
- [ ] Tests run on both TS and kernel paths where the march is involved; benchmark untouched.
