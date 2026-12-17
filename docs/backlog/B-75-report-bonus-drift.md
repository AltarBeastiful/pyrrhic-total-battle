---
type: reference
title: "B-75 Import report: the Bonuses tab shows where Pyrrhic has drifted from the battle"
created: 2026-12-17
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-64-report-bonuses-share]]', '[[B-69-report-bonuses-epic-split]]', '[[B-70-report-bonuses-by-source]]', '[[design-rules]]']
---

# B-75 Import report: the Bonuses tab shows where Pyrrhic has drifted from the battle

Status: `ready-for-agent`. Owner, 2026-12-17: the Bonuses tab is impossible to read; it must show where Pyrrhic's bonuses drifted from the live report, the army-wide gap and the gap per type separately, as a list with possible explanations (25 or more could be a strength bonus). This **replaces** the tiles, share percentages, per-group cards and By-source table of B-61 to B-70. Cite [[design-rules]]. Standing criteria: benchmark rating does not regress; `pnpm format:check` clean; no explanatory sentences; never claim a detection that cannot be proven.

**Blocked by:** None.

### Corrected spec
Compare: the march with the report's captains, artifacts, dragon and matched equipment applied (never the saved setup's own captains/gear: fighting with others is not drift; header names the captains fought with and the fight date). Report without a dragon: switch the dragon off for the compare (apply.ts currently leaves it on: false gap). Artifact/captain upgrades made since the fight are therefore not rows; the Import sections cover them. Equipment matches by value; a report piece with no equal saved entry is a difference, an unworn saved piece is not. Toggles the report cannot show (pills, titles, VIP, custom, hero, events) stay as saved and are part of Pyrrhic's unlisted figure.

Delta = battle - Pyrrhic. Two lists, then matches.
1. **Army** (every unit / the value the measured families share): listed differences (certain, source named) and the unlisted gap, as SEPARATE rows, never netted.
2. **By type** (melee, ranged, mounted, flying, guardsmen, EMH, monsters...): only what remains after the army-wide unlisted part = family gap - army gap. Army gap = the value the most measured families agree on; with fewer than two families, or a tie, nothing is called army-wide and all go by type.
3. Collapsed matches (tick). **Not measured**: a family with no clean hit/wipe or disagreeing units is a glyph with "-", never a number, never filled from other families. Listed differences for it are still shown.

Possible explanations (only on unlisted rows; dashed chip with "?" glyph, accessible name "possible"; never a tick, never preselected):
- candidates only from UNLISTED sources whose stat signature and scope fit: +25 pills not already on (strength: clan, kingdom, personal; health: clan, personal), or -25 for one that is on; titles (army 10/25/75/100/150; health also 10 and 25) if none worn; VIP level only if (table(L) - table(current)) equals the gap on BOTH strength and health (vip.json: +0.5 per level to 8, +1 to 24, 25 = +25); a Pyrrhic unlisted entry equal to a negative gap (EMH -5 = Customization army +5).
- never: listed sources (Hall of Fame, research, talents, captain level, artifacts, equipment), dragon level and captain stars (the report gives them), VIP for a per-type gap.
- exact fit: list every candidate. No exact fit and |gap| >= 25: "+25 ?" chip plus the remainder with the unaccounted icon. Under 25 with no exact fit: unaccounted icon only. +7.5 must never become 25 - 17.5.

Also: a listed line maps to the Pyrrhic row that holds it, by effect id (`research.json`, Hall of Fame included) or by talent name/rank/value (`talents.json`, the Hero Talents row), never by its report name; lines that only look like research must not appear under research. Unlisted formulas: strength = (damage - bonus_damage)/(striker_count * base strength) - 1 - listed - listed epic, on our non-crit hits; health = damage/(count * base health) - 1 - listed, from the single hit that wipes an untouched or partly lost stack (use the count alive at that hit), no crit; units of a family must agree within 0.01.

**Upgraded since** (owner, 2026-12-17: the Hall of Fame health was upgraded after report 2, so Pyrrhic is right and the report older). A listed levelled source (research, Hall of Fame, talent, captain level or star, artifact) where Pyrrhic is higher than the report, the report's figure being a lower level of the same node in the game tables and the gap exactly what the levels between give, gets the possible explanation "upgraded since" (history glyph, accessible name "possible: upgraded since the fight"). It is drawn quieter than a real gap (no error colour), sorts after real gaps and offers no edit action. Never a claim. In practice only research and talents can show it: captains and artifacts are compared at the report's own levels.

**Test case** (report of 17 Dec, owner's account): army strength unlisted 73 to 80.5 (+7.5, unaccounted); army health Hall of Fame 26.25 to 22.5, marked upgraded since (node 801, level 35 against 30); mounted health +5 unaccounted; EMH health -5, possible Customization army 5; guardsmen and monsters double damage from Hero Talents; no captain, artifact, equipment or strength-by-type row.

- [ ] On the full Arachne fixture against a constructed account, the army list and the by-type list show the expected rows, signs and amounts; a matching account shows the single tick state.
- [ ] A source typed in another Pyrrhic row than the report's category produces no difference.
- [ ] Possible explanations follow the rules above; +7.5 is never turned into 25 - 17.5; VIP only when both stats fit.
- [ ] A family without a clean measurement reads "not measured", never a number.
- [ ] A report without a dragon switches the dragon off for the compare.
- [ ] 1400x900 and 390x844, light and dark: one stat and one scope per row, labelled Pyrrhic and Battle columns.
