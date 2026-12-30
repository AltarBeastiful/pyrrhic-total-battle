/**
 * 401 — how to search the "Max damage" stop: which stops to start from, and how many seeds to split the tries over, on
 * the benchmark armies and TotalStack's fifteen accounts. Every figure is the campaign's or the first march's worst opening.
 *
 * `THEORY=1 pnpm vitest run tools/theorycraft/401-max-damage-stop.test.ts`
 */
import { describe, it } from 'vitest';

import { CAMPAIGN } from '../../src/config';
import { planCampaign, planMarch, withMethod } from '../../src/engine';
import { strikeRow } from '../../src/engine/lastStrike';
import { priceCounts, type CampaignPlan, type PlanRow } from '../../src/engine/plan';
import { commonScenarios } from '../../tests/engine/plan-scenarios';
import { ACCOUNTS } from './384-swan-song.data';
import { Report } from './harness';
import { find, pairs, requestOf } from './swan-climb';

/** [stops to start from, seeds each, tries a march] */
const WAYS: [number, number, number][] = [
  [1, 1, 400_000],
  [1, 4, 400_000],
  [1, 4, 800_000],
  [1, 8, 400_000],
  [1, 8, 200_000],
  [1, 16, 200_000],
  [2, 4, 400_000],
];

describe.skipIf(!process.env.THEORY)('401 the max damage stop', () => {
  it('sweeps the ways to search it', () => {
    const out = new Report('401-max-damage-stop');
    out.add('# 401 — how to search the Max damage stop\n');
    out.add(
      'Campaign damage over the hardest stop the bar has after the last-strike pass (without Tight, which takes minutes on Max account), in percent; beside it, on TotalStack’s accounts, the first march against Swan Song’s army.\n',
    );
    for (const horizon of [1, 4]) {
      const wins = WAYS.map(() => 0);
      const sums = WAYS.map(() => 0);
      const ms = WAYS.map(() => 0);
      let count = 0;
      out.add(`\n## Over ${horizon} march${horizon > 1 ? 'es' : ''}\n`);
      out.add(
        `| account | from | ${WAYS.map(([a, b, c]) => `${a} stop × ${b} seed × ${c / 1000}k`).join(' | ')} |\n|---|---|${WAYS.map(() => '---|').join('')}`,
      );
      const armies = [
        ...ACCOUNTS.map((a) => ({
          label: a.name,
          request: requestOf(a),
          swan: Object.fromEntries(pairs(a.army).map(([n, k]) => [find(n).id, k])),
        })),
        ...commonScenarios().map((s) => ({ ...s, swan: null })),
      ];
      for (const { label, request: asked, swan } of armies) {
        const request = withMethod(asked, 'elite');
        let plan: CampaignPlan;
        try {
          plan = planCampaign({
            request,
            marchTarget: horizon,
            ...CAMPAIGN.planFixes,
            putBack: CAMPAIGN.putBack,
          });
        } catch {
          continue;
        }
        count += 1;
        const rows = plan.alternatives;
        const found = rows.map((row) => strikeRow(request, row, row.counts, CAMPAIGN.lastStrike.tries));
        const top = Math.max(...found.map((f) => f.struck.totalDamage));
        const hardest = [...rows].sort((a, b) => b.totalDamage - a.totalDamage);
        const memo = new Map<string, { row: PlanRow; ms: number }>();
        const one = (row: PlanRow, seed: number, tries: number) => {
          const key = `${row.pick} ${seed} ${tries}`;
          const had = memo.get(key);
          if (had) return had;

          const t0 = performance.now();
          const { struck } = strikeRow(request, row, row.counts, tries, { seed });
          const got = { row: struck, ms: performance.now() - t0 };
          memo.set(key, got);
          return got;
        };
        let from = '';
        const cells = WAYS.map(([stops, seeds, tries], w) => {
          const got = hardest
            .slice(0, stops)
            .flatMap((row) => Array.from({ length: seeds }, (_, seed) => one(row, seed, tries)));
          const best = got.reduce((a, b) => (b.row.totalDamage > a.row.totalDamage ? b : a)).row;
          ms[w]! += got.reduce((a, b) => a + b.ms, 0);
          const gain = (best.totalDamage / top - 1) * 100;
          sums[w]! += gain;
          from = best.pick;
          if (!swan) return gain.toFixed(1);
          const ours = planMarch(request, best.counts).summary.minDamage / priceCounts(request, swan).damage;
          if (ours > 1) wins[w]! += 1;
          return `${gain.toFixed(1)} · ${((ours - 1) * 100).toFixed(1)}`;
        });
        out.add(
          `| ${label} | ${from}${rows.length > 1 ? ` of ${rows.length}` : ''} | ${cells.join(' | ')} |`,
        );
        out.save();
      }
      out.add(`| **mean gain** | | ${sums.map((s) => (s / count).toFixed(2)).join(' | ')} |`);
      out.add(`| **ahead of Swan Song, of 15** | | ${wins.join(' | ')} |`);
      out.add(`| **ms an account, one thread** | | ${ms.map((m) => (m / count).toFixed(0)).join(' | ')} |`);
      out.save();
    }
  }, 3_600_000);
});
