# 0028 — Beating Swan Song on TotalStack's benchmark (2026-12-29)

Follows 0027. The owner's goal: armies better than Swan Song in every category of https://totalstack.ca/benchmark.
The page has four: rating (damage ÷ a fixed ceiling, so it follows damage), damage, time and stacks, on 15 accounts.

## Where it stands (measured)

| category | state |
|---|---|
| damage (and so rating) | **beaten on 15 of 15**, +0.13 … +1.37 % in their arithmetic |
| stacks | equal or fewer on 15 of 15; fewer on 4 |
| time | **not met**: at their time, one run wins 9–11 of 15 (all 15 take many 60 s runs) |

Per account and the armies themselves: `tools/theorycraft/out/392-beat-swan-armies.md` (experiment 392 re-scores them).

- "Their arithmetic" is the rule fitted in 0027 §3, which reproduces their server's figures exactly on 11 live armies.
  **Our winning armies were not submitted to their compare form**: it would hand them to TotalStack.
- In **our** engine's arithmetic (epic strength left out of the attack order) 13 of 15 are ahead; Three captains is
  −3.3 % and Leadership only −2.4 %. The in-game test of 0027 §3 still decides which order is right.
- Silver is within ±0.6 % of theirs except One captain (+3.6 %).

## The method (`tools/theorycraft/lastStrike.ts`, experiment 390)

It reads the account only (housing, roster, caps, bonuses, enemy squads), never their army.

1. Annealing over **each stack's target HP**, which fixes the death order; a pool's counts are filled from those
   weights, mercenaries may stay under their authority. Moves: die just before / after another stack; strike just
   before / after it; deal the same HP levels again by attack per HP; swap, add, drop, or shift a whole block; **add one
   or two small stacks at the bottom** (they die last and strike the most times).
2. Short runs from flat ladders of random rosters, then repeated reheats from the best.
3. An integer polish on the counts with the same die-before / strike-before moves.
4. The stack count is capped at Swan Song's.

The bottom-stack move was what the three last accounts were missing. Before it, 12 of 15.

## Time (measured, one cold run, TypeScript, one core, loaded 16-core laptop)

| budget | accounts won | mean against Swan Song |
|---|---|---|
| 1.3 s | 0 / 15 | −1.21 % |
| 5 s | 2 / 15 | −0.64 % |
| 15 s | 6 / 15 | −0.14 % |
| 60 s | 9 / 15 | +0.07 % |

The committed armies are the best of many runs.

### AssemblyScript and 16 threads (measured, `kernel/swan/lastStrike.ts`, experiment 393)

Each account gets a budget 70 ms under Swan Song's time on the benchmark page (1.3–2.1 s there, on their M1 Pro; ours is
a Ryzen 7 6850U, 16 threads, one independent seed a thread, about 10 million armies scored an account). The fight is
cheaper than in TypeScript: a stack's earlier rounds follow from its death position, so only dying rounds are played.

**One run wins 8 to 10 of 15 (mean −0.2 … +0.1 % against Swan Song).** The time category is therefore **not met**:
which accounts fall short changes with the seed, by under about 1 % in general. Tried with no gain beyond seed noise:
settings of the anneal and the polish, a mix of temperatures across threads, and passing the best armies round midway.
A second encoding was then tried (`mode` 1: the death order is the state, HP is filled from the order and the housing;
`mode` 2: that, then the weights). Alone it wins 7 of 15, hybrids 6 to 8, and threads split between the two encodings 7,
8 and 10 over three seeds: the same level. 

**More time on the same search** (16 threads, both encodings, one run each): 8 s wins 10 of 15, 30 s wins 12 of 15.
Siege engines, Split bonuses and High Authority still lose at 30 s although winning armies for them exist, so speed alone
does not close this. Their winners share a raised block of three or four high-attack stacks; a move lifting such a block
was tried and changed nothing beyond seed noise (not kept).

```
pnpm exec asc kernel/swan/lastStrike.ts -o ls.wasm -O3 --noAssert --runtime stub --exportRuntime
THEORY=1 OUT=accounts.json pnpm vitest run tools/theorycraft/393-swan-accounts.test.ts
node tools/theorycraft/393-swan-run.mjs ls.wasm accounts.json 0 16
```

**Exact solve for the chosen orders** (experiment 394). Keeping the death and strike orders of the search's four best
threads and solving the counts exactly gains nothing to speak of with whole units (at most 0.05 points): the search is
already at the optimum of the orders it picks. With fractional units the same orders would gain about 0.3 to 1.6 points,
which whole units cannot reach. What limits the fast search is **which orders it finds**.

### Profile, language and two gains (measured, one thread, `node --cpu-prof`)

Where the search spends its time: `fight` 67 %, `build` 14 %, `mutate` 9 %, the rest 8 %. Two changes followed:

- **A bound.** The first stack killed in a round never strikes in it, so the kill order alone gives a ceiling on the
  damage; an army whose ceiling is under what the anneal would accept is dropped before the fight. About ×1.4.
- **The `balance` move.** After a move, one other stack of the same pool takes up the housing difference, so every other
  stack keeps its place in both orders.

At Swan Song's time with 16 threads the search then won 10, 10, 9 and 11 of 15, against 8, 7, 8, 6, 6 and 4 before in the
same session (laptop on battery). An independent scorer re-checked one run's 15 armies: value and legality agree.

The same algorithm in another language, thousands of tries a second:

| build | rate | against AssemblyScript |
|---|---|---|
| AssemblyScript, before | 855 | |
| AssemblyScript, now | 1,213 | 1 |
| C to wasm | 1,422 | ×1.17 |
| C to wasm, SIMD | 1,494 | ×1.23 |
| C, native | 1,890 | ×1.56 |

**A port is worth about 20 % in a browser**, less than either change above; it was not done.

## In the app (`src/engine/lastStrike.ts`, the kernel's `lastStrike`; experiments 395 to 397)

Generate ends with one more pass. Each stop's march, **as the March would show it (Tight)**, is re-arranged by a seeded
anneal over its counts, with the same moves, scored by the plan's own battle and bill. An answer is kept only when the
worst and the average damage do not fall and silver, gold, mercenaries lost, dragon coins and queue do not rise. The
last march and the all-in's marches get the same pass on the stock the earlier marches leave.

- `CAMPAIGN.lastStrike.tries` is work, not a clock: every device finds the same march. `0` turns the pass off.
- The march is then shown as it is (`PlanRow.struck`): raising it again would undo the order.
- The bar keeps its order and its names (`strikeBar`). A stop another one now beats may leave the bar; the sweet spot and
  the silver saver never do.
- Where Tight fields stock the later marches do not have, the stop is replaced only by a march that fits the stock and
  is still as good.

**Measured on 78 stops of the benchmark armies** (`tools/theorycraft/out/397-strike-in-the-app.md`), march shown before
against march shown now: 57 rate better, 21 equal, **none worse, none dearer in any cost**, one stop left out. Rating
+5.8 on average, +0.3 at the median: the 20,000-dominance army gains 55 to 62 % and carries most of that
average, the owner's account 0.9 to 5.5 % damage a stop, a troops-heavy army almost nothing.

**Time.** A whole Generate on the owner's account in headless Chromium, median of six after the first, two rounds:

| build | 16-thread laptop | browser held to one laptop core |
|---|---|---|
| without the pass | 0.49 s | 0.92 s |
| the pass as first shipped (300,000 tries) | 0.76 s | 3.0 s |
| second version (200,000) | 0.53 s | 1.5 s |
| the pass now (100,000) | **0.49 s** | **1.3 s** |

The second column stands in for a weak device (four cores visible, one core's worth of time in all, `CPUQuota=100%`); **no
real phone was timed** at that point (since then the owner's phone: "instant"). The first Generate of a page takes 0.7 s and 1.9 s. Held further down: at half a core 2.4 s without
the pass and 2.9 s with it; at a quarter 5.5 and 7.1 s (first Generate 6.4 and 10 s).

What made it cheaper (experiment 398, 152 searches of the benchmark armies replayed):

- A try redoes only the rows it moved, and the order and its bound come from one merge: about ×1.45 a search, with the
  same marches.
- **Better tries.** More moves that put a stack just before or after another in the death order, more added stacks, fewer
  random resizes and replacements, and a hot first round followed by cooler ones. On fresh seeds, half the tries find what
  all of them found before (mean gain 3.06 against 3.01 %; the owner's account 3.90 against 3.76 %).
- The march on screen gets all the tries, the later marches of an all-in half, a last march a quarter.
- The workers boot while the plan is being searched, and the search runs in short calls so that V8 swaps in its
  optimised code sooner.

Tried and ruled out, on the same replay:

| idea | result |
|---|---|
| Binaryen `--converge`, SIMD enabled, unchecked indexing | 0 to 1.5 % faster |
| cheaper random numbers | nothing |
| stopping a search that stalls | −10 % of the gain for half the tries, worse than halving them |
| other cold temperatures, round counts, single-unit steps, share of double moves | within noise |
| another language | about 20 % in a browser (above) |

What is left in a try is evenly spread: scoring 45 %, making the move 40 %, the bill 9 %, the logarithm 5 %.

**Limits.** A March edit (a type taken out or put back) re-sizes with the old sizer and loses the arrangement. The
advisor's baseline does not include the pass. A page with no worker skips it. Which attack order the game uses with
the epic strength (0027 §3) is still open; the pass uses the app's.

## The app on TotalStack's fifteen accounts (experiment 399)

Generate with the pass, against Swan Song's army for the account, in our engine and in the worst opening
(`tools/theorycraft/out/399-app-on-the-swan-benchmark.md`):

- **The pass holds**: over four marches 32 stops, 26 better, none worse or dearer, +5.9 % damage on average.
- **The app does not beat Swan Song on damage**: its hardest stop is ahead on 2 of 15 and behind by 1 to 40 % on the others.
  It is cheaper in silver on every account, and in coins wherever it spends any. By the owner's rating the best stop is ahead on 8.
- The pass cannot close that: it may not raise a cost, and most of these bars hold one stop that leaves housing or
  dragon coins unused. A stop that spends up to the housing for the most damage would be a new stop on the bar.

### The "Max damage" stop (experiment 401, shipped 2026-12-30)

The owner's answer: a last stop on the bar with the most damage the housing and the stock allow, whatever it costs, and an
option to hide it (menu, "Max damage on Generate"). Same search, costs not counted, from the hardest stop's march, on
several seeds side by side on the worker pool; the best campaign wins, and it is left out when it adds under 1 %. Hidden,
it is not searched. The other stops and the recommendation do not move. First march against Swan Song's army, worst opening:

| seeds × tries | ahead, planned over 1 march | over 4 marches | time an account, one thread |
|---|---|---|---|
| 1 × 400,000 | 9 of 15 | 8 of 15 | 0.10 to 0.15 s |
| 4 × 400,000 | 12 | 12 | 0.4 to 0.6 s |
| **4 × 800,000 (shipped)** | **14** | **13** | 0.8 to 1.2 s |
| 8 × 400,000 | 13 | 12 | 0.8 to 1.2 s |
| 16 × 200,000 | 10 | 10 | 0.8 to 1.2 s |

It deals 13 % more than the hardest other stop on average. Starting from a second stop as well adds nothing. Over four
marches the mercenaries must last, and Swan Song's armies are one march: that is where one more account is lost.

Owner's 10-07 account: 37.6M a march for 3.4M silver and 17 mercs, against 34.6M, 3.1M and 14 for Steady max.
Generate, median, with it / hidden: laptop 0.53 / 0.51 s, one core 2.5 / 1.35 s, a quarter of a core 12 / 6.3 s.

**Known limits.** The advisor's campaigns have no such stop: with it selected, the advice is read on the sweet spot. Tight took minutes on
armies with many monsters; fixed the same day (B-109).

## A bigger budget (experiment 402)

37 armies (ours, two of the owner's exports, TotalStack's 15), four marches, campaign totals against today's budget:

| budget | TotalStack's armies: damage · rating | ours: damage · rating | stops better / same / worse rated | s an army, one thread |
|---|---|---|---|---|
| normal stops ×4 | +2.00 · +2.51 | +0.35 · +0.58 | 80 / 24 / 15 | 0.35 → 0.89 |
| normal stops ×16 | +3.49 · +4.10 | +0.56 · +0.78 | 84 / 25 / 10 | 3.0 |
| normal stops ×64 | +4.39 · +4.84 | +0.58 · +0.82 | 86 / 24 / 9 | 11.5 |
| Max damage ×4 | +0.66 · +0.69 | +0.30 · −0.35 | 25 / 8 / 4 | 1.6 → 6.5 |
| Max damage ×16 | +1.04 · +1.23 | +0.43 · −0.46 | 26 / 6 / 5 | 26 |

- Better on average, not on every stop: a longer walk is another walk. Keeping the better of both searches would end that.
- Normal stops get no dearer on average (silver −0.1 to −0.2 %, mercs lost −0.8 to −1.4 %). Max damage may buy damage with mercs.
- The plan's own search ×4 changes 7 of 118 stops, and two disappear: not worth it.
- Accounts ahead of Swan Song do not move with Max damage (13 of 15 at ×1, ×4 and ×16); the hardest normal stop goes from 2 to 3.

**Built, timed, not shipped** (local branch `strike-x4`): today's search and one four times as long on every normal stop, the better
kept. Generate on the owner's 10-07 account, median, laptop on battery (all times about double those above): 1.0 → 1.4 s, one core
3.5 to 5.1 (two runs) → 7.5 s, a quarter of a core 24 to 26 → 34.5 s. A third more waiting or worse, for +0.35 % damage on our armies. It
also needs one test loosened: on T9 Mercenaries the burn saver, raised by Tight, already hits harder than the sweet spot.

## Max damage one step further (experiment 403)

A second search of today's size, the harder march kept (`tools/theorycraft/out/403-max-damage-further.md`, 36 armies,
four marches). Starting from the march already found beats starting over from the stop: +0.22 % damage on average (26
armies harder, at most +2.6 %) against +0.10 % (17 harder). It buys that damage with +1.9 % mercs lost and +1.7 % gold.
A third and fourth step reach +0.29 and +0.33 %. Accounts ahead of Swan Song stay at 13 of 15. A step is 1.1 s of one
thread, the same as today's Max damage.

## Max damage after the march (shipped 2026-12-30)

Generate no longer waits for it, and the menu's Show | Hide is gone. Once the march is drawn, the stop's place is
already there, greyed and pulsing faintly: a dashed dot at the end of the bar and a last row in the trade, both with a
tooltip. The row says "computing", with a Cancel that ends the workers; then it fills in. It says "under 1 % more" or,
cancelled, "not computed" with a Compute. The stop on screen does not move.

- It starts from the bar's hardest stop as re-arranged, which is as good as starting from the plan's (11.38 against
  11.39 % over the hardest stop, experiment 405).
- A first version put it behind a button with a figure from a short search (experiment 405); replaced the same day.
- Against All in, on the 14 armies that have one: experiment 404.

## Fewer stacks than Swan Song on every account (not reached)

Capped at one stack under theirs: 6 of 15 won, the others −0.06 … −0.40 %.

## Not covered

Deep search (not on the benchmark), citadels, and Swan Song's campaigns against the app's plan with the last strike in
it (0027 §10 compared them before).
