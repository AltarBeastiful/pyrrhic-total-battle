---
type: reference
title: "B-100 Citadel: lose less, up to lossless"
created: 2026-12-30
tags: [backlog, citadel, ready-for-agent]
related: ['[[B-99-citadel-calculator]]', '[[design-rules]]']
---

# B-100 Citadel: lose less, up to lossless

Status: `ready-for-agent` (2026-12-30). Owner's grilling of 2026-12-30. Extends [[B-99-citadel-calculator]].

## Problem Statement

The Citadel page offers armies that win, but the player cares about what a win takes from them. Retrained units
cost silver (monsters also dragon coins). Revived units cost gold for nine in ten; the tenth costs silver, silver
and dragon coins for a monster, and for a mercenary it is gone for good, from a stock that does not come back. The
three armies of today do not let the player choose what to spend, cannot aim at losing nothing, and ignore that
their captains, artifacts and equipment could keep a unit alive.

## Solution

The Citadel page offers one choice per thing the player may want to protect, from a lossless army down to one that
spends mercenaries or monsters to save silver. For the lossless army Pyrrhic also picks captains, artifacts and
equipment among those the player owns. When losing nothing is out of reach, it says how much health is missing.

## User Stories

1. As a player, I want a selector over the citadel armies, so that I decide what to spend after seeing the prices.
2. As a player, I want a **Lossless** choice when an army exists that loses nothing, so that the attack costs me no units.
3. As a player, I want a lossless army to lose nothing with either side striking first, at full strength and 5 % weaker, so that "lossless" holds in the real fight.
4. As a player, I want a **Least loss** choice that protects mercenaries first, then dragon coins, silver, gold and time, so that I keep what I cannot replace.
5. As a player, I want a **Silver only** choice with no mercenaries and no monsters, so that I spend neither.
6. As a player, I want to be told when no silver-only army can win, so that none slips in unnoticed.
7. As a player, I want a **Balanced** choice by my exchange rates, preselected, so that monsters and mercenaries are used only when they are worth it.
8. As a player, I want a **More mercs** choice that spends mercenaries to save silver, so that a large stock pays for the attack.
9. As a player, I want a **More monsters** choice that spends dragon coins to save silver, so that I can use them when silver binds.
10. As a player, I want all choices computed by one Generate, so that switching between them is instant.
11. As a player, I want choices that give the same army shown together, so that I do not compare copies.
12. As a player, I want each choice to show silver, gold, dragon coins, time and mercenaries gone, so that the price is visible before I pick.
13. As a player, I want the citadel to revive monsters and mercenaries and retrain troops, so that the losses follow how I take citadels without changing my calculator setting.
14. As a player, I want each stack to say whether to revive or retrain it, so that I do the right thing in the game.
15. As a player, I want at most a share of each mercenary stock sent (half by default), so that one bad fight cannot empty it.
16. As a player, I want to change that share on the citadel page, so that I can spend more when my stock backs it.
17. As a player with a single unit of a mercenary, I want it still usable under the share, so that one big unit is not ruled out by rounding.
18. As a player, I want a single unit that would die shown as gone for good, so that I know there is nothing to revive.
19. As a player, I want the lossless search to try the captains, artifacts and equipment I own at their current levels, so that my gear can keep the army alive.
20. As a player, I want the loadout shown with the lossless army, so that I can put it on in the game.
21. As a player, I want the loadout proposed without changing my Bonuses, so that nothing is applied silently.
22. As a player, I want captains limited to group or epic monster marches left out, so that the loadout works in a citadel.
23. As a player without an imported profile, I want the lossless search to use the gear entered in the app, so that it still works.
24. As a player who cannot go lossless, I want to see how much more health my units need, next to what they have, so that I know what to build toward.
25. As a player, I want that figure computed after my own gear has been tried, so that I am not sent after what I already own.
26. As a player, I never want to be told to hire a mercenary I do not have, so that the page only speaks of what I can do.
27. As a player weighing a new mercenary, I want to add it to my stock and Generate, so that I see what it is worth.
28. As a player, I want the fight log of the chosen army, so that I can check a lossless claim hit by hit.
29. As a player, I want the page to stay responsive while the choices are searched, so that I can keep reading.
30. As a player, I want the selector readable without sentences and never by colour alone, so that it follows the design rules.
31. As a player, I want the merc share and the chosen choice remembered with my profile, so that I do not set them every visit.

## Implementation Decisions

**Choices.** They replace B-99's best, least silver, and fewest mercenaries and dragon coins.

| Choice        | Allowed                  | Ranked by                                        |
| ------------- | ------------------------ | ------------------------------------------------ |
| Lossless      | everything, with loadout | no unit dead; then capacity taken                |
| Least loss    | everything               | mercs gone, dragon coins, silver, gold, time     |
| Silver only   | troops                   | silver, then gold, time                          |
| Balanced      | everything               | the marker rates (default choice)                |
| More mercs    | troops and mercs         | silver, then mercs gone                          |
| More monsters | troops and monsters      | silver, then dragon coins                        |

Every choice must win the four fights of B-99 and stays within the merc share. No choice's army is beaten on every
cost by another army allowed to that same choice.

**What a unit may be in More mercs and More monsters** was not said in the grilling: the table reads "More mercs" as
without monsters and "More monsters" as without mercenaries.

**Recovery.** A citadel rule, separate from the march's recovery setting: revive monsters and mercenaries, retrain
troops. It is one value the planner receives, so that it can become a setting later.

**Merc share.** A percentage of each stock limiting how many are **sent**, default 50, rounded up. It is a citadel
input stored with the profile (schema version and migration). Unlimited stock is not limited.

**Gear.** The planner request carries candidate loadouts, each already resolved to bonus totals, so the planner stays
pure. Candidates come from the owned captains (at most three, with the hero), artifacts (at most three) and
equipment, with the citadel exclusions of B-99. The space is too large to try whole: screen loadouts first and
search armies on a shortlist, as the captain advice does. Only the Lossless choice uses them; the others use the
active bonuses.

**Lossless search.** The cost-ranked search does not find zero-loss armies, so Lossless needs its own objective:
deaths, worst of the four fights. An army that loses nothing has one stack whose unit health outlasts every hit it
takes, while the other stacks are not preferred targets.

**Missing health.** When no lossless army exists, report for the units the player has the health bonus at which one
of them would absorb the hits, beside the bonus they have now. Mercenaries absent from the stock are never named.

**Speed.** Several objectives and loadouts multiply B-99's search (about 10 s in a browser on 16 cores). Share the
armies tried across objectives, run on the worker pool, and move to the kernel only if measured too slow. Same
request, same answer on any machine.

## Testing Decisions

A good test states what a player would see: which choices are offered, what each army may hold, what dies, what it
costs, the loadout and the missing health. Nothing about how the search finds it. Tests are written once and run on
both paths, red first. Invented profiles only. All seams exist already:

- **The citadel planner** (request in, choices or shortfall out), the main seam: each choice respects what it
  allows and the merc share, wins the four fights, and ranks as the table says; lossless means no dead in all four,
  checked with the replay; loadouts come only from the candidates given.
- **The citadel request builder**: recovery rule, merc share, and candidates from owned gear only.
- **The page component test**: pick a choice, see its army, costs, loadout and log, or the missing health.
- **Schema migration test** for the stored inputs.
- **Benchmark:** citadel cases with one big mercenary, lossless and not. Only the owner registers a baseline, and
  existing rows must not move.

## Out of Scope

A dragon coin budget, a static page of TotalStack's lossless setups, auto-selecting gear for any choice but
Lossless (to be looked at again), naming mercenaries to hire, a user-facing recovery setting for citadels, and any
call to TotalStack from the app.

## Further Notes

- How TotalStack does it is in `docs/research/totalstack-data/citadel-lossless.md`: one unit outlasts the hits.
- Experiment 400 (Elven 10, no bonuses): one Archdemon VI halves the silver of the best army (420,300 to 204,300)
  and a deaths-only search reaches 4 dead with it, not yet 0.
- TotalStack's Pro trial ends about 2027-01-06. It gave no lossless army on the owner's inputs, so there is no
  reference lossless fight to replay.
- The fight rules are checked against one in-game report. A lossless claim that is wrong costs units for good:
  get a real battle report of a lossless attack before relying on it.
