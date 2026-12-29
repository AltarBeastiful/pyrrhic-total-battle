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
- Their Damage / Silver priority and Deep search figures: **unknown** (not on the benchmark).

Per account: `tools/theorycraft/out/384-swan-song.md`, `386-swan-vs-total-optimization.md`.

## 6. Why we do not find these armies (measured)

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
plan's mercenary stock over four marches is **unmeasured**. Climb results move a little between runs (wall-clock budget).

## 7. Recommendation

1. **Settle the attack-order rule in game first** (§3). It decides what a count optimiser would optimise, and it may be
   a bug in our engine today.
2. **Then add a count-level "last strike" search** as one more candidate after the sizer, kept only when `rate()` says it
   is better, per the repo's usual gate. The prototype already gains on the owner's army. Production work: kernel
   implementation, smarter moves than random pairs (seed from a flat ladder in several kill orders, then move single
   stacks across a neighbour), then check it against the benchmark and the plan stops before shipping.
3. Keep expected double damage out of our summary (our design), but add it when comparing with their figures.

Nothing in `src/` was changed.

## 8. Not determined

- Their search algorithm, what Deep search adds, and how Damage / Silver works with it (server-side).
- Swan Song on the owner's own army: the browser was not signed in to TotalStack and the method is Pro. To fill this,
  the owner signs in, runs Swan Song on the live setup and shares the counts and bonus totals; experiment 385 can then
  be set beside it. The compare form also prices any army of ours without signing in.
- How their "ceiling" is computed.
- Which attack-order rule the game follows with an epic-monster strength bonus (§3 test).
