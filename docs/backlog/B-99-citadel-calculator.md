---
type: reference
title: "B-99 Citadel calculator"
created: 2026-12-29
tags: [backlog, citadel, ready-for-agent]
related: ['[[B-35-prime-arena-battle-type]]', '[[design-rules]]']
---

# B-99 Citadel calculator

Status: `ready-for-agent` (2026-12-29). Owner's grilling of 2026-12-29.

## Problem Statement

To take a citadel the player has to guess an army: enough engineers to break the walls, enough of the right
counters to kill every squad, and no more losses than needed. Pyrrhic only stacks for damage; it does not know
what a citadel holds or how it fights back. The player uses TotalStack's citadel calculator, which is paid after
a trial and fills the whole army even when a cheaper one would win.

## Solution

A Citadel page in Pyrrhic. The player picks a citadel, sees the enemy squads, and Pyrrhic proposes up to three
armies that are certain to win, built from the player's own units, bonuses and capacities, each with what it
costs to recover from and a log of the fight.

## User Stories

1. As a player, I want a Citadel page beside the calculator, so that I can plan a citadel without leaving Pyrrhic.
2. As a player, I want to pick one of the seven citadels (10, 15, 20, 25, 30 Elven; 20, 25 Cursed), so that the plan matches the one I am attacking.
3. As a player, I want the enemy squads shown with their counts, so that I know what I am facing.
4. As a player, I want each enemy squad's tier, types, strength, health and matchup bonuses on demand, so that I understand why a counter was chosen.
5. As a player, I want the page to remember the citadel I last picked, so that I do not pick it every visit.
6. As a player, I want my unit tiers, exclusions, mercenary stock and capacities reused, so that I do not enter my army twice.
7. As a player, I want my bonuses and game import reused, so that my figures are the same as elsewhere in the app.
8. As a player, I want bonuses that cannot apply to a citadel (the Dragon, epic monster and event bonuses) left out, so that the win is not overstated.
9. As a player, I want every proposed army to win whether I or the citadel strike first, so that the turn order cannot surprise me.
10. As a player, I want every proposed army to still win with my strength 5% lower, so that a near-exact kill does not fail.
11. As a player, I want lucky hits (double damage, strike two squads) ignored, so that the win does not depend on chance.
12. As a player, I want exactly enough engineers for the walls, with that margin, so that I do not send engineers to die for nothing.
13. As a player, I want the army to leave leadership, authority or dominance unused when that is cheaper, so that I do not pay for units that are not needed.
14. As a player, I want the best overall army by my exchange rates, so that silver, gold, mercenaries, dragon coins and training time are balanced as elsewhere.
15. As a player, I want the army that costs the least silver, so that I can attack when silver is what I lack.
16. As a player, I want the army that loses the fewest mercenaries and dragon coins, so that I can protect my rare stock.
17. As a player, I want only one army shown when the three are the same, so that I do not compare copies.
18. As a player, I never want to be offered an army that another one beats on every cost, so that each choice means something.
19. As a player, I want the silver to beat the citadel as the headline figure, so that I know the price at a glance.
20. As a player, I want gold, dragon coins, training time and mercenaries lost beside it, so that I see the whole price.
21. As a player, I want losses priced with my revive, retrain or selective setting, Temple level and training reductions, so that the price is the one I will pay.
22. As a player, I want only the units that die to be priced, so that survivors cost nothing.
23. As a player, I want my stacks and their counts, so that I can enter the army in the game.
24. As a player, I want the losses of each stack, so that I know what comes back.
25. As a player, I want to see how many more attacks my mercenary stock allows, so that I can plan the next citadel.
26. As a player, I want a round-by-round log behind a button, for both strike orders, so that I can check it against my battle report.
27. As a player with no engineers, I want a warning about the walls, so that I know why there is no army.
28. As a player with too little leadership to break the walls, I want a warning with roughly how much is missing, so that I know what to grow.
29. As a player who cannot win, I want to be told whether engineers, leadership, dominance or tier is short, and by about how much, so that I never send a losing army.
30. As a player on a slow device, I want the page to stay responsive while it searches, so that I can keep reading.
31. As a player, I want the page to follow the design rules (understandable without sentences, colour never alone), so that it reads like the rest of the app.
32. As a contributor, I want citadels in a plain data table, so that a new level or a corrected number is a data change.

## Implementation Decisions

**Page.** A third page next to Calculator and Prime Arena, following the Prime Arena pattern. It reads the same
army, bonuses, capacities and recovery settings; it adds only the selected citadel, stored with the profile (a
schema version and a migration).

**Data.** A citadels table among the game data tables: enemy units (tier, types, strength, health, bonuses
against types) and, per citadel, the squads and counts. Seeded from the TotalStack capture in
`docs/research/totalstack-data/`, to be replaced by a game-data extract later. It gets a schema, the data check,
a data version bump and a changelog line. `data:fetch` must not overwrite it.

**Engine.** One pure module with two entry points: replay a given army against a citadel (journal, losses, win or
not), and plan (army request and citadel in; up to three armies, or what is missing, out). It runs in the worker.
No network call. TypeScript first; move to the kernel only if the search is measured too slow.

**Fight rules**, as read from three TotalStack logs and two runs:

1. Siege: engineers hit the walls first. The walls never attack, and the plan requires them destroyed here.
2. Battle: the two sides alternate. The strongest surviving enemy squad that has not struck this round goes
   next (its strength follows its surviving count). Each squad strikes once a round, engineers included.
3. An enemy squad hits the player stack it has the highest matchup bonus against.
4. With no bonus against any stack, it hits the biggest stack.
5. Damage is count × strength × (1 + bonuses + matchup); kills are damage ÷ health, rounded down.

Still open, to be settled by replaying the reference fights: whether "biggest" means total health or total
strength, how ties are broken, whether leftover damage carries to the next hit, and the order in which the
player's own stacks strike and pick targets.

**Objective.** A candidate must win in both strike orders with strength at 95%. Damage is then irrelevant and
only cost ranks: the existing marker rates (5% silver, gold or mercenaries, 8% dragon coins, 40% time, each worth
the same) compare a candidate with the best found so far. Recovery is priced by the existing recovery functions
on the dead units only, batches of ten included.

**Criteria reused:** recovery pricing, the marker rates, stocks, exclusions and capacities, no offered army
dominated on every cost.

**Criteria not used:** damage ratios, the stack-size ladder and strikes by size position, the four-march horizon
and all-in, the slider stops, the two-troop-stack minimum, token stacks, folding to five stops, Tight and round
to tens. Sheltering mercenaries under troops is not a rule here: the replay says who dies, and a lost mercenary
is simply a cost.

**UI.** Cite the design rules in the brief. Enemy squads, then the choices, then the chosen army's stacks, costs,
spare attacks, and the log behind a button. Wall warnings are their own message, not a generic failure.

## Testing Decisions

A good test states what a player would see (who wins, what dies, what it costs, which warning) and nothing about
how the search finds it. Tests are written once and run on both paths, red first.

- **Main seam: the citadel module.** Replay: the three captured TotalStack fights reproduce hit by hit (target,
  damage, kills, order). Plan: every returned army wins both orders at 95% strength, uses no more than the
  capacities and stock, none dominates another, and each shortfall case returns its own reason. Invented
  profiles only.
- **Page:** one component test, in the style of the Prime Arena frame test: pick a citadel, plan, see the
  choices, the log and the wall warning.
- **Data:** covered by the existing data tests once the table has a schema.
- **Benchmark:** citadel cases with TotalStack's armies priced by our engine; ours must not cost more. Only the
  owner registers a baseline, and existing benchmark rows must not move.

## Out of Scope

Editing stacks by hand, share links, planning several attacks together, chance effects, levels other than the
seven, the game-data extract, rallies with clan members, and any call to TotalStack from the app.

## Further Notes

- Assumptions not yet confirmed by the owner: captains limited to group marches or epic monsters do not count;
  event bonuses do not count.
- The owner will supply one or two real citadel battle reports. They are the final check on the fight rules and
  are never committed.
- TotalStack's Pro trial ends about 2027-01-05. Capture any further reference fights before then.
- TotalStack's armies show a useful pattern for the search: one large stack to absorb hits, and counter stacks
  sized to kill a squad before its first strike.

## Settled while building (2026-12-29)

The three captured fights replay hit by hit with these rules, which replace the open points above:

- A side's "target" is the one it takes the most health from in that hit (capped at what the target has left),
  ties going to the one that hits back hardest. It is not the highest matchup bonus alone.
- Damage carries over between hits.
- An army is offered only if it wins at full strength and 5 % weaker, both strike orders. "Lost" and the price are
  each stack's worst of those four fights; the log can show each of them.
- A shortfall ("about … more leadership") comes from a shorter search than the plan itself, so it can overstate.
- Not checked against an in-game battle report yet.

## Settled with the owner (2026-12-30)

- The answer is laid out as the March is: figures, the armies on a bar (cheapest silver first) with their costs, the
  pools as stack pills, then the HP profile and the battle story folded. Nothing is edited or saved there.
- Losses: "Units lost" in the figures; per stack in its tooltip and details.
- The Dragon, events and group or epic monster captains cannot be used in a citadel, and are not offered.
- The search is a portfolio: 12 seeded searches, then 6 from everything they found, on the worker pool
  (`src/engine/citadelPortfolio.ts`). Same request, same armies on any machine; about 10 s in a browser on 16 cores.
- **First game report (2026-12-30, Elven 10): replayed 12 of 12 hits, every damage figure and loss exact**, with the
  report's own bonuses plus what it shows only in the damage lines. The siege is additive, `20 × (1 + bonuses + 98 %)`
  for Catapult II, confirmed to the unit by the wall hit's bonus share. The report is not kept in the repo.
  Kingdom Strength Bonus (+25 %) was on and is not in the report's list.
  TotalStack's 54 catapults with 197 % army strength does not follow from this. ADR-0006 asks for two more reports.
