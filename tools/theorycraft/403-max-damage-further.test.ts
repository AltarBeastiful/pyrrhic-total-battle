/**
 * 403 — "Max damage" offered one step further: does a second search that **starts from the march already found**
 * pay, and better than one that starts over from the stop on new seeds? Both keep the harder of what they have.
 *
 * `THEORY=1 EXTRA=<export.json,…> pnpm vitest run tools/theorycraft/403-max-damage-further.test.ts -t 403`
 */
import { describe, it } from 'vitest';

import { CAMPAIGN } from '../../src/config';
import { planCampaign, withMethod } from '../../src/engine';
import { priceCounts, type PlanRow } from '../../src/engine/plan';
import { rate, saved, type Bill } from '../../src/engine/rating';
import { runStrike } from '../../src/worker/jobs';
import { ACCOUNTS } from './384-swan-song.data';
import { armies } from './396-strike-kernel.test';
import { Report } from './harness';
import { find, pairs, requestOf } from './swan-climb';

const STEPS = 4;
const COSTS = ['silver', 'gold', 'hired', 'dragonCoins', 'seconds'] as const;
const WAYS = ['from the march found', 'from the stop again'] as const;

const campaign = (r: PlanRow): Bill => ({
  damage: r.totalDamage,
  silver: r.silver,
  gold: r.gold,
  hired: r.mercLost,
  dragonCoins: r.dragonCoins,
  seconds: r.seconds,
});

describe.skipIf(!process.env.THEORY)('403 Max damage, one step further', () => {
  it('searches again', () => {
    const all = [
      ...ACCOUNTS.map((a) => ({
        label: `TotalStack: ${a.name}`,
        input: {
          request: requestOf(a),
          marchTarget: 4,
          ...CAMPAIGN.planFixes,
          putBack: CAMPAIGN.putBack,
        },
        army: Object.fromEntries(pairs(a.army).map(([name, k]) => [find(name).id, k])),
      })),
      ...armies().map((a) => ({ ...a, army: null })),
    ];
    const { tries, seeds } = CAMPAIGN.lastStrike.maxDamage;
    const done: { label: string; swan: number | null; ways: Bill[][]; first: number[][]; ms: number[] }[] =
      [];
    for (const { label, input, army } of all) {
      const request = withMethod(input.request, 'elite');
      let rows: PlanRow[];
      try {
        rows = planCampaign(input).alternatives;
      } catch {
        continue;
      }
      const top = rows.reduce((a, b) => (b.totalDamage > a.totalDamage ? b : a));
      const harder = (a: PlanRow, b: PlanRow): PlanRow => (b.totalDamage > a.totalDamage ? b : a);
      const search = (row: PlanRow, step: number): PlanRow =>
        Array.from(
          { length: seeds },
          (_, at) => runStrike({ request, row, tries, free: { seed: step * seeds + at + 1 } }).struck,
        ).reduce(harder);
      const t0 = performance.now();
      const base = search(top, 0);
      const ms = [performance.now() - t0];
      const ways = WAYS.map((_, way) => {
        let best = base;
        const list = [best];
        for (let step = 1; step < STEPS; step += 1) {
          const t1 = performance.now();
          best = harder(best, search(way === 0 ? best : top, step));
          if (way === 0) ms.push(performance.now() - t1);
          list.push(best);
        }
        return list;
      });
      done.push({
        label,
        swan: army && priceCounts(request, army).damage,
        ways: ways.map((list) => list.map(campaign)),
        first: ways.map((list) => list.map((r) => priceCounts(request, r.counts).damage)),
        ms,
      });
    }

    const out = new Report('403-max-damage-further');
    const mean = (l: number[]): number => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
    const f = (x: number): string => (Object.is(Number(x.toFixed(2)), -0) ? '0.00' : x.toFixed(2));
    out.add('# 403 — "Max damage", one step further\n');
    out.add(
      `${done.length} armies over four marches. A step is today's search (${seeds} seeds × ${tries} tries), and the harder march is kept. Against step 1 (today's stop), whole campaigns, worst opening, in percent; a cost below 0 is cheaper.\n`,
    );
    out.add(
      '| step | way | armies harder | damage mean | most | rating mean | silver | gold | mercs lost | coins | queue | ahead of Swan Song | s a step, one thread |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    );
    for (let step = 0; step < STEPS; step += 1)
      WAYS.forEach((name, way) => {
        const pairsOf = done.map((a) => ({ w: a.ways[way]![0]!, n: a.ways[way]![step]!, a }));
        const damage = pairsOf.map((p) => (p.n.damage / p.w.damage - 1) * 100);
        const costs = COSTS.map((c) =>
          mean(pairsOf.filter((p) => p.w[c]).map((p) => -saved(p.w[c]!, p.n[c] ?? 0))),
        );
        const theirs = done.filter((a) => a.swan);
        out.add(
          `| ${step + 1} | ${name} | ${damage.filter((d) => d > 0.005).length} of ${done.length} | ${f(mean(damage))} | ${f(Math.max(...damage))} | ${f(mean(pairsOf.map((p) => rate(p.w, p.n, CAMPAIGN.markerRates))))} | ${costs.map(f).join(' | ')} | ${theirs.filter((a) => a.first[way]![step]! > a.swan!).length} of ${theirs.length} | ${(mean(done.map((a) => a.ms[step]!)) / 1000).toFixed(2)} |`,
        );
      });
    out.save();
  }, 3_600_000);
});
