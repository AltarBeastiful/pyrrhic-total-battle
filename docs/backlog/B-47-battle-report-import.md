---
type: reference
title: "B-47 Import a real battle report: adapt the setup, compare bonuses and battle order"
created: 2026-12-15
tags: [backlog, spec, battle-report, march, ready-for-agent]
related: ['[[B-37-prime-arena-report-faithful-planner]]', '[[B-42-artifact-random-lines]]', '[[B-19-equipment-sets]]', '[[design-rules]]']
---

# B-47 Import a real battle report: adapt the setup, compare bonuses and battle order

Status: `ready-for-agent`. From the 2026-12-15 grilling (Q1 to Q22). Cite [[design-rules]] in any UI brief. Standing criteria: the benchmark rating does not regress, and every test runs on the TS and the kernel path.

## Problem Statement

The owner fights real battles and the game's report is the only ground truth. Today there is no way to see whether Pyrrhic models that battle: he rebuilds the captains, gear, artifacts and target by hand, then guesses where Pyrrhic's strength, health and crit differ from the report, and where the strike order drifts. tba-analyze already exports reports as JSON, but nothing in Pyrrhic reads them.

## Solution

An "Import battle report" button in the March section, next to the existing import, opens one dialog with three tabs. It accepts a dropped file (and, once the URL form is confirmed, a URL). Importing builds a scenario and never touches the account until the owner applies it.

- **Adapt**: a per-section apply step (all ticked by default, before and after shown) for target and march type, captains, equipment, artifacts, dragon and tier ranges.
- **Bonuses**: the report's strength, health and crit per unit against Pyrrhic's, for the adapted scenario.
- **Battle order**: the report's hit order (which of your stacks the enemy targets first) and strike sequence, each beside Pyrrhic's, with the first divergence highlighted.

## User Stories

1. As a player, I want to drop a tba-analyze export into the March section, so that I can check Pyrrhic against a battle that really happened.
2. As a player, I want the import to build a scenario and leave my saved account untouched, so that a wrong import never overwrites my autosaved and synced account.
3. As a player, I want one checkbox per section in the apply step, all ticked by default, so that I can apply only the parts I trust.
4. As a player, I want each section to show before and after, so that I see exactly what applying changes.
5. As a player, I want the target set as an event plus level and the march type set to a monster march, so that Pyrrhic fights the same squad.
6. As a player, I want captains added when I don't have them and their levels set from the report, so that I don't build the trio by hand.
7. As a player, I want the captain order taken from the report, so that the lineup matches the real march.
8. As a player, I want many captain level changes shown as one expandable summary line, so that the apply step stays short.
9. As a player, I want the dragon added if missing and its level and grade set, so that it matches the report.
10. As a player, I want artifacts added if I don't own them, with level and star segment set, so that the unique pieces match.
11. As a player, I want an artifact's random lines copied with the piece, so that its known values are not lost.
12. As a player, I want a random line Pyrrhic cannot express to be listed and not dropped silently, so that I know what is missing.
13. As a player, I want equipment matched from the pieces I own by slot type and tier, so that I never have to add gear I don't have.
14. As a player, I want ties broken in favour of pieces already switched on, then pieces in the same player-made set, so that the result is stable and close to my setup.
15. As a player, I want a missing equipment slot left empty and listed, never filled from another tier, so that the numbers stay honest.
16. As a player, I want as many full captain loadouts as my gear allows, so that the scenario is as close to the report as I can reach.
17. As a player, I want a line such as "7 of 8 pieces matched, 1 missing" above the apply step, so that I see the coverage before applying.
18. As a player, I want troop counts left alone, so that my stacks are not overwritten.
19. As a player, I want the unlocked tier ranges set from the highest tier in the report, shown only when they differ from mine, so that the screen stays quiet when nothing changes.
20. As a player, I want all other bonus sources (research, buffs, clan, VIP, monuments) left untouched, so that the import changes only the setup.
21. As a player, I want a Bonuses tab comparing report and Pyrrhic strength, health and crit per unit, so that I can see where my model is off.
22. As a player, I want the comparison made on the adapted scenario even before I apply it, so that a gap is never just a different setup.
23. As a player, I want the gaps grouped by troop type and expandable to units, so that I see the pattern first and the detail on demand.
24. As a player, I want the biggest gaps first and rows with no gap collapsed, so that I read the problem quickly.
25. As a player, I want the artifact's strength against epic monsters included in strength and labelled as target-specific, so that the figure matches what the battle used.
26. As a player, I want effects the report cannot resolve hidden, so that the table is not cluttered with unknowns.
27. As a player, I want the importer to use a ready per-unit strength, health and crit table when tba-analyze provides one, so that the comparison gets exact once the export improves.
28. As a player, I want a Battle order tab with the report's strike sequence and Pyrrhic's side by side, so that I see where they part.
29. As a player, I want the first divergence highlighted, with striker, target and damage gap per step, so that I find the cause fast.
30. As a player, I want the re-simulation to use Pyrrhic's own defender data, so that the diff measures our model.
31. As a player, I want a separate banner when the report's defender differs in counts, strength or health, so that a defender mismatch is not mistaken for a bonus gap.
32. As a player, I want a clear refusal when the file is not a tba-analyze export, so that I know what went wrong.
33. As a player, I want a clear refusal when the report is not a monster attack, so that I'm not shown a meaningless diff.
34. As a player, I want a clear refusal when the report has no battle steps yet, so that I retry later.
35. As a player, I want an unknown game data or decoder version to still import with a "unit data may be out of date" banner, so that a good report is not blocked.
36. As a player, I want imported reports kept for the session only, so that nothing extra is stored in my account.
37. As a player, I want a URL import that fetches the report in my browser, so that I can paste a link instead of a file.
38. As a player, I want a "download the file and drop it here" message when the site blocks the fetch, so that I am never stuck and no proxy sits between us.
39. As a maintainer, I want a trimmed sample report kept as a test fixture, so that a later tba-analyze format change is caught.

## Implementation Decisions

- **Scope.** Epic-monster attack reports only. Arena and PvP reports are refused with a message; an arena import is a later story and reuses the arena's own model (B-37, B-46).
- **Parsing.** A pure, tested in-app parser reads the `pyrrhic-v1` report (`meta`, `attacker`, `bonuses_by_unit`, `steps`), the one format the importer reads since B-55 and B-57. No agent or converter runs at import time. It checks the decoder version and game data, and keeps only the fields it needs. A file in any other format, including the old tba-analyze `document`+`names` export, is refused with "This file is not a battle report Pyrrhic reads."
- **Scenario, then apply.** Import produces a scenario object. Applying writes the ticked sections to the account through the existing store actions, as one undoable step per section where the store allows.
- **Adapted fields.** Target (event plus level) and march type; captains with order and levels; dragon level and grade; artifacts with level, star segment and random lines; equipment switched on from owned pieces; tier ranges. Troop counts and every other bonus source are never touched.
- **Additions.** Captains and artifacts may be created when missing. Equipment is never created.
- **Dragon (decided 2026-12-15).** Pyrrhic's dragon is a free strength and health bonus map with no level or grade. The pyrrhic-v1 format gives no dragon values (only level and grade), so v1 reads no dragon and the Dragon section does nothing. Were a format to state the army strength and health the dragon gives, the importer would fill those lines and skip the "against players" lines.
- **Equipment matching (decided 2026-12-15).** Pyrrhic stores equipment as named sets at a quality, not as pieces with a tier. A report piece is matched by effect: the same stat family and the same value as one quality of an owned set entry. Prefer one already switched on, then one in the same player-made set. No match leaves the piece listed as unmatched. Never cross qualities. Report equipment ids and names are not used for matching.
- **Tier ranges.** Set per row from the highest tier in the report; offered only when it differs.
- **Bonus comparison.** Source: the pyrrhic-v1 `bonuses_by_unit` table, read as given per unit (strength, health, crit); nothing is summed from effects. The strength against epic monsters is folded into strength and labelled. The comparison runs on the adapted scenario whether or not it is applied. Rows aggregate by troop type, expand to units, sort by largest gap, and collapse at no gap.
- **Battle order (decided 2026-12-15, widened by B-58).** Pyrrhic has no swarm defender units, so the tab compares your own stacks only, in two tables: the order they are hit in (the report's defender steps name which of our units each hit lands on; Pyrrhic's counterpart is its kill order; a stack the report shows wiped is tagged) and the order they strike in, each against Pyrrhic's order for the same army. It highlights the first divergence of each. There are no defender stat or per-step damage columns, and no defender banner.
- **Failure modes.** Refuse: not a tba-analyze export, not a monster attack, no battle steps yet. Warn and continue: unknown game data or decoder version.
- **Persistence.** The report lives for the session only; only applied changes persist as part of the account. No schema change is needed for the report itself; adding captains, dragon and artifacts uses the existing account shapes.
- **UI.** One dialog from the March section, three tabs, apply step on the Adapt tab.
- **URL import.** A direct browser fetch with a file-drop fallback and no proxy. The exact URL form and cross-origin behaviour are unconfirmed: check the CORS headers of one real report URL before building this part, and if blocked ship file import first.
- **tba-analyze follow-up (outside this repo).** Optionally emit a per-unit strength, health and crit table. Not blocking.

## Testing Decisions

- A good test drives external behaviour only: what the dialog shows and what the account holds after Apply. It does not assert parser or diff internals.
- One seam, at the top: the import dialog rendered against a known test profile with the trimmed sample report. It covers the Adapt lists (matched, substituted, missing) and the store after Apply; the Bonuses gaps per type; the Battle order first divergence; the three refusals; and the stale-data banner.
- The Battle order and any engine-touching assertions run on both the TS and the kernel path; write them once and run them on both.
- A tiny pure-parser test is added only if a format error cannot be reached through the dialog.
- Prior art: the account dialog tests and the March section tests that render a section against a seeded store, and the engine tests that run on both paths.

## Out of Scope

- Arena and PvP reports.
- Importing or changing troop counts.
- Any bonus source other than artifact random lines (research, buffs, clan, VIP, monuments).
- Adding equipment the player does not own.
- Persisting reports, or a report history.
- Explaining why a divergence happens; the tab only shows where.
- Defender stacks as units, per-step damage and a defender-mismatch banner (no swarm defender data exists). The defender's steps are read only to say which of our stacks each hit lands on (B-58).
- Changing the battle model itself. A finding from this tool becomes its own story.
- A proxy or server for URL import.

## Further Notes

- The sample is the 2026-12-15 Arachne's Swarm level 50 attack (a loss). Trim the fixture to the fields the parser reads.
- Some report effects are only partly resolved (several carry no name). They are hidden by decision, so the Bonuses tab can look cleaner than the real gap until tba-analyze improves.
- URL import (stories 37, 38): the owner's server sends `Access-Control-Allow-Origin: *` (verified 2026-12-15), so the URL field's direct fetch works; the drop-the-file message is only the fallback when a fetch fails.
- The pyrrhic-v1 format does not state what the dragon gives the army (only its level and grade), so the Dragon section does nothing and the Adapt tab hides it.
