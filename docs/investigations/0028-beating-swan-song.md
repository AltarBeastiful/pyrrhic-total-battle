# 0028 — Beating Swan Song on TotalStack's benchmark (2026-12-29)

Follows 0027. The owner's goal: armies better than Swan Song in every category of https://totalstack.ca/benchmark.
The page has four: rating (damage ÷ a fixed ceiling, so it follows damage), damage, time and stacks, on 15 accounts.

## Where it stands (measured)

| category | state |
|---|---|
| damage (and so rating) | **beaten on 15 of 15**, +0.13 … +1.37 % in their arithmetic |
| stacks | equal or fewer on 15 of 15; fewer on 4 |
| time | **not met**: at their time, one run wins 8–10 of 15 (all 15 take many 60 s runs) |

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

## Fewer stacks than Swan Song on every account (not reached)

Capped at one stack under theirs: 6 of 15 won, the others −0.06 … −0.40 %.

## Not covered

Deep search (not on the benchmark), the four-march plan (0027 §10), citadels, and any change to `src/`.
