---
type: reference
title: "Search speed: what was tried, and what AssemblyScript, SIMD, Rust or C could still give (2026-12-29)"
created: 2026-12-29
tags: [research, performance, wasm, swan-song]
related: ['[[0028-beating-swan-song]]', '[[0027-swan-song]]', '[[progression-advisor]]']
---

# Search speed options for beating Swan Song

**Later the same day** the Swan kernel was profiled, and C and SIMD were measured: see 0028, "Profile, language and two
gains". Those results replace the rows marked open below.

Nothing was run or benchmarked for this note. Figures are quoted from the repo. **Measured** means someone ran it here;
**asserted** means it was argued only; **assessment** is this note's own reading.

## Short answer

| option | tried here? | status |
|---|---|---|
| AssemblyScript, main engine | yes | measured, large gain |
| AssemblyScript, Swan search | yes | measured in races; no TS-vs-AS rate recorded |
| Profiling, main engine | yes, many times | measured |
| Profiling, Swan search kernel | **no record found** | open |
| Threads, Swan search | yes (16 Node workers) | measured |
| SIMD | **no** | open |
| Rust or C | **no** | argued only |

**Speed alone is not shown to reach the goal.** At Swan Song's time one run wins 8–10 of 15; with 8 s, 10; with 30 s,
12, one run each (`docs/investigations/0028-beating-swan-song.md:53,60-61`). So even a search some 15–20× faster
would be expected to still lose about 3 accounts (assessment from those single runs; seed noise is large).

## A. What this repo has already tried

### AssemblyScript, main engine (measured)

- Step 1, battle and bill: ×24.9 and ×21.4 against `marchResult`, bit-identical (commit `67bf03c`).
- Whole plan, 18 armies: ×2.2 (`45b328d`), ×4.7 (`d83fa63`), ×7.1 (`fe672b5`), ×8.2 (`91b4077`; browser scenario 18,
  2.0 s TS → 0.43 s). The remainder was "diffuse JS churn/GC" (`docs/plans/refactor-speed.md:40-43`).
- The TS engine path was then retired (`c2224cb`). Build: `-O3`, `noAssert`, `stub` runtime, no SIMD
  (`kernel/asconfig.json`).

### AssemblyScript, Swan search (measured)

- `kernel/swan/lastStrike.ts`, commits `4da25d3`, `8b8e4c2`; built `-O3 --noAssert --runtime stub`, **without**
  `--enable simd` (`0028:66`).
- 16 threads, one independent seed each, about 10 million armies scored per account in 1.3–2.1 s on a Ryzen 7 6850U
  (8 cores, 16 threads) (`0028:49-51`). Derived: roughly 0.3–0.5 million armies a second a thread.
- The TS version on one core won 0 of 15 at 1.3 s (`0028:36-45`). The AS + 16 thread version wins 8–10. The two
  changes are mixed, so **the gain from AS alone was not measured** (no record found).
- The AS fight also does less work: only dying rounds are played (`0028:51`).

### Profiling

- Tools used on the **main engine**: Perfetto traces of "Profile everything" (`tools/perf-trace/`,
  `docs/plans/profile-drilldown.md`), Node `--cpu-prof` and the inspector profiler (experiments 196, 197;
  `profile-drilldown.md:280`), a named kernel build (`pnpm dev:profile`, `f8802e3`), call censuses (`6924eb0`).
- Findings: Tight raise and planner dominate (`docs/plans/next-speed.md:15-30`); JS↔wasm crossings are not the cost
  (`docs/plans/scorer-in-the-kernel.md`, §0.2: glue ≤ 2.6 % / ≤ 7.9 %).
- **Swan search kernel: never profiled, as far as records show.** 0028, the handoff and the 39x experiments mention no
  profile; a grep of the repo and this project's session transcripts for `--cpu-prof` or `perf record` on it found
  nothing. Its hot spots are unknown.

### Another language (asserted only)

`docs/plans/progression-advisor.md:17-30`, section 0, is the only argument found:

> **No Rust rewrite and no wasm threads.** … AssemblyScript `-O3` and Rust release produce similar wasm for these
> loops: the port alone gains ~0–20 %. Wasm threads need `SharedArrayBuffer`, which needs COOP/COEP headers. GitHub
> Pages cannot send headers […] What remains on a plan is diffuse JS […] plus GC (~14 %)

- The "0–20 %" has **no measurement behind it** in the repo. No Rust, C, Zig or Emscripten code or experiment exists.
- It was written about the **main planner**. Its third reason (diffuse JS and GC) does not apply to the Swan search,
  which is one self-contained wasm loop. So it does not settle the question for this search (assessment).

### Threads

- App: a pool of independent module workers, no shared memory. 19 armies ×2.03 and one army planned 24 times ×3.93 at
  6 workers (measured, `tools/theorycraft/out/190-the-pool.md`).
- Swan search: 16 Node `worker_threads`, compiled module sent to each (`tools/theorycraft/393-swan-run.mjs`). Exchanging
  best armies midway and mixing temperatures gave nothing beyond seed noise (`0028:54-57`). Wasm shared-memory threads:
  not tried.
- The app does not use this search at all yet (`0028`, "Not covered").

### SIMD

No `v128` in `kernel/` and no `--enable simd` in any build. Listed as an untried idea in the handoff
(`/tmp/handoff-swan-song-optimizer-2026-12-29.md`, "Untried ideas").

## B. What primary sources say

### AssemblyScript and SIMD

- `asc --enable simd` ("SIMD types and operations") and `--enable relaxed-simd`; both are off unless enabled
  ([compiler docs](https://www.assemblyscript.org/compiler.html); same text in the local `asc --help`, 0.28.20).
- The `v128` and relaxed builtins exist in the installed standard library
  (`node_modules/assemblyscript/std/assembly/builtins.ts:1238-1600`).
- `asc` optimises through Binaryen. The local `wasm-opt --help` (version 131) lists no vectorisation pass, and the
  [Binaryen README](https://github.com/WebAssembly/binaryen#readme) mentions none. So AS code is, as far as this shows,
  **not auto-vectorised**: SIMD must be written by hand. (Inference; no AS document says so in these words.)

### Rust and C

- LLVM's loop and SLP vectorisers are on by default ([LLVM](https://llvm.org/docs/Vectorizers.html)). Loops with
  complicated control flow cannot be vectorised.
- For wasm they need SIMD switched on: `-msimd128` (Emscripten) or `-C target-feature=+simd128` (Rust)
  ([V8](https://v8.dev/features/simd), [`core::arch::wasm32`](https://doc.rust-lang.org/core/arch/wasm32/index.html)).
- The Rust wasm book says Binaryen's `wasm-opt` can still improve LLVM's output
  ([code size](https://rustwasm.github.io/docs/book/reference/code-size.html)).
- **No primary source found that compares AssemblyScript with Rust or C speed.** Any figure for it is unverified.
- Native against wasm: SPEC CPU ran on average about 45 % slower in Firefox and 55 % in Chrome, peaks 2.08× and 2.5×
  ([Jangda et al., USENIX ATC 2019](https://arxiv.org/abs/1901.09056)). That is 2019 engines, C compiled through
  Emscripten; it bounds nothing about this search. A native binary is also not an option for a browser app.

### Browser support

From the data behind [webassembly.org/features](https://webassembly.org/features/)
([features.json](https://github.com/WebAssembly/website/blob/main/features.json)):

| feature | Chrome | Firefox | Safari |
|---|---|---|---|
| SIMD | 91 | 89 | 16.4 |
| relaxed SIMD | 114 | 145 | 27.3 |
| threads | 74 | 79 | 14.1 |

Relaxed SIMD may give implementation-defined results in edge cases
([Rust docs](https://doc.rust-lang.org/core/arch/wasm32/index.html)), which works against "same input, same answer".

### Workers without SharedArrayBuffer

- A compiled `WebAssembly.Module` can be `postMessage`d to workers and instantiated in each
  ([MDN](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Module)).
- COOP/COEP (cross-origin isolation) is required for **shared memory**
  ([MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer)). N
  independent workers share none, so no headers are needed (inference from those two pages; the app's pool already
  works this way).
- GitHub Pages cannot set these headers: a GitHub staff reply of July 2023 says there is no ETA
  ([discussion 13309](https://github.com/orgs/community/discussions/13309)). The official limits page says nothing
  about headers.

### Search methods

| method | source | what might transfer (assessment, none measured) |
|---|---|---|
| Ruin and recreate | [Schrimpf et al., J. Comput. Phys. 159, 2000](https://doi.org/10.1006/jcph.1999.6413) (abstract read only via aggregators: unverified) | remove several stacks, rebuild greedily: a large move across death orders |
| SISR | [Christiaens & Vanden Berghe, Transp. Sci. 54, 2020](https://doi.org/10.1287/trsc.2019.0914) (abstract not read in full: unverified) | remove a **contiguous run** of the death order, reinsert greedily, sometimes skipping positions |
| Parallel tempering | [Earl & Deem 2005](https://arxiv.org/abs/physics/0508111) | threads at fixed temperatures that swap states by the acceptance rule; without shared memory, swap between short epochs. Temperature mixes without that rule gave nothing here |
| Late acceptance hill climbing | [Burke & Bykov, EJOR 258, 2017](https://econpapers.repec.org/RePEc:eee:ejores:v:258:y:2017:i:1:p:70-78) | one parameter instead of a temperature schedule; cheap to try in place of `anneal` |

## What to do next (assessment)

1. **Profile `lastStrike` first.** `--cpu-prof` on one thread with a fixed seed, built with names and source map.
   Heavy inlining may hide `fight` against `build` and `mutate`, so time them separately too. Record armies per second:
   it is the baseline every later step needs, and none exists.
2. **Then speed up the loop in AS.** Candidates from reading the code, unmeasured: incremental update after a move
   instead of two insertion sorts plus a full replay. SIMD fits poorly: `fight` is mostly sorting and data-dependent
   loops, with at most 64 units; only its first per-unit loop and parts of `build` are plain lanes.
3. **Do not port to Rust or C on the present evidence.** If the question must be closed, port only `fight` + `build` to
   Rust and race the two at a fixed candidate count, with identical results checked. That is a small experiment and
   replaces the unmeasured "0–20 %".
4. **Put most effort into which orders are found** (0028: at the orders it picks, the search is within 0.05 points of
   the best). The moves above are the candidates. Judge over several seeds on an idle machine.
