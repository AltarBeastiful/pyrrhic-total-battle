---
type: reference
title: "B-80 Spec: import the player's account from the game"
created: 2026-12-18
tags: [backlog, spec, profile-import, done]
related: ['[[B-76-game-data-fetch]]', '[[B-81-import-research]]', '[[B-82-import-details]]', '[[B-88-import-extension]]', '[[B-89-import-sync-icon-auto-apply]]', '[[B-90-import-final-check]]', '[[0010-player-profile-import-from-the-game]]', '[[B-75-report-bonus-drift]]']
---

# B-80 Spec: import the player's account from the game

Status: `done`, with the known gaps listed under "Final check" (B-90). Tickets: B-76 (game data), then B-81 to B-90 (B-77 to B-79 were retired before any work; they were layers, not slices). Decisions: ADR-0010. Supersedes B-73 (research pickers) and B-74 (report fills research): the forms stay and are filled with bonus totals instead.

## Problem Statement

I type my bonuses by hand: research levels, talents, Hall of Fame, VIP, dragon, captains, artifacts, equipment, frames. They drift from the game, and when they do my march and my battle order are computed on the wrong figures. The battle-report drift view (B-75) shows the gap after the fact; I want the gap to close at the source. A browser extension can already read my account from the game; Pyrrhic does not use it, and the game's own data (equipment pieces, frames, research effects) is not in Pyrrhic in the game's own terms.

## Solution

Pyrrhic reads my game account, from a file I pick or automatically from the extension, and tells me, before the battle form, where my saved bonuses differ from the game: a banner with a short summary, a details window with current and new bonus per category, and Apply. Apply fills the same forms I would have typed into, and can be undone. An optional "Auto apply" setting (off by default) does it at once with an Undo. Game facts (equipment, frames, research effects) are built into Pyrrhic from the crypts server's data, never read from my account file.

## User Stories

1. As a player, I want to pick my game profile file, so that Pyrrhic can read my account without the extension.
2. As a player with the extension installed, I want Pyrrhic to notice my latest game read by itself, so that I never export a file.
3. As a player, I want a banner above the battle form when my game account differs from my saved bonuses, so that I notice drift before I plan a march.
4. As a player, I want the banner to say in a few short lines what changes (points, arrow and sign), so that I can judge it at a glance.
5. As a player, I want a Details button on the banner, so that I can see everything before accepting.
6. As a player, I want the details to list every category with its current and new bonus, so that I can review precisely what will be updated.
7. As a player, I want colour hints and icons on those categories, but never colour alone, so that I read direction without sentences.
8. As a player, I want long categories folded behind a spoiler, so that the window stays short.
9. As a player, I want a tick on each category, all ticked by default, so that I can leave one out.
10. As a player, I want Apply on the banner and in the details window, so that I can accept from either place.
11. As a player, I want Dismiss to hide the banner for that exact profile, so that it only returns when the game account changes again.
12. As a player, I want an Undo toast right after Apply, so that I can take it back immediately.
13. As a player, I want the Undo to still be available after a reload until the next import, so that a mistake is not final.
14. As a player, I want Undo to restore exactly what Apply changed and nothing else, so that nothing else of mine is lost.
15. As a player, I want the game to win for everything the profile contains, so that my figures match the game.
16. As a player, I want everything not in the profile (Customization, Union of Triumph, monuments, personal technologies, arena bonus, custom sources, setups, army counts, mercenaries) left alone, so that my own entries are safe.
17. As a player, I want research levels converted into bonus totals using built-in game data, so that the forms I already know are filled for me.
18. As a player, I want my hero talent ranks set from the game, so that the talent planner and the Hero talents total agree (including missing talents like Monsters' strength II).
19. As a player, I want captains, stars, artifacts with their rolled lines, titles, VIP and the dragon level and grade replaced by the game's, so that my march uses real figures.
20. As a player, I want my owned equipment pieces imported by the game's ids, with my ticked pieces staying ticked and new ones unticked, so that my setups survive.
21. As a player, I want my owned frames and skins that give a bonus counted as one "Frames and skins" total with their names in a note, so that unlocking a frame is never forgotten.
22. As a player, I want a profile without clan technologies to leave my saved clan technologies alone, so that nothing is lost when the extension has not read the clan screen.
23. As a player, I want lines the built-in data does not know listed as "not applied" with a warning, so that I know the data needs a refresh and nothing is guessed.
24. As a player, I want a settings section "Game account" with the import button, the extension status and the last import time, so that I can see where the data comes from.
25. As a player, I want a sync icon in the title bar only when the extension is detected, with a dot when something differs, so that I know without opening settings.
26. As a player, I want an "Auto apply" switch, off by default, so that automatic changes are my choice.
27. As a player with Auto apply on, I want a toast with Undo every time it applies, so that nothing changes silently.
28. As a player, I want the import to never run on my account without my consent, so that a test or a stray message cannot overwrite my data.
29. As a maintainer, I want game data fetched by a script and committed as a snapshot, so that CI and the app never call the server.
30. As a maintainer, I want the profile and the game data kept separate, so that my private account is never bundled or committed.
31. As a maintainer, I want messages accepted only from the page's own window and origin, so that no other page can feed Pyrrhic a profile.
32. As a maintainer, I want tests on invented profiles, so that no real export enters the repo.
33. As a player who saved equipment under the old string ids, I want it to keep working, so that my setups do not break.
34. As a player, I want the import to be quiet when nothing differs, so that it never nags.

## Implementation Decisions

- **Two data kinds, never mixed** (ADR-0010): game data is built in by a fetch script from the crypts server's datasets (equipment v1, customizations v2, with their schemas) into the existing tables, build and hash recorded; the profile arrives only by file or extension message.
- **Equipment keyed by the game's ids**; old string ids stay as aliases at the same quality. Sets are a grouping only, with no bonus. Stats kept: strength, health, double-damage chance; scope by unit group mapped to the 13 scope keys; other stats dropped.
- **One planning function** turns a profile and the current Pyrrhic profile into a list of changes (category, current bonus, new bonus, the fields it writes) and a list of not-applied lines; one apply function returns the new profile and an undo snapshot of exactly the changed fields. Both are pure.
- **Categories**: research groups (research, Hall of Fame, clan when present) into the permanent entries Army modernization, Monsters boost, Hall of Fame, Clan technologies; talents into hero talent ranks and the Hero talents entry; captains, artifacts, titles, VIP, dragon level and grade; owned equipment; frames and skins into a new permanent entry. The forms keep their shape.
- **Never touched**: Customization, Union of Triumph, monuments, personal technologies, arena bonus, custom sources, setups, counts, mercenaries, selected captain or hero, active pills.
- **Delivery**: file picker and extension hand-off by `window.postMessage` (available, request-meta/meta, request-profile/profile, changed), meta = hash, readAt, summary, text; `importedHash` stored with the profile; a hash equal to the stored one means nothing to do.
- **UI**: banner in the battle summary above the form; details window with ticks, spoilers, warnings; Apply, Dismiss, Undo toast; "Game account" settings section; title-bar sync icon shown only when the extension is detected, dot on difference; Auto apply setting off by default.
- **Docs**: ADR-0010 and the rules in CLAUDE.md.

## Testing Decisions

- A good test drives the pure planning and apply functions with invented profiles and checks external behaviour: the bonus totals written, the lines not applied, byte-identical Undo, categories left alone. Nothing asserts the internal shape of the plan.
- **Highest seam: the planning and apply functions** (one seam). UI behaviour (banner shown or not, Dismiss by hash, ticks, Undo, origin check, Auto apply) is tested with component tests that feed a profile or a message to the same seam; no test calls the server or uses a real export.
- Prior art: the report import tests (`parse`, `apply`, `compare`, `ReportBonusesTab` tests), `tests/data/researchConvert.test.ts` for the fetch converter, and the existing profile migration tests for the equipment alias.
- Invented fixtures only. The benchmark is untouched and must not regress; march-related tests run on both TS and kernel paths.

## Out of Scope

- Equipment gems and enchants (their effects are not in the game data yet).
- Troops, mercenaries and capacities (not in the profile).
- Union of Triumph, personal technologies, monuments and arena bonus.
- Detecting the active pills and kingdom boosts.
- Per-troop-type customization health and the unexplained hidden bonuses of the battle reports.
- Replacing the research forms with level pickers (B-73, B-74 superseded; maybe later).
- Changing the extension itself.

## Tickets

B-76 game data, then: B-81 first import (research, Hall of Fame, clan; creates the plan and apply seam); B-82 details window and persistent Undo; B-83 talents; B-84 captains, VIP, dragon, titles; B-85 artifacts; B-86 owned equipment; B-87 frames and skins; B-88 extension hand-off; B-89 title-bar icon, status and Auto apply; B-90 final check and docs. B-83 to B-87 can run in parallel after B-81. Undo snapshots are stored with the profile so they survive a reload. Equipment imports every owned piece, whoever wears it.

## Further Notes

- Known facts from the owner's account used to shape this: the frame Primus Palus gives +7.5 strength; the Hall of Fame was upgraded after the 17 Dec fight (profile level 35, report level 30); the profile's "Monsters' strength II" talent at level 20 is missing from the saved ranks.
- The extension, its schema and its protocol are in the `tb-analyze` repo (`extension/README.md`, `extension/profile.schema.json`).
- Never commit the owner's exports or any share URL; never Apply an import on the owner's own account during testing.

## Final check (B-90)

### Final tickets

B-76 game data (`pnpm data:fetch`), B-81 first import (research, Hall of Fame, clan; the plan and apply seam), B-82 details window and persistent Undo, B-83 talents, B-84 captains, VIP, dragon, titles, B-85 artifacts, B-86 owned equipment, B-87 frames and skins, B-88 extension hand-off, B-89 title-bar icon, status and Auto apply, B-90 this check. B-77 to B-79 were retired.

### Coverage of the user stories

Paths are under `src/`. Tests drive the pure plan/apply seam with invented profiles (`gameImport/fixtures*.ts`).

| # | Story | Covered by |
| - | ----- | ---------- |
| 1 | Pick a profile file | `ui/shell/MainMenu.test.tsx` (Game account picks a file); `ui/gameImport/ImportBanner.test.tsx` (file read, wrong file refused) |
| 2 | Extension read noticed by itself | `ui/gameImport/extensionBridge.test.tsx` (meta on load and focus, changed hash asks for the profile) |
| 3 | Banner when the account differs | `ImportBanner.test.tsx` (nothing shows until a profile is read or when nothing differs; differing profile shows) |
| 4 | Short lines with arrow and sign | `ImportBanner.test.tsx` (`▲ +3`) |
| 5 | Details button | `ui/gameImport/ImportDetails.test.tsx`, `SyncButton.test.tsx` (click opens the details), `e2e/importDetails.spec.ts` |
| 6 | Every category with current and new bonus | `ImportDetails.test.tsx` (every category in the merged registry) |
| 7 | Colour hints and icons, never colour alone | `ImportDetails.test.tsx` (arrow `▲` in the row text); icons are `aria-hidden` in `ImportDetails.tsx`. Colour is not asserted: reviewed by reading only |
| 8 | Long categories folded behind a spoiler | Not tested: Mantine's Spoiler needs layout heights that jsdom does not have; `e2e/importDetails.spec.ts` only checks that the window keeps its size |
| 9 | A tick per category, all ticked | `ImportDetails.test.tsx` (all ticked; un-ticked stays unchanged; Apply off with none ticked) |
| 10 | Apply on the banner and in the details | `ImportBanner.test.tsx` (banner), `ImportDetails.test.tsx` (details) |
| 11 | Dismiss for that exact profile | `ImportBanner.test.tsx`, `extensionBridge.test.tsx` (dismissed hash quiet, another hash brings it back) |
| 12 | Undo toast after Apply | `ImportBanner.test.tsx` (Undo puts the profile back byte-identical) |
| 13 | Undo after a reload until the next import | `ImportDetails.test.tsx` (survives a reload; goes when the next import is applied) |
| 14 | Undo restores exactly what Apply changed | `gameImport/plan.test.ts`, `account.test.ts`, `artifacts.test.ts`, `equipment.test.ts`, `frames.test.ts`, `categories/talents.test.ts` (Apply then Undo byte-identical, per category) |
| 15 | The game wins | `plan.test.ts`, `talents.test.ts`, `artifacts.test.ts`, `equipment.test.ts`, `frames.test.ts` (a line the game no longer has leaves the form) |
| 16 | Everything not in the profile left alone | `plan.test.ts` (nothing outside research, Hall of Fame, clan), `frames.test.ts` (Customization), `talents.test.ts` (planner settings), `account.test.ts` |
| 17 | Research levels to bonus totals | `plan.test.ts` |
| 18 | Hero talent ranks, incl. missing talents | `categories/talents.test.ts` |
| 19 | Captains, stars, artifacts and rolled lines, titles, VIP, dragon | `account.test.ts`, `artifacts.test.ts` (titles: owned list only, see gaps) |
| 20 | Owned equipment by game id, ticks kept, new unticked | `equipment.test.ts` |
| 21 | Frames and skins as one total with names in a note | `frames.test.ts` |
| 22 | No clan technologies leaves the saved ones | `plan.test.ts` |
| 23 | Unknown lines listed as not applied with a warning | `plan.test.ts`, `account.test.ts`, `artifacts.test.ts`, `equipment.test.ts`, `frames.test.ts`, `talents.test.ts`; `ImportDetails.test.tsx` (the "Not applied" region) |
| 24 | Settings "Game account": button, status, last import | `ui/shell/MainMenu.test.tsx` |
| 25 | Title-bar icon only with the extension, dot on difference | `ui/gameImport/SyncButton.test.tsx`, `e2e/importDetails.spec.ts` |
| 26 | Auto apply switch, off by default | `MainMenu.test.tsx` (switch saved with the profile), `extensionBridge.test.tsx` (off applies nothing) |
| 27 | Toast with Undo on every Auto apply | `extensionBridge.test.tsx` |
| 28 | Never applied without consent | `extensionBridge.test.tsx` (a delivery only shows the banner unless Auto apply is on), `ImportBanner.test.tsx` |
| 29 | Game data fetched by a script, committed as a snapshot | `tests/data/gameDataFetch.test.ts` (converter on invented datasets; no network), `pnpm data:check` |
| 30 | Profile and game data kept separate | By construction (the profile is never read from `src/data/tables/`; the tables carry no account values) and `.gitignore` for `total-battle-profile*.json`. No automated test |
| 31 | Messages only from the page's own window and origin | `extensionBridge.test.tsx` (another origin or window is ignored) |
| 32 | Invented profiles only | All the tests above use `gameImport/fixtures*.ts` |
| 33 | Old string equipment ids keep working | `equipment.test.ts` (an old id the profile still owns keeps its entry and tick), `data/data.test.ts`, `share/codec.test.ts` |
| 34 | Quiet when nothing differs | `ImportBanner.test.tsx`, `extensionBridge.test.tsx`, and "plans no change" in each category test |

Not done or not proven by a test: story 8 (spoiler), story 7 (colour only reviewed), story 30 (no automated guard).

### Known gaps

Updated 2026-12-19 for B-91 (B-92 to B-98). Resolved since the first check: titles are applied by game id (B-93); the Hall of Fame tech 802 "Melee units' strength I" is a known row-less tech, because its effects are building speed, tech speed and hero leadership, so it carries no army bonus (B-95, B-96); the artifact lines are placed by the game's own sentence, which removed the layering slip. Research, clan and equipment ids the hosted data knows but that change no battle are read as "no battle effect" and are not counted as gaps (B-94, B-96).

Still open, in two kinds. Behaviour of the import:

- **CopyToBattle drops `special`**: copying the hero talents total to the battle form (`ui/sections/talents/CopyToBattle.tsx`) does not carry the double-damage chances, so imported chances are cleared there.
- **Undo is cleared on the next Apply**, not when a new file is read: after reading another file the previous Undo is still offered until something is applied.
- **Auto apply runs only on extension deliveries**, not when a file is picked (a picked file always shows the banner).

Game data, each waiting on an owner call (see `docs/research/import-gaps-2026-12-19.md`):

- **Scouts' techs 1706, 1711 and clan 10105** have an army effect on a unit list (scouts, 14 units) the app has no scope for. They are in `researchKnown.json` under `noScope` and not applied. Q3: do scouts take part in a march or an Arena formation? The same answer decides Shadow Dagger, an artifact not imported.
- **624 equipment pieces** are absent from `equipment.json`: their unit list matches no known scope. The census (`docs/research/equipment-scope-census-c5d9eba7334a.md`, the pinned build) names the 8 dropped hosted groups: 4 intersection classes (ranged guardsmen 24956, melee guardsmen 24958, mounted guardsmen 24960, melee specialists 24962; 96 pieces each) and 4 that are neither a union nor an intersection of known scopes (engines 25245, 48 pieces; the union-of-listed-units group 25202, 48; flame units 25366, 96; frozen melee 25359, 48). Group ids are build-specific: match lists by member ids. Q1: which pieces the account wears (an equipment export answers it); and whether the engine should learn intersections.
- **`elsewhere` ids** (207 in `researchKnown.json`) are VIP techs, Modernization II (Skylands realm only) and the Clan Duel branch 28, shut outside a realm group. They read "other realm": quiet, labelled apart from "no effect", and not counted as gaps. This is an owner decision.
- **Dog and Punching Bag**: the server states their health penalty as -1 % where their text says -10 %. The table follows the server (the game wins); TotalStack has -10. The owner has not confirmed which is right in game.
- **Strike-two-squads figures**: a tech's chance is read from the effect's scale coefficient (tenths of a percent); a title's chance is read from its description text (`+N% chance … to strike two squads`) by a strict pattern, because its effect carries no figure. One of each should be checked against the in-game text.

### Read-only run (2026-12-18)

The planner was run (no Apply, nothing written, the output kept out of the repo) on a game profile file read on 2026-12-18 and the owner's saved profile of 2026-12-17. Known facts reproduced: the Hall of Fame at profile level 35 matches the saved entry (nothing to change); the frame Primus Palus gives army strength +7.5; the talent Monsters' strength II goes from rank 0 to 20. Other differences found, all consistent with "the game wins": five talents saved at rank 1 that the game holds at 0 (four double-damage chances, one crypt cost), three talents (two Economy at 20, one crypt) set differently; equipment guardsmen strength 18 to 10 (the owned pieces replace the ticked ones; ten piece ids the data does not know are listed, not guessed); captains, dragon and artifacts differ; many research, clan and artifact ids not in the built-in data are listed as not applied (economy and non-army techs by design, and newer artifacts).

