/**
 * A count-level "last strike" optimizer: annealing over each stack's target HP (which fixes who dies when), then an
 * integer polish on the counts. It sees only the account: housing, roster, caps, bonuses, enemy squads.
 */
import { mulberry32 } from '../../src/engine/search';
import type { StackRequest } from '../../src/engine/types';
import { effectiveUnit, hitDamage, strengthPercent } from '../../src/engine/units';

const POOLS = ['leadership', 'dominance', 'authority'] as const;

export interface Options {
  ms: number;
  seed: number;
  maxStacks: number;
  /** TotalStack's arithmetic (epic strength in the attack order, expected double damage); false = our engine's. */
  theirs: boolean;
  /** One of our own earlier answers, to carry on from. */
  start?: Record<string, number> | undefined;
}

export function optimise(request: StackRequest, o: Options) {
  const units = request.units;
  const n = units.length;
  const epic = o.theirs ? request.totals.special.armyStrengthAgainstEpicMonsters : 0;
  const N = Object.values(request.enemy).reduce((s, v) => s + v, 0);
  const hp = new Float64Array(n);
  const key = new Float64Array(n);
  const hit = new Float64Array(n);
  const cost = new Float64Array(n);
  const cap = new Float64Array(n);
  const pool = new Int32Array(n);
  units.forEach((u, i) => {
    const e = effectiveUnit(u, request.totals, request.enemy, request.activeEvents);
    hp[i] = e.hpPerUnit;
    key[i] = u.strength * (100 + strengthPercent(u, request.totals) + epic);
    hit[i] = (hitDamage(e, 1_000_000).damage / 1_000_000) * (o.theirs ? 1 + e.doubleDamageChance / 100 : 1);
    cost[i] = u.cost;
    cap[i] = request.caps[u.id] ?? Infinity;
    pool[i] = POOLS.indexOf(u.pool);
  });
  const budget = POOLS.map((p) => request.housing[p]);

  // ---- the fight ----------------------------------------------------------------------------------------------
  const liveHp = new Float64Array(n);
  const liveKey = new Float64Array(n);
  const liveHit = new Float64Array(n);
  const byHp = new Int32Array(n);
  const order = new Int32Array(n);
  const acted = new Int32Array(n);
  let stamp = 0;
  const fight = (c: Float64Array): number => {
    let m = 0;
    for (let i = 0; i < n; i += 1) {
      const k = c[i]!;
      if (k <= 0) continue;
      const total = k * hp[i]!;
      let at = m - 1;
      while (at >= 0 && liveHp[byHp[at]!]! < total) {
        byHp[at + 1] = byHp[at]!;
        at -= 1;
      }
      byHp[at + 1] = i;
      liveHp[i] = total;
      liveKey[i] = k * key[i]!;
      liveHit[i] = k * hit[i]!;
      m += 1;
    }
    // Attack order as death positions, strongest first, ties to the one that dies first.
    for (let p = 0; p < m; p += 1) {
      const value = liveKey[byHp[p]!]!;
      let at = p - 1;
      while (at >= 0 && liveKey[byHp[order[at]!]!]! < value) {
        order[at + 1] = order[at]!;
        at -= 1;
      }
      order[at + 1] = p;
    }
    let total = 0;
    for (let first = 0; first < 2; first += 1) {
      let killed = 0;
      let cursor = 0;
      stamp += 1;
      if (first === 1 && m > 0) {
        const p = order[cursor]!;
        acted[p] = stamp;
        total += liveHit[byHp[p]!]!;
      }
      while (killed < m) {
        for (let k = 0; k < N && killed < m; k += 1) {
          killed += 1;
          if (k < N - 1 && killed < m) {
            while (cursor < m) {
              const p = order[cursor]!;
              if (p >= killed && acted[p] !== stamp) {
                acted[p] = stamp;
                total += liveHit[byHp[p]!]!;
                break;
              }
              cursor += 1;
            }
          }
        }
        for (let a = 0; a < m; a += 1) {
          const p = order[a]!;
          if (p >= killed && acted[p] !== stamp) total += liveHit[byHp[p]!]!;
        }
        stamp += 1;
        cursor = 0;
      }
    }
    return total / 2;
  };

  // ---- weights (target HP) to counts, each pool filled --------------------------------------------------------
  const c = new Float64Array(n);
  const capped = new Uint8Array(n);
  const need = new Float64Array(3);
  const left = new Float64Array(3);
  /** HP = weight x scale of its pool, as of the last build of the current state. */
  const scale = new Float64Array(3).fill(1);
  const build = (w: Float64Array): void => {
    need.fill(0);
    for (let p = 0; p < 3; p += 1) left[p] = budget[p]!;
    for (let i = 0; i < n; i += 1) {
      capped[i] = 0;
      need[pool[i]!] = need[pool[i]!]! + (w[i]! / hp[i]!) * cost[i]!;
    }
    for (let again = true; again;) {
      again = false;
      for (let i = 0; i < n; i += 1) {
        const p = pool[i]!;
        if (p === 2 || w[i]! <= 0 || capped[i]) continue;
        const want = ((w[i]! / hp[i]!) * left[p]!) / need[p]!;
        if (want > cap[i]!) {
          capped[i] = 1;
          c[i] = cap[i]!;
          left[p] = left[p]! - cap[i]! * cost[i]!;
          need[p] = need[p]! - (w[i]! / hp[i]!) * cost[i]!;
          again = true;
        }
      }
    }
    for (let i = 0; i < n; i += 1) {
      const p = pool[i]!;
      if (w[i]! <= 0) c[i] = 0;
      else if (p === 2) continue;
      else if (!capped[i]) c[i] = Math.floor(((w[i]! / hp[i]!) * left[p]!) / need[p]!);
    }
    // Mercenaries need not fill their authority: a weight is HP on the leadership scale, shrunk only to fit.
    const unit = need[0]! > 0 ? left[0]! / need[0]! : 1;
    let spent = 0;
    for (let i = 0; i < n; i += 1) {
      if (pool[i] !== 2 || w[i]! <= 0) continue;
      c[i] = Math.min(cap[i]!, Math.floor((w[i]! * unit) / hp[i]!));
      spent += c[i]! * cost[i]!;
    }
    if (spent > budget[2]!)
      for (let i = 0; i < n; i += 1)
        if (pool[i] === 2 && w[i]! > 0) c[i] = Math.floor((c[i]! * budget[2]!) / spent);
  };
  const rescale = (w: Float64Array): void => {
    build(w);
    for (let p = 0; p < 2; p += 1) if (need[p]! > 0 && left[p]! > 0) scale[p] = left[p]! / need[p]!;
    scale[2] = need[0]! > 0 ? scale[0]! : 1;
    // Keep the weights in HP units, so they cannot drift off to infinity: only their ratios within a pool matter.
    for (let i = 0; i < n; i += 1) w[i] = w[i]! * scale[pool[i]!]!;
    scale.fill(1);
  };
  /** Attack per HP: with stacks of like HP, dying in this order keeps the strike order and death order together. */
  const ratio = units.map((_, i) => key[i]! / hp[i]!);
  const scratch: number[] = [];
  const stacks = (w: Float64Array): number => {
    let k = 0;
    for (let i = 0; i < n; i += 1) if (w[i]! > 0 && budget[pool[i]!]! > 0) k += 1;
    return k;
  };
  const value = (w: Float64Array): number => {
    build(w);
    return fight(c);
  };

  // ---- the search ---------------------------------------------------------------------------------------------
  const rand = mulberry32(o.seed);
  const usable = units.map((_, i) => i).filter((i) => budget[pool[i]!]! > 0 && cap[i]! > 0);
  const pick = (): number => usable[Math.floor(rand() * usable.length)]!;
  const w = new Float64Array(n);
  const next = new Float64Array(n);
  const bestW = new Float64Array(n);
  let best = 0;

  const t0 = performance.now();
  const end = t0 + o.ms * 0.75;
  let tries = 0;

  const pickOn = (v: Float64Array): number => {
    for (;;) {
      const i = pick();
      if (v[i]! > 0) return i;
    }
  };
  const mutate = (): void => {
    const i = pickOn(next);
    const j = pickOn(next);
    const r = rand();
    const eps = 1 + (rand() < 0.5 ? 1 : -1) * (0.0005 + rand() * rand() * 0.05);
    const si = scale[pool[i]!]!;
    const hpj = next[j]! * scale[pool[j]!]!;
    if (r < 0.2) {
      next[i] = (hpj * eps) / si; // die just before / after j
    } else if (r < 0.34) {
      next[i] = (hpj * (ratio[j]! / ratio[i]!) * eps) / si; // strike just before / after j
    } else if (r < 0.38) {
      // Deal the same HP levels again, biggest to the most attack per HP; sometimes only among a few.
      const share = rand() < 0.5 ? 1 : rand();
      scratch.length = 0;
      for (let k = 0; k < n; k += 1) if (next[k]! > 0 && rand() < share) scratch.push(k);
      const levels = scratch.map((k) => next[k]! * scale[pool[k]!]!).sort((a, b) => b - a);
      scratch.sort((a, b) => ratio[b]! - ratio[a]!);
      scratch.forEach((k, at) => (next[k] = (levels[at]! * (1 - at * 1e-4)) / scale[pool[k]!]!));
    } else if (r < 0.56) {
      next[i] = next[i]! * Math.exp((rand() - 0.5) * (rand() < 0.5 ? 0.06 : 0.8));
    } else if (r < 0.66) {
      const t = next[i]!;
      next[i] = next[j]!;
      next[j] = t;
    } else if (r < 0.8) {
      // Another type takes i's place (or swaps the roster when we are at the limit).
      const k = pick();
      if (next[k]! <= 0) {
        next[k] = next[i]! * (rand() < 0.5 ? 1 : eps);
        next[i] = 0;
      }
    } else if (r < 0.86) {
      const k = pick();
      if (next[k]! <= 0) next[k] = (hpj * eps) / scale[pool[k]!]!;
    } else if (r < 0.88) {
      next[i] = 0;
    } else if (r < 0.92) {
      // Small new stacks at the bottom: they die last and strike the most times.
      let low = Infinity;
      for (let k = 0; k < n; k += 1) if (next[k]! > 0) low = Math.min(low, next[k]! * scale[pool[k]!]!);
      const size = low * (rand() < 0.3 ? 0.9 + rand() * 0.099 : 0.02 + rand() * 0.5);
      for (let more = rand() < 0.5 ? 2 : 1; more > 0; more -= 1) {
        const k = pick();
        if (next[k]! <= 0) next[k] = (size * (1 - more * 0.01)) / scale[pool[k]!]!;
      }
    } else {
      // Shift every stack above (or below) i together.
      const at = next[i]! * si;
      const f = Math.exp((rand() - 0.5) * 0.2);
      const above = rand() < 0.5;
      for (let k = 0; k < n; k += 1)
        if (next[k]! > 0 && next[k]! * scale[pool[k]!]! >= at === above) next[k] = next[k]! * f;
    }
  };

  const restarts = o.start ? 0 : 8;
  const probe = o.start ? 0 : (end - t0) * 0.5;
  if (o.start) {
    units.forEach((u, i) => (w[i] = (o.start![u.id] ?? 0) * hp[i]!));
    best = value(w);
    bestW.set(w);
  }
  const anneal = (until: number, hot: number, from: number): void => {
    rescale(w);
    let current = fight(c);
    const span = until - from;
    let temp = hot;
    for (;;) {
      if ((tries & 255) === 0) {
        const now = performance.now();
        if (now >= until) break;
        temp = hot * Math.pow(0.0001 / hot, (now - from) / span);
      }
      tries += 1;
      next.set(w);
      mutate();
      if (rand() < 0.35) mutate();
      const k = stacks(next);
      if (k > o.maxStacks || k < 2) continue;
      const v = value(next);
      if (!Number.isFinite(v)) continue;
      if (v > current || rand() < Math.exp((v - current) / (current * temp))) {
        current = v;
        w.set(next);
        rescale(w);
        if (v > best) {
          best = v;
          bestW.set(next);
        }
      }
    }
  };

  // Short runs from a flat ladder of a random roster (dealt by attack per HP), then the rest on the best one.
  for (let run = 0; run < restarts; run += 1) {
    w.fill(0);
    const roster = usable.map((i) => [rand(), i] as const).sort((a, b) => a[0] - b[0]);
    const size = Math.min(o.maxStacks, usable.length) - Math.floor(rand() * 4);
    const chosen = roster.slice(0, Math.max(2, size)).map(([, i]) => i);
    chosen.sort((a, b) => ratio[b]! - ratio[a]!);
    scale.fill(1);
    chosen.forEach((i, at) => (w[i] = 1 - at * 1e-3));
    // Cap-limited pools aside, a pool's weights only matter against each other: one more pass sets the scales.
    rescale(w);
    chosen.forEach((i, at) => (w[i] = (1 - at * 1e-3) / scale[pool[i]!]!));
    const from = performance.now();
    anneal(from + probe / restarts, 0.02, from);
  }
  const rounds = Math.max(1, Math.round((end - performance.now()) / 2500));
  const slice = (end - performance.now()) / rounds;
  for (let round = 0; round < rounds; round += 1) {
    w.set(bestW);
    rescale(w);
    const from = performance.now();
    anneal(from + slice, round % 2 ? 0.003 : 0.012, from);
  }

  // ---- integer polish: move units between stacks, fill what is left -------------------------------------------
  build(bestW);
  const counts = Float64Array.from(c);
  let score = fight(counts);
  const used = new Float64Array(3);
  for (let i = 0; i < n; i += 1) used[pool[i]!] = used[pool[i]!]! + counts[i]! * cost[i]!;
  const stop = t0 + o.ms;
  for (let turn = 0; ; turn += 1) {
    if ((turn & 255) === 0 && performance.now() >= stop) break;
    const i = pickOn(counts);
    const j = pickOn(counts);
    const p = pool[j]!;
    if (i !== j && rand() < 0.4) {
      // Put j just before or after i in the death or strike order, and give a third stack what that frees.
      const per = rand() < 0.5 ? hp : key;
      const want = Math.floor((counts[i]! * per[i]!) / per[j]!) + Math.floor(rand() * 5) - 2;
      const k = pickOn(counts);
      const q = pool[k]!;
      const oldJ = counts[j]!;
      const oldK = counts[k]!;
      const nj = Math.max(1, Math.min(cap[j]!, want));
      if (k === j || used[p]! + (nj - oldJ) * cost[j]! > budget[p]!) continue;
      counts[j] = nj;
      used[p] = used[p]! + (nj - oldJ) * cost[j]!;
      const nk = Math.max(1, Math.min(cap[k]!, oldK + Math.floor((budget[q]! - used[q]!) / cost[k]!)));
      counts[k] = nk;
      used[q] = used[q]! + (nk - oldK) * cost[k]!;
      const got = used[q]! <= budget[q]! ? fight(counts) : 0;
      if (got > score) score = got;
      else {
        counts[k] = oldK;
        counts[j] = oldJ;
        used[q] = used[q]! - (nk - oldK) * cost[k]!;
        used[p] = used[p]! - (nj - oldJ) * cost[j]!;
      }
      continue;
    }
    const beforeI = counts[i]!;
    const beforeJ = counts[j]!;
    const step = Math.max(1, Math.floor(beforeI * 0.5 ** Math.floor(2 + rand() * 14)));
    let freed = budget[p]! - used[p]!;
    let take = 0;
    if (i !== j && pool[i] === p && rand() < 0.8) {
      take = Math.min(step, beforeI - 1);
      freed += take * cost[i]!;
      counts[i] = beforeI - take;
    }
    const give = Math.max(0, Math.min(cap[j]! - beforeJ, Math.floor(freed / cost[j]!)));
    counts[j] = beforeJ + (rand() < 0.7 ? give : Math.min(give, step));
    if (counts[j] === beforeJ && take > 0 && rand() < 0.5) counts[j] = beforeJ;
    const v = fight(counts);
    if (v > score) {
      used[p] = used[p]! + (counts[j]! - beforeJ) * cost[j]! - take * cost[i]!;
      score = v;
    } else {
      counts[j] = beforeJ;
      counts[i] = beforeI;
    }
  }

  return {
    counts: Object.fromEntries(units.map((u, i) => [u.id, counts[i]!]).filter(([, v]) => (v as number) > 0)),
    value: score,
    stacks: counts.filter((v) => v > 0).length,
    tries,
    ms: performance.now() - t0,
  };
}
