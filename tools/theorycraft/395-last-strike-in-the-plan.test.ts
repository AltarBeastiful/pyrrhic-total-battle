/**
 * 395 — what the last-strike search would add to the plan's own marches (investigation 0028, "In the plan").
 *
 * Every stop's repeated march, **as the March shows it** (raised by Tight), is re-arranged at the count level, scored by the engine's own battle (worst opening) and
 * bill. Two readings: **free**, the most damage with no cost above the stop's; **rated**, the best `rate()` under
 * `markerRates` with no less damage and no more mercenaries lost. The stock must still last the repeats and field the stop's own finale and tail.
 *
 * `THEORY=1 MS=8000 pnpm vitest run tools/theorycraft/395-last-strike-in-the-plan.test.ts` (COMMON=1: the benchmark
 * armies too)
 */
import { existsSync } from 'node:fs';
import { describe, it } from 'vitest';

import { CAMPAIGN } from '../../src/config';
import { planCampaign, planMarch, planRepeats, withMethod } from '../../src/engine';
import type { CampaignInput, PlanRow } from '../../src/engine/plan';
import { rate, type Bill } from '../../src/engine/rating';
import { marchBill } from '../../src/engine/retype';
import { mulberry32 } from '../../src/engine/search';
import type { StackRequest } from '../../src/engine/types';
import { effectiveUnit, strengthPercent } from '../../src/engine/units';
import { positionTrades } from '../../src/ui/sections/march/positions';
import { troopFloor } from '../../src/ui/sections/march/raise';
import { commonScenarios, HORIZON } from '../../tests/engine/plan-scenarios';
import { EXPORT, ownerPlanInput } from './388-swan-four-marches.plan';
import { evaluateCounts, feasible, Report } from './harness';

const COSTS = ['silver', 'gold', 'hired', 'dragonCoins', 'seconds'] as const;
const RATES = CAMPAIGN.markerRates;

function rearrange(
  request: StackRequest,
  from: Record<string, number>,
  stop: PlanRow,
  goal: 'free' | 'rated',
  ms: number,
  seed: number,
) {
  const rand = mulberry32(seed);
  const units = request.units;
  const n = units.length;
  const pools = ['leadership', 'dominance', 'authority'] as const;
  const hp = units.map(
    (u) => effectiveUnit(u, request.totals, request.enemy, request.activeEvents).hpPerUnit,
  );
  const key = units.map((u) => u.strength * (100 + strengthPercent(u, request.totals)));
  const cap = units.map((u) => {
    const stock = request.caps[u.id] ?? Infinity;
    if (u.kind !== 'mercenary' || !Number.isFinite(stock)) return stock;
    const repeats = planRepeats(stop);
    const later = stop.finaleCounts?.[u.id] ?? 0;
    let most = stock;
    while (
      most > 0 &&
      (most + (repeats - 1) * Math.ceil(most / 10) > stock || repeats * Math.ceil(most / 10) + later > stock)
    )
      most -= 1;
    return Math.max(most, from[u.id] ?? 0);
  });
  const counts = (c: number[]): Record<string, number> =>
    Object.fromEntries(units.flatMap((u, i) => (c[i]! > 0 ? [[u.id, c[i]!]] : [])));
  const base = marchBill(request, from);
  /** Points to climb on, and whether the march is allowed as an answer. */
  const judge = (c: number[]): [number, boolean] => {
    for (const pool of pools) {
      let used = 0;
      for (let i = 0; i < n; i += 1) if (units[i]!.pool === pool) used += c[i]! * units[i]!.cost;
      if (used > request.housing[pool]) return [-Infinity, false];
    }
    const bill: Bill = marchBill(request, counts(c));
    let over = 0;
    for (const cost of COSTS) {
      if (goal === 'rated' && cost !== 'hired') continue;
      const was = base[cost] ?? 0;
      const now = bill[cost] ?? 0;
      if (now > was) over += was > 0 ? (now / was - 1) * 100 : 100;
    }
    const gain = (bill.damage / base.damage - 1) * 100;
    if (goal === 'rated' && gain < 0) over -= gain;
    return [(goal === 'free' ? gain : rate(base, bill, RATES)) - 3 * over, over === 0];
  };

  const start = units.map((u) => from[u.id] ?? 0);
  let best = start;
  let top = 0;
  let tries = 0;
  const t0 = Date.now();
  const rounds = 4;
  for (let round = 0; round < rounds; round += 1) {
    let now = [...best];
    let value = judge(now)[0];
    const began = t0 + (ms * round) / rounds;
    const until = t0 + (ms * (round + 1)) / rounds;
    for (let t = Date.now(); t < until; t = Date.now()) {
      const temp = 1.5 * (0.01 / 1.5) ** ((t - began) / (until - began));
      for (let burst = 0; burst < 32; burst += 1) {
        const c = [...now];
        const live = c.flatMap((v, i) => (v > 0 ? [i] : []));
        const any = () => live[Math.floor(rand() * live.length)]!;
        for (let twice = rand() < 0.35 ? 2 : 1; twice > 0; twice -= 1) {
          const i = any();
          const j = any();
          const r = rand();
          const k = Math.floor(rand() * n);
          const near = (per: number[], a: number, b: number) =>
            Math.floor((c[b]! * per[b]!) / per[a]!) + Math.floor(rand() * 4) - 1;
          if (r < 0.25) c[i] = near(hp, i, j);
          else if (r < 0.45) c[i] = near(key, i, j);
          else if (r < 0.65) c[i] = Math.round(c[i]! * Math.exp((rand() - 0.5) * (rand() < 0.5 ? 0.1 : 0.8)));
          else if (r < 0.75) [c[i], c[j]] = [near(hp, i, j), near(hp, j, i)];
          else if (r < 0.87 && c[k] === 0) [c[k], c[i]] = [near(hp, k, i), 0];
          else if (r < 0.93 && c[k] === 0)
            c[k] = Math.floor((c[j]! * hp[j]! * (rand() < 0.5 ? 1 : rand())) / hp[k]!);
          else if (r < 0.96) c[i] = 0;
          // One other stack of the pool gives or takes the difference.
          const other = any();
          if (rand() < 0.5 && other !== i && units[other]!.pool === units[i]!.pool)
            c[other]! += Math.floor(((now[i]! - c[i]!) * units[i]!.cost) / units[other]!.cost);
        }
        for (let i = 0; i < n; i += 1) c[i] = Math.min(cap[i]!, Math.max(0, c[i]!));
        if (c.every((v) => v === 0)) continue;
        tries += 1;
        const [v, allowed] = judge(c);
        if (v >= value || rand() < Math.exp((v - value) / temp)) {
          now = c;
          value = v;
          if (allowed && v > top + 1e-9) [best, top] = [c, v];
        }
      }
    }
  }
  return { counts: counts(best), base, bill: marchBill(request, counts(best)), tries };
}

describe.skipIf(!process.env.THEORY)('395 last strike in the plan', () => {
  it('re-arranges every stop’s march', () => {
    const ms = Number(process.env.MS ?? 8000);
    const out = new Report('395-last-strike-in-the-plan');
    out.add('# 395 — the plan’s marches re-arranged for last strikes\n');
    out.add(
      `Repeated march of each stop, ${ms} ms a search. Change against the stop’s march as shown (Tight); rates ${JSON.stringify(RATES)}. Damage is the worst opening.\n`,
    );
    out.add(
      '| army | stop | reading | damage | average | silver | gold | mercs lost | coins | queue | rating | stacks | changed |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    );
    const armies: { label: string; input: CampaignInput }[] = existsSync(EXPORT)
      ? [{ label: 'owner', input: ownerPlanInput() }]
      : [];
    if (process.env.COMMON)
      for (const s of commonScenarios())
        armies.push({
          label: s.label,
          input: {
            request: s.request,
            marchTarget: HORIZON,
            ...CAMPAIGN.planFixes,
            putBack: CAMPAIGN.putBack,
          },
        });
    const sums: Record<string, number[]> = { free: [], rated: [] };
    for (const { label, input } of armies) {
      let stops;
      try {
        stops = planCampaign(input).alternatives;
      } catch {
        continue; // the plan refuses the army
      }
      for (const stop of stops) {
        if (stop.pick === 'all-in') continue;
        const march = withMethod(input.request, 'elite');
        const plain = planMarch(march, stop.counts).result;
        const shown =
          troopFloor(plain) === null
            ? stop.counts
            : (positionTrades(march, plain, ['tight']).rows[0]?.counts ?? stop.counts);
        for (const goal of ['free', 'rated'] as const) {
          const got = rearrange(input.request, shown, stop, goal, ms, 1);
          if (!feasible(input.request, got.counts)) throw new Error(`${label} ${stop.pick}: does not fit`);
          const pct = (a: number | undefined, b: number | undefined) =>
            b ? `${((a ?? 0) / b - 1 >= 0 ? '+' : '') + (((a ?? 0) / b - 1) * 100).toFixed(1)}` : `${a ?? 0}`;
          const { base, bill } = got;
          const average = (c: Record<string, number>) => evaluateCounts(input.request, c).summary.avgDamage;
          const rating = rate(base, bill, RATES);
          sums[goal]!.push(goal === 'free' ? (bill.damage / base.damage - 1) * 100 : rating);
          const text = Object.entries(got.counts).map(([id, v]) => `${id} ${shown[id] ?? 0}→${v}`);
          const row = `| ${label} | ${stop.pick} | ${goal} | ${pct(bill.damage, base.damage)} | ${pct(average(got.counts), average(shown))} | ${COSTS.map((c) => pct(bill[c], base[c])).join(' | ')} | ${rating.toFixed(1)} | ${Object.values(shown).filter((v) => v > 0).length}→${Object.keys(got.counts).length} | ${text.join(', ')} |`;
          // COSTS lists hired before coins, as the header does.
          out.add(row);
          console.log(row.slice(0, 190), `${(got.tries / 1000).toFixed(0)}k`);
        }
      }
    }
    for (const [goal, list] of Object.entries(sums)) {
      const sorted = [...list].sort((a, b) => a - b);
      out.add(
        `\n${goal}: ${list.length} stops, median ${sorted[Math.floor(list.length / 2)]?.toFixed(1)}, mean ${(list.reduce((a, b) => a + b, 0) / list.length).toFixed(1)}, range ${sorted[0]?.toFixed(1)} … ${sorted.at(-1)?.toFixed(1)}${goal === 'free' ? ' % damage' : ' points'}`,
      );
    }
    out.save();
  }, 3_600_000);
});
