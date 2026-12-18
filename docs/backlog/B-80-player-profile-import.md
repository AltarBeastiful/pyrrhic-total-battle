---
type: reference
title: "B-80 Spec: import the player's account from the game"
created: 2026-12-18
tags: [backlog, spec, profile-import, ready-for-agent]
related: ['[[B-76-game-data-fetch]]', '[[B-81-import-research]]', '[[B-82-import-details]]', '[[B-88-import-extension]]', '[[B-89-import-sync-icon-auto-apply]]', '[[B-90-import-final-check]]', '[[0010-player-profile-import-from-the-game]]', '[[B-75-report-bonus-drift]]']
---

# B-80 Spec: import the player's account from the game

Status: `ready-for-agent`. Tickets: B-76 (game data), then B-81 to B-90 (B-77 to B-79 were retired before any work; they were layers, not slices). Decisions: ADR-0010. Supersedes B-73 (research pickers) and B-74 (report fills research): the forms stay and are filled with bonus totals instead.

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
