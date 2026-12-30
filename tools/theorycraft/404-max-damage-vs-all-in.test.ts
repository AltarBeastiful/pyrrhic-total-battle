/**
 * 404 — the "Max damage" stop against the "All in" stop, both as the bar shows them, on every benchmark army; and
 * what Max damage adds to Generate's computation.
 *
 * `THEORY=1 EXTRA=<export.json,…> pnpm vitest run tools/theorycraft/404-max-damage-vs-all-in.test.ts -t 404`
 */
import { describe, it } from 'vitest';

import { CAMPAIGN } from '../../src/config';
import { planCampaign, planRepeats, withMethod } from '../../src/engine';
import { strikeBar, withMaxDamage } from '../../src/engine/lastStrike';
import { priceCounts, type PlanRow } from '../../src/engine/plan';
import type { StackRequest } from '../../src/engine/types';
import { runStrike } from '../../src/worker/jobs';
import { ACCOUNTS } from './384-swan-song.data';
import { armies } from './396-strike-kernel.test';
import { Report } from './harness';
import { find, pairs, requestOf } from './swan-climb';

/** Damage, then every cost: silver, gold, mercs lost, dragon coins, training time, troops lost. */
type Figures = readonly [number, number, number, number, number, number, number];
const NAMES = ['damage', 'silver', 'gold', 'mercs lost', 'coins', 'training time', 'troops lost'];

function troops(request: StackRequest, counts: Record<string, number>): number {
  return request.units.reduce((n, u) => n + (u.pool === 'leadership' ? (counts[u.id] ?? 0) : 0), 0);
}

function campaign(request: StackRequest, row: PlanRow): Figures {
  const marches: [Record<string, number>, number][] = row.sequence
    ? row.sequence.map((c) => [c, 1])
    : [
        [row.counts, planRepeats(row)],
        ...(row.finaleCounts ? [[row.finaleCounts, 1] as [Record<string, number>, number]] : []),
      ];
  const lost = marches.reduce((n, [c, times]) => n + times * troops(request, c), 0);
  return [row.totalDamage, row.silver, row.gold, row.mercLost, row.dragonCoins, row.seconds, lost];
}

function march(request: StackRequest, row: PlanRow): Figures {
  const m = priceCounts(request, row.counts);
  return [m.damage, m.silver, m.gold, m.mercLost, m.dragonCoins, m.seconds, troops(request, row.counts)];
}

describe.skipIf(!process.env.THEORY)('404 Max damage against All in', () => {
  it('compares', () => {
    const all = [
      ...ACCOUNTS.map((a) => ({
        label: `TotalStack: ${a.name}`,
        input: {
          request: requestOf(a),
          marchTarget: 4,
          ...CAMPAIGN.planFixes,
          putBack: CAMPAIGN.putBack,
        },
      })),
      ...armies(),
    ];
    const { tries, seeds } = CAMPAIGN.lastStrike.maxDamage;
    const done: {
      label: string;
      shown: boolean;
      allIn: [Figures, Figures];
      max: [Figures, Figures];
      ms: [number, number, number];
    }[] = [];
    const skipped: string[] = [];
    for (const { label, input } of all) {
      const request = withMethod(input.request, 'elite');
      const t0 = performance.now();
      let plan;
      try {
        plan = planCampaign(input);
      } catch (error) {
        skipped.push(`${label} (not planned: ${(error as Error).message})`);
        continue;
      }
      const rows = plan.alternatives;
      const t1 = performance.now();
      const found = rows.map((row) => runStrike({ request, row, tries: CAMPAIGN.lastStrike.tries }));
      const bar = strikeBar(
        rows,
        found.map((f) => f.shown),
        found.map((f) => f.struck),
      );
      const t2 = performance.now();
      const top = rows.reduce((a, b) => (b.totalDamage > a.totalDamage ? b : a));
      const free = Array.from(
        { length: seeds },
        (_, at) => runStrike({ request, row: top, tries, free: { seed: at + 1 } }).struck,
      );
      const t3 = performance.now();
      const at = rows.findIndex((r) => r.pick === 'all-in');
      if (at < 0) {
        skipped.push(`${label} (no All in stop)`);
        continue;
      }
      // As the bar shows it: re-arranged when the bar kept that, else the march as Tight raises it.
      const onBar = bar.find((r) => r.pick === 'all-in');
      const allIn = onBar?.struck ? onBar : found[at]!.shown;
      const max = free.reduce((a, b) => (b.totalDamage > a.totalDamage ? b : a));
      const struck = { ...plan, alternatives: bar };
      done.push({
        label: label.replace(/^pyrrhic-my-account-(.*)\.json$/, 'owner $1'),
        shown: withMaxDamage(struck, free).alternatives.some((r) => r.pick === 'max-damage'),
        allIn: [campaign(request, allIn), march(request, allIn)],
        max: [campaign(request, max), march(request, max)],
        ms: [t1 - t0, t2 - t1, t3 - t2],
      });
    }

    const out = new Report('404-max-damage-vs-all-in');
    const mean = (l: number[]): number => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
    const median = (l: number[]): number => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)] ?? 0;
    const pct = (now: number, was: number): number | null => (was > 0 ? (now / was - 1) * 100 : null);
    const f = (x: number | null): string =>
      x === null ? '–' : `${x > 0.005 ? '+' : ''}${Math.abs(x) < 0.005 ? '0.00' : x.toFixed(2)}`;
    out.add('# 404 — Max damage against All in\n');
    out.add(
      `${done.length} armies over four marches${skipped.length ? `; left out: ${skipped.join('; ')}` : ''}. Percent of Max damage against All in, worst opening; a cost below 0 is cheaper with Max damage. Max damage is left off the bar (under 1 % over the hardest stop) on ${done.filter((d) => !d.shown).length}.\n`,
    );
    ['Whole campaign (four marches)', 'First march'].forEach((title, k) => {
      out.add(`\n## ${title}\n`);
      out.add(
        '| figure | armies | Max higher / same / lower | mean | median | least | most |\n|---|---|---|---|---|---|---|',
      );
      NAMES.forEach((name, i) => {
        const l = done.flatMap((d) => {
          const p = pct(d.max[k]![i]!, d.allIn[k]![i]!);
          return p === null ? [] : [p];
        });
        const up = l.filter((x) => x > 0.005).length;
        const down = l.filter((x) => x < -0.005).length;
        out.add(
          `| ${name} | ${l.length} | ${up} / ${l.length - up - down} / ${down} | ${f(mean(l))} | ${f(median(l))} | ${f(Math.min(...l))} | ${f(Math.max(...l))} |`,
        );
      });
    });

    out.add('\n## Army by army, whole campaign\n');
    out.add(`| army | ${NAMES.join(' | ')} |\n|---|${NAMES.map(() => '---').join('|')}|`);
    for (const d of done)
      out.add(`| ${d.label} | ${NAMES.map((_, i) => f(pct(d.max[0][i]!, d.allIn[0][i]!))).join(' | ')} |`);

    out.add('\n## Computation, one thread, seconds an army\n');
    out.add('| step | mean | median | most |\n|---|---|---|---|');
    ['plan', 'last-strike pass, all stops', 'Max damage (added)'].forEach((name, i) => {
      const l = done.map((d) => d.ms[i]! / 1000);
      out.add(`| ${name} | ${mean(l).toFixed(2)} | ${median(l).toFixed(2)} | ${Math.max(...l).toFixed(2)} |`);
    });
    const share = done.map((d) => (d.ms[2] / (d.ms[0] + d.ms[1])) * 100);
    out.add(
      `\nMax damage adds ${mean(share).toFixed(0)} % to the one-thread work of a Generate on average (median ${median(share).toFixed(0)} %, most ${Math.max(...share).toFixed(0)} %).`,
    );
    out.save();
  }, 3_600_000);
});
