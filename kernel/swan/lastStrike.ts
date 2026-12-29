// The search of tools/theorycraft/lastStrike.ts in AssemblyScript (experiment 393): one account, one seed, a time budget.
// At most 64 unit types (a u64 mask over strike ranks).

@external("env", "now")
declare function now(): f64;

const MAX: i32 = 64;
export const unitHp = new StaticArray<f64>(MAX);
export const unitKey = new StaticArray<f64>(MAX);
export const unitHit = new StaticArray<f64>(MAX);
export const unitCost = new StaticArray<f64>(MAX);
export const unitCap = new StaticArray<f64>(MAX);
export const unitPool = new StaticArray<i32>(MAX);
export const budget = new StaticArray<f64>(3);
export const answer = new StaticArray<f64>(MAX);
export function hpPtr(): usize { return changetype<usize>(unitHp); }
export function keyPtr(): usize { return changetype<usize>(unitKey); }
export function hitPtr(): usize { return changetype<usize>(unitHit); }
export function costPtr(): usize { return changetype<usize>(unitCost); }
export function capPtr(): usize { return changetype<usize>(unitCap); }
export function poolPtr(): usize { return changetype<usize>(unitPool); }
export function budgetPtr(): usize { return changetype<usize>(budget); }
export function answerPtr(): usize { return changetype<usize>(answer); }

const perHp = new StaticArray<f64>(MAX); // 1 / hp
const costPerHp = new StaticArray<f64>(MAX);
let n: i32 = 0;
let squads: i32 = 4;

// ---- the fight ------------------------------------------------------------------------------------------------
const liveHp = new StaticArray<f64>(MAX);
const liveKey = new StaticArray<f64>(MAX);
const hpOrder = new StaticArray<i32>(MAX); // all units, kept sorted between calls: nearly sorted already
const keyOrder = new StaticArray<i32>(MAX);
const posOf = new StaticArray<i32>(MAX);
const rankOfPos = new StaticArray<i32>(MAX);
const posOfRank = new StaticArray<i32>(MAX);
const posHit = new StaticArray<f64>(MAX);

// The orders of the army last kept: a try that is dropped leaves no trace, so the next sort starts nearly sorted.
const hpKept = new StaticArray<i32>(MAX);
const keyKept = new StaticArray<i32>(MAX);
function keepOrders(): void {
  memory.copy(changetype<usize>(hpKept), changetype<usize>(hpOrder), MAX << 2);
  memory.copy(changetype<usize>(keyKept), changetype<usize>(keyOrder), MAX << 2);
}
function fight(c: StaticArray<f64>): f64 {
  const v = fightAt(c, -1);
  keepOrders();
  return v;
}

/**
 * The army's damage, or 0 as soon as it cannot exceed `atLeast`. The first stack killed in a round never strikes in it
 * (only the army-first opening lets the very first one), so the death order alone bounds the damage: most losing tries
 * stop there, before the strike order is sorted and the dying rounds are played.
 */
function fightAt(c: StaticArray<f64>, atLeast: f64): f64 {
  memory.copy(changetype<usize>(hpOrder), changetype<usize>(hpKept), MAX << 2);
  let m: i32 = 0;
  for (let i = 0; i < n; i++) {
    const k = unchecked(c[i]);
    unchecked(liveHp[i] = k * unitHp[i]);
    m += i32(k > 0);
  }
  for (let a = 1; a < n; a++) {
    const i = unchecked(hpOrder[a]);
    const v = unchecked(liveHp[i]);
    let at = a - 1;
    while (at >= 0) {
      const j = unchecked(hpOrder[at]);
      const u = unchecked(liveHp[j]);
      if (!(u < v || (u == v && j > i))) break;
      unchecked(hpOrder[at + 1] = j);
      at--;
    }
    unchecked(hpOrder[at + 1] = i);
  }
  for (let p = 0; p < m; p++) {
    const i = unchecked(hpOrder[p]);
    unchecked(posOf[i] = p);
    unchecked(posHit[p] = c[i] * unitHit[i]);
  }
  // Every round a stack survives it strikes; only the round it dies in has to be played.
  let survived: f64 = 0;
  let bound: f64 = 0.5 * unchecked(posHit[0]);
  for (let p = 0, r = 0; p < m; p += squads, r++) {
    let rest: f64 = 0;
    const e = min(p + squads, m);
    for (let q = p + 1; q < e; q++) rest += unchecked(posHit[q]);
    survived += (rest + unchecked(posHit[p])) * <f64>r;
    bound += rest;
  }
  if (survived + bound < atLeast) return 0;
  memory.copy(changetype<usize>(keyOrder), changetype<usize>(keyKept), MAX << 2);
  for (let i = 0; i < n; i++) unchecked(liveKey[i] = c[i] * unitKey[i]);
  for (let a = 1; a < n; a++) {
    const i = unchecked(keyOrder[a]);
    const v = unchecked(liveKey[i]);
    let at = a - 1;
    while (at >= 0) {
      const j = unchecked(keyOrder[at]);
      const u = unchecked(liveKey[j]);
      if (!(u < v || (u == v && unchecked(posOf[j]) > unchecked(posOf[i])))) break;
      unchecked(keyOrder[at + 1] = j);
      at--;
    }
    unchecked(keyOrder[at + 1] = i);
  }
  let alive: u64 = 0;
  for (let r = 0; r < m; r++) {
    const p = unchecked(posOf[keyOrder[r]]);
    unchecked(posOfRank[r] = p);
    unchecked(rankOfPos[p] = r);
    alive |= (<u64>1) << r;
  }
  let dying: f64 = 0;
  let killed = 0;
  let first = true;
  while (killed < m) {
    const end = min(killed + squads, m);
    if (first) {
      // Enemy first.
      let a = alive;
      let struck: u64 = 0;
      for (let k = 0; k < squads && killed + k < m; k++) {
        a &= ~((<u64>1) << unchecked(rankOfPos[killed + k]));
        if (k < squads - 1 && killed + k + 1 < m) {
          const open = a & ~struck;
          if (open) {
            const r = <i32>ctz(open);
            struck |= (<u64>1) << r;
            const p = unchecked(posOfRank[r]);
            if (p < end) dying += unchecked(posHit[p]);
          }
        }
      }
      // Army first: one strike before the first kill.
      a = alive;
      struck = 1;
      if (unchecked(posOfRank[0]) < end) dying += unchecked(posHit[posOfRank[0]]);
      for (let k = 0; k < squads && killed + k < m; k++) {
        a &= ~((<u64>1) << unchecked(rankOfPos[killed + k]));
        if (k < squads - 1 && killed + k + 1 < m) {
          const open = a & ~struck;
          if (open) {
            const r = <i32>ctz(open);
            struck |= (<u64>1) << r;
            const p = unchecked(posOfRank[r]);
            if (p < end) dying += unchecked(posHit[p]);
          }
        }
      }
      for (let k = killed; k < end; k++) alive &= ~((<u64>1) << unchecked(rankOfPos[k]));
      first = false;
    } else {
      let struck: u64 = 0;
      for (let k = 0; k < squads && killed + k < m; k++) {
        alive &= ~((<u64>1) << unchecked(rankOfPos[killed + k]));
        if (k < squads - 1 && killed + k + 1 < m) {
          const open = alive & ~struck;
          if (open) {
            const r = <i32>ctz(open);
            struck |= (<u64>1) << r;
            const p = unchecked(posOfRank[r]);
            if (p < end) dying += 2.0 * unchecked(posHit[p]);
          }
        }
      }
    }
    killed = end;
  }
  return survived + dying * 0.5;
}

// ---- weights to counts ----------------------------------------------------------------------------------------
const c = new StaticArray<f64>(MAX);
const capped = new StaticArray<i32>(MAX);
const need = new StaticArray<f64>(3);
const left = new StaticArray<f64>(3);
const scale = new StaticArray<f64>(3);
const factor = new StaticArray<f64>(3);

let anyCap = false; // a leadership or dominance type with a cap
function build(w: StaticArray<f64>): void {
  for (let p = 0; p < 3; p++) { unchecked(need[p] = 0); unchecked(left[p] = budget[p]); }
  for (let i = 0; i < n; i++) unchecked(need[unitPool[i]] += w[i] * costPerHp[i]);
  const mercs = unchecked(need[2]) > 0;
  if (anyCap) {
    for (let i = 0; i < n; i++) unchecked(capped[i] = 0);
    let again = true;
    while (again) {
      again = false;
      for (let i = 0; i < n; i++) {
        const p = unchecked(unitPool[i]);
        if (p == 2 || unchecked(w[i]) <= 0 || unchecked(capped[i]) || unchecked(unitCap[i]) >= 1e17) continue;
        const want = ((unchecked(w[i]) * unchecked(perHp[i])) * unchecked(left[p])) / unchecked(need[p]);
        if (want > unchecked(unitCap[i])) {
          unchecked(capped[i] = 1);
          unchecked(left[p] -= unitCap[i] * unitCost[i]);
          unchecked(need[p] -= w[i] * costPerHp[i]);
          again = true;
        }
      }
    }
  }
  for (let p = 0; p < 2; p++) unchecked(factor[p] = need[p] > 0 ? left[p] / need[p] : 0);
  unchecked(factor[2] = need[0] > 0 ? factor[0] : 1.0);
  for (let i = 0; i < n; i++) unchecked(c[i] = floor(w[i] * perHp[i] * factor[unitPool[i]]));
  if (anyCap)
    for (let i = 0; i < n; i++)
      if (unchecked(w[i]) > 0 && (unchecked(capped[i]) || unchecked(c[i] > unitCap[i]))) unchecked(c[i] = unitCap[i]);
  if (!mercs) return;
  let spent: f64 = 0;
  for (let i = 0; i < n; i++) {
    if (unchecked(unitPool[i]) != 2) continue;
    unchecked(c[i] = min(unitCap[i], c[i]));
    spent += unchecked(c[i] * unitCost[i]);
  }
  if (spent > unchecked(budget[2]))
    for (let i = 0; i < n; i++)
      if (unchecked(unitPool[i]) == 2 && unchecked(w[i]) > 0) unchecked(c[i] = floor((c[i] * budget[2]) / spent));
}

function rescale(w: StaticArray<f64>): void {
  build(w);
  settle(w);
}
/** After build(w): put the weights in HP units. */
function settle(w: StaticArray<f64>): void {
  for (let p = 0; p < 2; p++)
    unchecked(scale[p] = need[p] > 0 && left[p] > 0 ? left[p] / need[p] : 1.0);
  unchecked(scale[2] = need[0] > 0 ? scale[0] : 1.0);
  for (let i = 0; i < n; i++) unchecked(w[i] *= scale[unitPool[i]]);
}

// ---- the search -----------------------------------------------------------------------------------------------
let state: u32 = 0;
function rand(): f64 {
  state += 0x6d2b79f5;
  let t = state;
  t = (t ^ (t >>> 15)) * (t | 1);
  t ^= t + (t ^ (t >>> 7)) * (t | 61);
  return <f64>(t ^ (t >>> 14)) / 4294967296.0;
}

const usable = new StaticArray<i32>(MAX);
let usableCount = 0;
const w = new StaticArray<f64>(MAX);
const next = new StaticArray<f64>(MAX);
const bestW = new StaticArray<f64>(MAX);
const ratio = new StaticArray<f64>(MAX);
const levels = new StaticArray<f64>(MAX);
const scratch = new StaticArray<i32>(MAX);
let best: f64 = 0;
let maxStacks = 0;
export let tries: f64 = 0;
export let restarts: i32 = 3;
export let probeShare: f64 = 0.3;
export let hot: f64 = 0.012;
export let warm: f64 = 0.003;
export let cool: f64 = 0.0005;
export let roundMs: f64 = 400;
export let balanceShare: f64 = 0.8;
export let balanceTop: f64 = 0.1; // of those, how often the biggest stack takes the difference
export let annealShare: f64 = 0.75;
/** 0: anneal stack weights; 1: anneal the death order itself. */
export let mode: i32 = 0;
export let seqShare: f64 = 0.5; // mode 2: this much of the anneal on the order, then on the weights
export let seqHot: f64 = 0.012;
export let seqCold: f64 = 0.0002;
export let polishHot: f64 = 0.00003;
const kept = new StaticArray<f64>(MAX);

function pick(): i32 { return unchecked(usable[<i32>(rand() * <f64>usableCount)]); }
function pickOn(v: StaticArray<f64>): i32 {
  for (;;) { const i = pick(); if (unchecked(v[i]) > 0) return i; }
  return 0;
}
function copy(from: StaticArray<f64>, to: StaticArray<f64>): void {
  memory.copy(changetype<usize>(to), changetype<usize>(from), MAX << 3);
}
/** next is in HP units after rescale, so a weight is compared across pools directly. */
function mutate(): void {
  const i = pickOn(next);
  const j = pickOn(next);
  const r = rand();
  const up = rand() < 0.5 ? 1.0 : -1.0;
  const a = rand();
  const b = rand();
  const eps = 1.0 + up * (0.0005 + a * b * 0.05);
  const hpj = unchecked(next[j]);
  if (r < 0.2) unchecked(next[i] = hpj * eps);
  else if (r < 0.34) unchecked(next[i] = hpj * (ratio[j] / ratio[i]) * eps);
  else if (r < 0.38) {
    const share = rand() < 0.5 ? 1.0 : rand();
    let k = 0;
    for (let u = 0; u < n; u++)
      if (unchecked(next[u]) > 0 && rand() < share) { unchecked(scratch[k] = u); unchecked(levels[k] = next[u]); k++; }
    for (let x = 1; x < k; x++) {
      const v = unchecked(levels[x]);
      let at = x - 1;
      while (at >= 0 && unchecked(levels[at]) < v) { unchecked(levels[at + 1] = levels[at]); at--; }
      unchecked(levels[at + 1] = v);
      const s = unchecked(scratch[x]);
      at = x - 1;
      while (at >= 0 && unchecked(ratio[scratch[at]]) < unchecked(ratio[s])) { unchecked(scratch[at + 1] = scratch[at]); at--; }
      unchecked(scratch[at + 1] = s);
    }
    for (let x = 0; x < k; x++) unchecked(next[scratch[x]] = levels[x] * (1.0 - <f64>x * 1e-4));
  } else if (r < 0.56) {
    const spread = rand() < 0.5 ? 0.06 : 0.8;
    unchecked(next[i] *= Math.exp((rand() - 0.5) * spread));
  } else if (r < 0.66) {
    const t = unchecked(next[i]);
    unchecked(next[i] = next[j]);
    unchecked(next[j] = t);
  } else if (r < 0.8) {
    const k = pick();
    if (unchecked(next[k]) <= 0) {
      unchecked(next[k] = next[i] * (rand() < 0.5 ? 1.0 : eps));
      unchecked(next[i] = 0);
    }
  } else if (r < 0.86) {
    const k = pick();
    if (unchecked(next[k]) <= 0) unchecked(next[k] = hpj * eps);
  } else if (r < 0.88) unchecked(next[i] = 0);
  else if (r < 0.92) {
    let low: f64 = Infinity;
    for (let k = 0; k < n; k++) if (unchecked(next[k]) > 0) low = min(low, unchecked(next[k]));
    const size = low * (rand() < 0.3 ? 0.9 + rand() * 0.099 : 0.02 + rand() * 0.5);
    for (let more = rand() < 0.5 ? 2 : 1; more > 0; more--) {
      const k = pick();
      if (unchecked(next[k]) <= 0) unchecked(next[k] = size * (1.0 - <f64>more * 0.01));
    }
  } else {
    const at = unchecked(next[i]);
    const f = Math.exp((rand() - 0.5) * 0.2);
    const above = rand() < 0.5;
    for (let k = 0; k < n; k++)
      if (unchecked(next[k]) > 0 && (unchecked(next[k]) >= at) == above) unchecked(next[k] *= f);
  }
}

/**
 * Give or take what a move changed from one other stack of the pool, so that every other stack keeps its place in both
 * orders. Without it the whole pool is rescaled and its orders against the other pools shift at every try.
 */
function balance(): void {
  for (let p = 0; p < 2; p++) {
    let sum: f64 = 0;
    let k = 0;
    let top = -1;
    for (let i = 0; i < n; i++) {
      if (unchecked(unitPool[i]) != p || unchecked(next[i]) <= 0) continue;
      sum += unchecked(next[i] * costPerHp[i]);
      if (unchecked(next[i] == w[i])) unchecked(scratch[k++] = i);
      if (top < 0 || unchecked(next[i] > next[top])) top = i;
    }
    const extra = sum - unchecked(budget[p]);
    if (k == 0 || Math.abs(extra) < unchecked(budget[p]) * 1e-9) continue;
    const i = rand() < balanceTop && unchecked(next[top] == w[top]) ? top : unchecked(scratch[<i32>(rand() * <f64>k)]);
    const v = unchecked(next[i]) - extra / unchecked(costPerHp[i]);
    if (v > 0) unchecked(next[i] = v);
  }
}

function anneal(from: f64, until: f64, hot: f64): void {
  rescale(w);
  let current = fight(c);
  const span = until - from;
  let temp = hot;
  let step = 0;
  for (;;) {
    if ((step & 255) == 0) {
      const t = now();
      if (t >= until) break;
      temp = hot * Math.pow(0.0001 / hot, (t - from) / span);
    }
    step++;
    copy(w, next);
    mutate();
    if (rand() < 0.35) mutate();
    if (rand() < balanceShare) balance();
    let k = 0;
    let same = true;
    for (let i = 0; i < n; i++) {
      if (unchecked(next[i]) > 0) k++;
      if (unchecked(next[i] != w[i])) same = false;
    }
    if (same) continue;
    if (k > maxStacks || k < 2) continue;
    build(next);
    const bar = current * (1.0 + temp * Math.log(rand() + 1e-12));
    const v = fightAt(c, bar);
    if (v > bar) {
      keepOrders();
      current = v;
      copy(next, w);
      settle(w);
      if (v > best) { best = v; copy(w, bestW); }
    }
  }
  tries += <f64>step;
}


// ---- the other search: the death order is the state ------------------------------------------------------------
// seq[p] is the type dying p-th, drop[p] its HP relative to the stack before (1 = tied). HP follows from the order:
// equal levels, raised ahead of the first stack of whichever pool fills first.
const seq = new StaticArray<i32>(MAX);
const drop = new StaticArray<f64>(MAX);
const seq2 = new StaticArray<i32>(MAX);
const drop2 = new StaticArray<f64>(MAX);
const bestSeq = new StaticArray<i32>(MAX);
const bestDrop = new StaticArray<f64>(MAX);
let len = 0;
let len2 = 0;
let bestLen = 0;
const shape = new StaticArray<f64>(MAX);
const level = new StaticArray<f64>(MAX);
const at = new StaticArray<i32>(MAX); // position of each type in seq2, or -1
const tail = new StaticArray<f64>(3);
const sum = new StaticArray<f64>(3);

function decode(q: StaticArray<i32>, d: StaticArray<f64>, m: i32): void {
  let h: f64 = 1;
  for (let p = 0; p < m; p++) { h *= unchecked(d[p]); unchecked(shape[p] = h); }
  unchecked(tail[0] = 0); unchecked(tail[1] = 0); unchecked(tail[2] = 0);
  let end = m;
  let floorLevel: f64 = 0;
  while (end > 0) {
    unchecked(sum[0] = 0); unchecked(sum[1] = 0); unchecked(sum[2] = 0);
    for (let p = 0; p < end; p++) {
      const i = unchecked(q[p]);
      unchecked(sum[unitPool[i]] += shape[p] * costPerHp[i]);
    }
    let t: f64 = Infinity;
    let full = -1;
    for (let k = 0; k < 3; k++) {
      if (unchecked(sum[k]) <= 0) continue;
      const v = unchecked((budget[k] - tail[k]) / sum[k]);
      if (v < t) { t = v; full = k; }
    }
    t = max(t, floorLevel);
    let first = 0;
    while (first < end && unchecked(unitPool[q[first]]) != full) first++;
    for (let p = first; p < end; p++) {
      const i = unchecked(q[p]);
      unchecked(level[p] = t * shape[p]);
      unchecked(tail[unitPool[i]] += t * shape[p] * costPerHp[i]);
    }
    end = first;
    floorLevel = t;
  }
  memory.fill(changetype<usize>(c), 0, MAX << 3);
  for (let p = 0; p < m; p++) {
    const i = unchecked(q[p]);
    unchecked(c[i] = max(1.0, min(unitCap[i], floor(level[p] * perHp[i]))));
  }
}

function seqValue(q: StaticArray<i32>, d: StaticArray<f64>, m: i32): f64 {
  decode(q, d, m);
  // A minimum of one unit may overshoot a pool: such an order is not legal.
  unchecked(sum[0] = 0); unchecked(sum[1] = 0); unchecked(sum[2] = 0);
  for (let p = 0; p < m; p++) { const i = unchecked(q[p]); unchecked(sum[unitPool[i]] += c[i] * unitCost[i]); }
  for (let k = 0; k < 3; k++) if (unchecked(sum[k] > budget[k])) return 0;
  return fight(c);
}

function insert(p: i32, i: i32, d: f64): void {
  for (let k = len2; k > p; k--) { unchecked(seq2[k] = seq2[k - 1]); unchecked(drop2[k] = drop2[k - 1]); }
  unchecked(seq2[p] = i);
  unchecked(drop2[p] = d);
  len2++;
}
function cut(p: i32): void {
  for (let k = p; k < len2 - 1; k++) { unchecked(seq2[k] = seq2[k + 1]); unchecked(drop2[k] = drop2[k + 1]); }
  len2--;
}
function below(n_: i32): i32 { return <i32>(rand() * <f64>n_); }
function someDrop(): f64 {
  const r = rand();
  if (r < 0.45) return 1.0 - 1e-6;
  if (r < 0.75) return 1.0 - rand() * 0.02;
  if (r < 0.93) return 1.0 - rand() * 0.25;
  return 0.02 + rand() * 0.7;
}
function absent(): i32 {
  for (let t = 0; t < 8; t++) {
    const i = pick();
    let found = false;
    for (let p = 0; p < len2; p++) if (unchecked(seq2[p]) == i) { found = true; break; }
    if (!found) return i;
  }
  return -1;
}
function mutateSeq(): void {
  const r = rand();
  const a = below(len2);
  if (r < 0.2) {
    const b = rand() < 0.6 ? min(len2 - 1, a + 1 + below(3)) : below(len2);
    const t = unchecked(seq2[a]);
    unchecked(seq2[a] = seq2[b]);
    unchecked(seq2[b] = t);
  } else if (r < 0.38) {
    const i = unchecked(seq2[a]);
    const d = unchecked(drop2[a]);
    cut(a);
    insert(below(len2 + 1), i, d);
  } else if (r < 0.55) {
    const i = absent();
    if (i >= 0) unchecked(seq2[a] = i);
  } else if (r < 0.66) {
    const i = absent();
    if (i >= 0 && len2 < maxStacks) insert(rand() < 0.3 ? len2 : below(len2 + 1), i, someDrop());
  } else if (r < 0.72) {
    if (len2 > 2) cut(a);
  } else if (r < 0.95) {
    unchecked(drop2[a] = a == 0 ? 1.0 : someDrop());
  } else {
    // A stretch in attack-per-HP order.
    const b = min(len2, a + 2 + below(8));
    for (let x = a + 1; x < b; x++) {
      const v = unchecked(seq2[x]);
      let k = x - 1;
      while (k >= a && unchecked(ratio[seq2[k]] < ratio[v])) { unchecked(seq2[k + 1] = seq2[k]); k--; }
      unchecked(seq2[k + 1] = v);
    }
  }
}

function annealSeq(from: f64, until: f64, hot_: f64): void {
  memory.copy(changetype<usize>(seq2), changetype<usize>(seq), MAX << 2);
  copy(drop, drop2);
  let current = seqValue(seq, drop, len);
  const span = until - from;
  let temp = hot_;
  let step = 0;
  for (;;) {
    if ((step & 255) == 0) {
      const t = now();
      if (t >= until) break;
      temp = hot_ * Math.pow(seqCold / hot_, (t - from) / span);
    }
    step++;
    memory.copy(changetype<usize>(seq2), changetype<usize>(seq), MAX << 2);
    copy(drop, drop2);
    len2 = len;
    mutateSeq();
    if (rand() < 0.35) mutateSeq();
    const v = seqValue(seq2, drop2, len2);
    if (v > current || (v > current * (1.0 - 8.0 * temp) && rand() < Math.exp((v - current) / (current * temp)))) {
      current = v;
      memory.copy(changetype<usize>(seq), changetype<usize>(seq2), MAX << 2);
      copy(drop2, drop);
      len = len2;
      if (v > best) {
        best = v;
        bestLen = len;
        memory.copy(changetype<usize>(bestSeq), changetype<usize>(seq), MAX << 2);
        copy(drop, bestDrop);
      }
    }
  }
  tries += <f64>step;
}

function searchSeq(t0: f64, end: f64): void {
  const runs = 3;
  const probe = (end - t0) * probeShare;
  for (let r = 0; r <= runs; r++) {
    if (r < runs) {
      // A random roster, most attack per HP dying first.
      len2 = 0;
      const size = max(2, min(maxStacks, usableCount) - below(4));
      while (len2 < size) {
        const i = absent();
        if (i < 0) break;
        let p = 0;
        while (p < len2 && unchecked(ratio[seq2[p]] >= ratio[i])) p++;
        insert(p, i, 1.0 - 1e-6);
      }
      unchecked(drop2[0] = 1.0);
      memory.copy(changetype<usize>(seq), changetype<usize>(seq2), MAX << 2);
      copy(drop2, drop);
      len = len2;
      const from = now();
      annealSeq(from, from + probe / <f64>runs, seqHot);
    } else {
      memory.copy(changetype<usize>(seq), changetype<usize>(bestSeq), MAX << 2);
      copy(bestDrop, drop);
      len = bestLen;
      const from = now();
      annealSeq(from, end, seqHot * 0.5);
    }
  }
  decode(bestSeq, bestDrop, bestLen);
}

/** `resume`: carry on from the counts left in `answer`. */
export function run(units: i32, enemySquads: i32, limit: i32, seed: u32, ms: f64, resume: bool): f64 {
  n = units;
  squads = enemySquads;
  maxStacks = limit;
  state = seed;
  best = 0;
  tries = 0;
  usableCount = 0;
  anyCap = false;
  memory.fill(changetype<usize>(c), 0, MAX << 3);
  memory.fill(changetype<usize>(bestW), 0, MAX << 3);
  for (let i = 0; i < n; i++) {
    unchecked(hpOrder[i] = i);
    unchecked(keyOrder[i] = i);
    unchecked(hpKept[i] = i);
    unchecked(keyKept[i] = i);
    if (unchecked(unitPool[i]) != 2 && unchecked(unitCap[i]) < 1e17) anyCap = true;
    unchecked(ratio[i] = unitKey[i] / unitHp[i]);
    unchecked(perHp[i] = 1.0 / unitHp[i]);
    unchecked(costPerHp[i] = unitCost[i] / unitHp[i]);
    if (unchecked(budget[unitPool[i]]) > 0 && unchecked(unitCap[i]) > 0) unchecked(usable[usableCount++] = i);
  }
  const t0 = now();
  const end = t0 + ms * annealShare;
  const probe = resume ? 0.0 : (end - t0) * probeShare;
  if (resume) {
    for (let i = 0; i < n; i++) unchecked(w[i] = answer[i] * unitHp[i]);
    build(w);
    best = fight(c);
    copy(w, bestW);
  }
  const runs = resume ? 0 : restarts;
  const weighted = mode != 0 ? 0 : runs;
  if (mode != 0 && !resume) {
    searchSeq(t0, mode == 2 ? t0 + (end - t0) * seqShare : end);
    for (let i = 0; i < n; i++) unchecked(bestW[i] = c[i] * unitHp[i]);
  }
  for (let r = 0; r < weighted; r++) {
    memory.fill(changetype<usize>(w), 0, MAX << 3);
    for (let k = 0; k < usableCount; k++) unchecked(scratch[k] = usable[k]);
    for (let k = usableCount - 1; k > 0; k--) {
      const x = <i32>(rand() * <f64>(k + 1));
      const t = unchecked(scratch[k]);
      unchecked(scratch[k] = scratch[x]);
      unchecked(scratch[x] = t);
    }
    const size = max(2, min(maxStacks, usableCount) - <i32>(rand() * 4));
    const count = min(size, usableCount);
    for (let x = 1; x < count; x++) {
      const s = unchecked(scratch[x]);
      let at = x - 1;
      while (at >= 0 && unchecked(ratio[scratch[at]]) < unchecked(ratio[s])) { unchecked(scratch[at + 1] = scratch[at]); at--; }
      unchecked(scratch[at + 1] = s);
    }
    for (let x = 0; x < count; x++) unchecked(w[scratch[x]] = 1.0 - <f64>x * 1e-3);
    rescale(w); // turns the weights into HP units and finds each pool's scale
    for (let x = 0; x < count; x++) unchecked(w[scratch[x]] = (1.0 - <f64>x * 1e-3) * scale[unitPool[scratch[x]]]);
    const from = now();
    anneal(from, from + probe / <f64>restarts, hot);
  }
  const rest = end - now();
  const rounds = mode == 1 ? 0 : max(1, <i32>Math.round(rest / roundMs));
  const slice = rest / <f64>rounds;
  for (let round = 0; round < rounds; round++) {
    copy(bestW, w);
    const from = now();
    anneal(from, from + slice, round % 2 ? cool : warm);
  }

  // integer polish
  if (mode == 1 && !resume) decode(bestSeq, bestDrop, bestLen);
  else build(bestW);
  copy(c, answer);
  let score = fight(answer);
  let top = score;
  copy(answer, kept);
  let allow: f64 = 0;
  const began = now();
  const used = new StaticArray<f64>(3);
  for (let i = 0; i < n; i++) unchecked(used[unitPool[i]] += answer[i] * unitCost[i]);
  const stop = t0 + ms;
  for (let turn = 0; ; turn++) {
    if ((turn & 255) == 0) {
      const t = now();
      if (t >= stop) break;
      allow = polishHot * Math.pow(0.02, (t - began) / (stop - began));
    }
    if (score > top) { top = score; copy(answer, kept); }
    const i = pickOn(answer);
    const j = pickOn(answer);
    const p = unchecked(unitPool[j]);
    if (i != j && rand() < 0.4) {
      const per = rand() < 0.5 ? unitHp : unitKey;
      const want = floor((unchecked(answer[i]) * unchecked(per[i])) / unchecked(per[j])) + floor(rand() * 5) - 2;
      const k = pickOn(answer);
      const q = unchecked(unitPool[k]);
      const oldJ = unchecked(answer[j]);
      const oldK = unchecked(answer[k]);
      const nj = max(1.0, min(unchecked(unitCap[j]), want));
      if (k == j || unchecked(used[p] + (nj - oldJ) * unitCost[j] > budget[p])) continue;
      unchecked(answer[j] = nj);
      unchecked(used[p] += (nj - oldJ) * unitCost[j]);
      const nk = max(1.0, min(unchecked(unitCap[k]), oldK + floor(unchecked((budget[q] - used[q]) / unitCost[k]))));
      unchecked(answer[k] = nk);
      unchecked(used[q] += (nk - oldK) * unitCost[k]);
      const bar = score * (1.0 + allow * Math.log(rand() + 1e-12));
      const got = unchecked(used[q] <= budget[q]) ? fightAt(answer, bar) : 0.0;
      if (got > bar) { score = got; keepOrders(); }
      else {
        unchecked(answer[k] = oldK);
        unchecked(answer[j] = oldJ);
        unchecked(used[q] -= (nk - oldK) * unitCost[k]);
        unchecked(used[p] -= (nj - oldJ) * unitCost[j]);
      }
      continue;
    }
    const beforeI = unchecked(answer[i]);
    const beforeJ = unchecked(answer[j]);
    const size = max(1.0, floor(beforeI * Math.pow(0.5, floor(2 + rand() * 14))));
    let freed = unchecked(budget[p] - used[p]);
    let take: f64 = 0;
    if (i != j && unchecked(unitPool[i]) == p && rand() < 0.8) {
      take = min(size, beforeI - 1);
      freed += take * unchecked(unitCost[i]);
      unchecked(answer[i] = beforeI - take);
    }
    const give = max(0.0, min(unchecked(unitCap[j]) - beforeJ, floor(freed / unchecked(unitCost[j]))));
    unchecked(answer[j] = beforeJ + (rand() < 0.7 ? give : min(give, size)));
    const bar = score * (1.0 + allow * Math.log(rand() + 1e-12));
    const v = fightAt(answer, bar);
    if (v > bar) {
      keepOrders();
      unchecked(used[p] += (answer[j] - beforeJ) * unitCost[j] - take * unitCost[i]);
      score = v;
    } else {
      unchecked(answer[j] = beforeJ);
      unchecked(answer[i] = beforeI);
    }
  }
  if (score > top) return score;
  copy(kept, answer);
  return top;
}
