# 0027 — TotalStack's Swan Song against our optimizer (2026-12-29)

TotalStack v2.5.0 (dated December 25, 2026) added **Swan Song**, "a new stacking method that focuses on getting a last
strike from your stacks before they die. Monsters may die first, which often results in higher damage." The owner asked
for everything we can find about it and a comparison with our optimization.

Every statement below is marked **measured** (an experiment or a server answer), **read** (their page or bundle),
**inferred** or **unknown**.

## 1. What TotalStack says (read)

- Release note, in the shipped bundle (`https://totalstack.ca/assets/index-CP1G2zCV.js`): the sentence above, then "It
  outperforms every competing calculator tested, and every older Total Stack method, on every benchmark", and "It also
  works with the Damage / Silver priority, which now gets more damage from your silver than before."
- **Deep search**: "A longer Swan Song search that usually adds a little more damage", for Clan Manager and the
  memberships it grants. The client sends `epicSearch: true`, plus `epicSearchDepth: "deep"`, and falls back to
  `"standard"` when the server answers busy or timeout.
- Swan Song is a Pro feature for Epic Monster battles. The card says "Aims for the most damage from your army"; a hint
  under it says "Adding your next lower tier often raises damage." Under Total Optimization: "Swan Song scores higher on
  every benchmark, dealing up to 13% more damage and running about 3x faster."
- **The calculation is server-side**: `POST /api/calculations`, `/api/calculations/optimize`,
  `/api/calculations/compare-armies`. The client holds no sizing code for it, so the algorithm is **unknown**.
- Third parties: a web search on 2026-12-29 found nothing about it.

## 2. The benchmark page (read)

`https://totalstack.ca/benchmark`, public, "Last full run December 23, 2026": 15 invented accounts, every calculator's
army for each, and a rating = damage ÷ "ceiling" ("a proven limit that no army with the same bonuses and housing can
exceed"; how it is proven is **unknown**). Averages: Swan Song 94.3 %, Total Optimization 88.3 %, TB Clan Portal 86.8 %,
AaO 86.2 %, Elite Preservation 84.7 %, M's Preservation 83.8 %, Total Calculator 81.8 %, Kaiculator 78.9 %, Family Gang
77.8 %, Battle Teddies 74.7 %. Swan Song takes 1.3–2.1 s a calculation on their M1 Pro, Total Optimization 3.1–6.7 s.

The page's **Compare your own armies** form takes housing, health and strength bonuses, enemy squads and two or more
armies, and returns each army's damage. It asks for no name, e-mail or sign-in. Submitting sends the bonuses and counts
to their server (their privacy note says coded account or browser ids may be linked to usage). We submitted only example
armies, about ten times.

The 15 accounts and their Swan Song armies are in `tools/theorycraft/384-swan-song.data.ts`, read off the rendered page.

## 3. Their battle arithmetic (measured)

Replaying their armies in our engine reproduces their figure only roughly (up to 14 % low on one account, experiment
384). Probing their compare form and fitting all 15 accounts gives a rule that matches **all 15 within 0.12 %**, which is
their three-figure rounding:

1. attack order is base damage **including the army's "strength against Epic Monsters"** (ours leaves it out,
   `src/engine/battle.ts` `attackOrder`);
2. damage is the average of the enemy-first and army-first openings (ours too);
3. plus the **expected** double damage, ×(1 + chance) per hit (ours prints it as upside only).

The controlled probe for (1): Spearman III ×150,000 (melee health +900 %) and Archer III ×100,000 (ranged strength
+100 %). With no epic bonus their server answered 56.2 M (the archers strike first); with +1,000 % it answered 359 M (the
spearmen strike first). Our arithmetic predicts 56.16 M, and 216 M excluding the bonus against 358.7 M including it.

**Confirmed live** (experiment 387, §6): with the bonus at 500 % the order of strikes in their Battle Journal is base
damage **with** the bonus (W2 before A2 and AB; without it A2, AB, W2). The same journal shows that everything else is
our model to the unit: death order is total HP descending, and at 0 % their enemy-first total (47,306,235) and army-first
total (49,557,065) equal our engine's min and max for the same counts. Their average is higher than ours only by the
expected double damage, and with the account's guardsmen chance left out (they were not given it) the rule reproduces
their shown figure **exactly on all 11 live armies**.

**Which is right in the game is unknown.** Our rule was settled on reports of 2026-09-11 and 09-13
(`docs/research/battle-model-observations.md` §1c) whose bonuses had no epic-monster strength, so the two rules could not
differ there. If the game follows theirs, our order is wrong whenever that bonus is above zero and stacks carry different
strength bonuses.

**The test that settles it:** one Epic Monster march with two troop types whose strength bonuses differ, on an account
with an epic-monster strength bonus E, with counts such that `n1·s1·(1+b1) > n2·s2·(1+b2)` but
`n1·s1·(1+b1+E) < n2·s2·(1+b2+E)`, plus a third stack with more HP than both. The report's hit lines show who struck.

## 4. What a Swan Song army looks like (measured, experiment 384)

- **Not a fixed kill order.** Troops and monsters are interleaved, and monsters often take the first positions: they die
  at positions 1–15 on Max account, 1–17 on Half Dominance, 1–24 on One captain. Mercenaries die last on the two merc
  accounts with few of them.
- **The HP ladder is uneven.** Spread between the biggest and smallest stack is usually several hundred to two thousand
  per cent, against tens for our Elite sizer. Early account: twelve stacks between 3.7 M and 4.3 M HP, then two tiny
  monster stacks of 0.27 M that die last and strike 3–4 times.
- **Fewer, bigger stacks** in most cases (14 against our 19 on Early account, 20 against 29 on Mid).
- **More stacks strike in the round they die**: e.g. 15 of 20 on Mid account, against 7 of 29 for our march.

Why that helps (**inferred**): the enemy kills four stacks a round, highest HP first, and our attacks fall between those
kills in base-damage order. A stack due to die in this round strikes only if it comes early enough in the attack order.
Swan Song arranges counts so HP order and attack order agree as far as possible. Putting monsters on top follows from the
same thing: whichever stacks hit hardest for their HP position go where they still get the strike.

## 5. Against ours (measured)

One march, average of the two openings. "Our search" is `searchPriority` (average damage), 10–20 s an account. The plan
(four marches) is not compared: it refuses an account without mercenaries, and the benchmark is a one-march measure.

| | in their arithmetic | in our engine's arithmetic |
|---|---|---|
| Swan Song over our Elite-order search | +13.1 % average (+7.6 … +19.4) | +7.7 % average (−5.6 … +13.8) |
| Our search's rating on their benchmark | 83.4 % (Swan 94.3, Total Optimization 88.3) | — |

- Our search with M's Preservation and damage trades (experiment 386) is still below their Total Optimization on 12 of 15
  and level (+0.3 … +0.4 %) on three. Swan Song is 6–21 % above it.
- In our arithmetic Swan loses on Split bonuses (−5.6 %) and ties Leadership only (−0.1 %): the two accounts where the
  attack-order rule matters most.
- **Silver.** Swan usually costs more: +16 % on Early, +10 % on Mid, within ±3 % on nine accounts. Damage a silver is
  still better than our search's on 11 of 15 (range −11 % … +13 %). Gold is about equal.
- Their Damage / Silver priority and Deep search figures: not on the benchmark (Damage / Silver measured live in §6).

Per account: `tools/theorycraft/out/384-swan-song.md`, `386-swan-vs-total-optimization.md`.

## 6. Live, on the owner's army (measured, experiment 387)

Run on 2026-12-29 in the owner's signed-in browser (free Pro trial; no quota counter shown). The calculator was blank,
so the army was entered from the export of 2026-10-22: 11,815 / 2,000 / 2,000, G1–G3, S1–S2, M3, six mercenaries with
their stocks as caps, "By Battle Report" bonuses equal to the export's totals, four standard enemy stacks. The site's
local state was put back afterwards (no difference left); nothing was saved to a profile or preset.

One march, their counts replayed in our engine (average of the two openings; silver and gold priced by our recovery
rules, from the export's settings, so they differ from the site's):

| march | shown by them | our average | our min | silver | gold | stacks | hired |
|---|---|---|---|---|---|---|---|
| Swan Song, max damage | 48,914,646 | 48,431,650 | 47,306,235 | 5,716,119 | 17,508 | 17 | 344 |
| Swan Song, damage / silver | 40,783,353 | 40,291,352 | 39,186,033 | 4,141,313 | 17,577 | 20 | 349 |
| Total Optimization, max damage | 46,025,145 | 45,738,747 | 45,738,747 | 5,681,976 | 17,414 | 17 | 323 |
| Total Optimization, damage / silver | 39,872,224 | 39,598,701 | 39,598,701 | 4,072,398 | 14,882 | 17 | 308 |
| M's Preservation, max damage | 43,601,272 | 43,314,873 | 42,666,246 | 5,686,978 | 17,423 | 17 | 321 |
| Elite Preservation, max damage | 43,497,678 | 43,114,233 | 42,386,725 | 5,646,883 | 17,542 | 16 | 351 |
| **our priority search** (max damage) | – | 42,382,030 | 42,382,030 | 5,646,433 | 17,542 | 16 | 351 |
| free climb from our search | – | 45,595,083 | 44,935,482 | 5,651,638 | 17,427 | 17 | 322 |
| free climb from Swan's counts | – | 48,447,520 | 47,322,105 | 5,715,234 | 17,508 | 17 | 344 |
| our plan, repeated march of 4 | – | 28,107,425 | 28,107,425 | 4,827,043 | 13,592 | 15 | 199 |

- **Swan is +14.3 % over our priority search** (+11.6 % worst case) for +1.2 % silver, the same gold and 7 fewer mercs.
  Our search is also 7.3 % under their Total Optimization.
- **Swan is close to a local optimum:** 60 s of climbing from its counts gains 0.03 %. Climbing from our search reaches
  45.6 M (+7.6 %), still 5.9 % short, so random pair moves from a flat ladder are not enough.
- **Damage / Silver:** 17 % less damage for 28 % less silver than Swan's max damage. In our engine it is level with Total
  Optimization's damage / silver per silver spent (9.73 and 9.72); by their figures 2 % better (7.681 and 7.531).
- **The plan row is not the same question:** it spreads the merc stock over four marches. TotalStack has no stock: a
  march uses the caps as they are, and the same inputs gave the same army three times. What four Swan marches in a row
  would do, lowering the caps each time, is measured in §10.
- **Merc caps** are upper bounds: arbalesters 107 of 114 at max damage, 85 with 500 % against epic monsters; authority
  used 446 of 2,000. No tiny stacks on this army beyond the six Epic Monster Hunters and eight sphynxes.
- **Deep search** was locked on this account, so its gain is **unknown**.
- Total Optimization's card now reads "Leaving soon".

## 7. Why we do not find these armies (measured)

It is **not** the choice of unit types: our sizer on exactly Swan's types does worse than our search on all 15 accounts.
It is the **counts**. `sizeStacks` (`src/engine/stacker.ts`) gives each pool a flat HP ladder in a fixed kill order
(`src/engine/killOrder.ts`), with its level set by that pool's housing and stack count; `searchPriority` then only picks
which types are in. No step moves housing between two stacks to put one higher or lower in the order for a strike.
(Rosters here have 20–44 types, so the subset search is also the greedy one, `EXHAUSTIVE_LIMIT` = 12.)

A blunt climb over the counts (`tools/theorycraft/swan-climb.ts`: move housing between two types, keep if better, three
8 s runs an account, plain TypeScript) reaches these shapes:

| climb against the Swan Song army | average | range |
|---|---|---|
| in our arithmetic (climb optimises ours) | +0.3 % | −4.8 … +14.9 % |
| in their arithmetic (climb optimises theirs) | −3.9 % | −7.5 … −1.5 % |

**On the owner's account** (experiment 385: export of 2026-09-17, scenario C bonuses, which may be out of date):

| one march | min | average | max | silver | gold | stacks | hired fielded |
|---|---|---|---|---|---|---|---|
| our priority search | 6,506,796 | 7,801,084 | 9,095,371 | 2,903,400 | 1,276 | 10 | 254 |
| free climb | 8,121,725 | 8,748,170 | 9,374,615 | 3,390,000 | 1,250 | 11 | 249 |

+12.1 % average and +24.8 % worst case, for +16.8 % silver (damage a silver −4 %). This is one march: what it does to the
plan's mercenary stock over four marches is measured in §10. Climb results move a little between runs (wall-clock budget).

## 8. Recommendation

1. **Settle the attack-order rule in game first** (§3). It decides what a count optimiser would optimise, and it may be
   a bug in our engine today.
2. **Then add a count-level "last strike" search** as one more candidate after the sizer, kept only when `rate()` says it
   is better, per the repo's usual gate. The prototype already gains on the owner's army. Production work: kernel
   implementation, smarter moves than random pairs (seed from a flat ladder in several kill orders, then move single
   stacks across a neighbour), then check it against the benchmark and the plan stops before shipping.
3. Keep expected double damage out of our summary (our design), but add it when comparing with their figures.

Live (§6), climbing from our search alone reached only +7.6 % of Swan’s +14.3 % in 60 s, so the seeds and the moves are
the real work.

Nothing in `src/` was changed.

## 9. Not determined

- Their search algorithm and what Deep search adds (server-side, and locked on this account).
- How their "ceiling" is computed.
- Which attack-order rule the game follows with an epic-monster strength bonus (§3 test).

## 10. Four marches against the plan (measured, experiment 388)

2026-12-29, the army of §6. Swan Song was run march after march, lowering each merc cap by what our rules lose for good
(`ceil(n/10)` of each fielded merc stack), and also with smaller caps. The plan is the app's own (`buildPlanRequest`,
four marches). Both sides are priced by one function (our journal and recovery bill, the export's settings); the plan's
four damage totals equal the planner's own. **This corrects §6:** its 28.1 M plan march was planned without the app's
options; the app's sweet spot is 32.3 M a march.

Four-march totals. "Rated" is `rate()` with `CAMPAIGN.markerRates` against the sweet spot, on the worst opening.

| campaign | worst damage | average | silver | revival gold | dragon coins | queue h | mercs lost | rated |
|---|---|---|---|---|---|---|---|---|
| **plan, sweet spot** | 129,282,606 | 129,282,606 | 16,246,836 | 33,109 | 16,000 | 1,296 | 84 | 0 |
| plan, steady max | 135,290,469 | 135,290,469 | 15,381,243 | 45,001 | 21,640 | 1,499 | 105 | −11.3 |
| plan, silver saver | 88,297,226 | 88,959,701 | 11,332,524 | 23,676 | 12,400 | 1,058 | 66 | −12.4 |
| Swan max damage, full stock | 180,602,705 | 184,244,546 | 22,829,101 | 68,931 | 34,120 | 2,897 | 128 | −17.8 |
| Swan damage/silver, full stock | 153,475,896 | 156,343,015 | 16,783,118 | 68,543 | 32,320 | 1,522 | 125 | −26.3 |
| Swan max damage, sweet spot's mercs | 154,165,180 | 156,809,500 | 22,667,491 | 66,591 | 34,720 | 2,924 | 84 | −26.6 |
| Swan damage/silver, sweet spot's mercs | 132,640,776 | 136,228,038 | 16,227,505 | 58,920 | 28,480 | 1,296 | 84 | −22.7 |
| Swan max damage, steady max's mercs | 165,876,316 | 168,524,185 | 23,037,187 | 67,479 | 34,720 | 2,984 | 105 | −23.7 |
| Swan max damage, stock / 4 | 125,768,744 | 128,413,064 | 22,036,524 | 64,464 | 34,720 | 2,825 | 48 | −37.8 |
| Swan damage/silver, stock / 4 | 108,852,800 | 112,863,084 | 17,170,272 | 64,960 | 33,280 | 1,496 | 48 | −41.5 |

Per march, and the other rows, in `tools/theorycraft/out/388-swan-four-marches.md`.

- **Raw damage:** Swan on the full stock does +39.7 % over the sweet spot (+33.5 % over the steady max) across four
  marches, losing 128 mercs against 84, and paying +41 % silver, 2.1 × the gold, 2.1 × the dragon coins and 2.2 × the queue.
- **At the same silver, queue and merc loss** (damage/silver with the sweet spot's mercs as caps) Swan does only
  +2.6 % worst (+5.4 % average), for +78 % gold and +78 % dragon coins.
- **By the owner's rating every Swan campaign is below the sweet spot.** Against the steady max, full-stock Swan at max
  damage is about even (−0.7 worst, +1.9 average). The rating weighs gold and coins; on damage and silver alone the
  picture is kinder to Swan.
- The gold and coins are mostly the monsters (**inferred** from the coins): Swan fills dominance, the plan's sweet spot
  spends less than half as many coins.
- So the gain of §6 is a one-march figure. What would be worth bringing over is the count shaping inside the plan's
  own trade (its merc and monster budgets), not Swan's budgets.

Run conditions: the owner used the calculator in the same browser for part of the session. Writing was paused until it
stayed quiet for several minutes; only this run's own values were then put back, theirs were kept. The bonus entries
were checked unchanged before resuming, and every march above is checked to fit its stock and housing.

