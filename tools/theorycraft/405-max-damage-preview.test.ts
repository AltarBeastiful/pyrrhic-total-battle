/**
 * 405 — Max damage behind a button: how close does a very short search come to the full one (the preview), and
 * does starting from the bar's re-arranged hardest stop do as well as starting from the plan's?
 *
 * `THEORY=1 EXTRA=<export.json,…> pnpm vitest run tools/theorycraft/405-max-damage-preview.test.ts -t 405`
 */
import { describe, it } from 'vitest';

import { CAMPAIGN } from '../../src/config';
import { planCampaign, withMethod } from '../../src/engine';
import { strikeBar, withBar } from '../../src/engine/lastStrike';
import { priceCounts, type PlanRow } from '../../src/engine/plan';
import { runStrike } from '../../src/worker/jobs';
import { ACCOUNTS } from './384-swan-song.data';
import { armies } from './396-strike-kernel.test';
import { Report } from './harness';
import { requestOf } from './swan-climb';

const QUICK = [25_000, 50_000, 100_000, 200_000];

describe.skipIf(!process.env.THEORY)('405 the Max damage preview', () => {
  it('measures', () => {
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
    interface Got {
      gain: number;
      march: number;
      silver: number;
    }
    const done: { label: string; full: [Got, Got]; quick: (Got & { ms: number })[] }[] = [];
    for (const { label, input } of all) {
      const request = withMethod(input.request, 'elite');
      let plan;
      try {
        plan = planCampaign(input);
      } catch {
        continue;
      }
      const rows = plan.alternatives;
      const found = rows.map((row) => runStrike({ request, row, tries: CAMPAIGN.lastStrike.tries }));
      const bar = withBar(
        plan,
        strikeBar(
          rows,
          found.map((f) => f.shown),
          found.map((f) => f.struck),
        ),
      ).alternatives;
      const hardest = (list: PlanRow[]): PlanRow =>
        list.reduce((a, b) => (b.totalDamage > a.totalDamage ? b : a));
      const top = hardest(bar);
      const was = priceCounts(request, top.counts);
      const got = (row: PlanRow): Got => {
        const m = priceCounts(request, row.counts);
        return {
          gain: (row.totalDamage / top.totalDamage - 1) * 100,
          march: (m.damage / was.damage - 1) * 100,
          silver: (m.silver / was.silver - 1) * 100,
        };
      };
      const free = (row: PlanRow, count: number, budget: number): PlanRow =>
        hardest(
          Array.from(
            { length: count },
            (_, at) => runStrike({ request, row, tries: budget, free: { seed: at + 1 } }).struck,
          ),
        );
      const quick = QUICK.map((budget) => {
        const t0 = performance.now();
        const row = free(top, 1, budget);
        return { ...got(row), ms: performance.now() - t0 };
      });
      done.push({
        label,
        full: [got(free(hardest(rows), seeds, tries)), got(free(top, seeds, tries))],
        quick,
      });
    }

    const out = new Report('405-max-damage-preview');
    const mean = (l: number[]): number => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
    const median = (l: number[]): number => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)] ?? 0;
    const f = (x: number): string => x.toFixed(2);
    out.add('# 405 — Max damage behind a button\n');
    out.add(
      `${done.length} armies. Gains are over the hardest stop of the bar as shown, campaign damage, worst opening, percent.\n`,
    );
    out.add('## Where the full search starts\n');
    out.add('| start | gain mean | median | armies at 1 % or more |\n|---|---|---|---|');
    ['the plan’s hardest stop (today)', 'the bar’s hardest stop, re-arranged'].forEach((name, i) => {
      const l = done.map((d) => d.full[i]!.gain);
      out.add(`| ${name} | ${f(mean(l))} | ${f(median(l))} | ${l.filter((x) => x >= 1).length} |`);
    });
    out.add('\n## One short search as the preview, against the full one from the same start\n');
    out.add('Short of: full gain − preview gain, in points. Silver: how far apart the march’s silver is.\n');
    out.add(
      '| tries | preview over the full | short of, median | mean | most | says under 1 %, full is over | silver apart, median | ms median | most |\n|---|---|---|---|---|---|---|---|---|',
    );
    QUICK.forEach((budget, i) => {
      const short = done.map((d) => d.full[1].gain - d.quick[i]!.gain);
      const missed = done.filter((d) => d.quick[i]!.gain < 1 && d.full[1].gain >= 1).length;
      const silver = done.map((d) => Math.abs(d.full[1].silver - d.quick[i]!.silver));
      const ms = done.map((d) => d.quick[i]!.ms);
      out.add(
        `| ${budget} | ${short.filter((x) => x < -0.005).length} | ${f(median(short))} | ${f(mean(short))} | ${f(Math.max(...short))} | ${missed} | ${f(median(silver))} | ${median(ms).toFixed(0)} | ${Math.max(...ms).toFixed(0)} |`,
      );
    });
    out.add('\n## Army by army\n');
    out.add(
      `| army | full from plan | full from bar | ${QUICK.map((q) => `preview ${q}`).join(' | ')} |\n|---|---|---|${QUICK.map(() => '---|').join('')}`,
    );
    for (const d of done)
      out.add(
        `| ${d.label.replace(/^pyrrhic-my-account-(.*)\.json$/, 'owner $1')} | ${f(d.full[0].gain)} | ${f(d.full[1].gain)} | ${d.quick.map((q) => f(q.gain)).join(' | ')} |`,
      );
    out.save();
  }, 3_600_000);
});
