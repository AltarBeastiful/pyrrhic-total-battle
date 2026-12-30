/**
 * 402 — does a bigger computation budget buy better marches, on every benchmark army and every criterion? Three
 * budgets are scaled apart: the plan's own search, the last-strike pass, and the "Max damage" search.
 *
 * `THEORY=1 SHARD=0/8 EXTRA=<export.json,…> pnpm vitest run tools/theorycraft/402-budget-scale.test.ts` for each shard
 * (each writes `$PARTS/402-<shard>.json`), then `THEORY=1 MERGE=1` to write the tables.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';

import { CAMPAIGN } from '../../src/config';
import { planCampaign, withMethod } from '../../src/engine';
import { strikeBar } from '../../src/engine/lastStrike';
import { priceCounts, type PlanMarch, type PlanRow, type PlanTotals } from '../../src/engine/plan';
import { rate, saved, type Bill } from '../../src/engine/rating';
import { runStrike } from '../../src/worker/jobs';
import { ACCOUNTS } from './384-swan-song.data';
import { armies } from './396-strike-kernel.test';
import { Report } from './harness';
import { find, pairs, requestOf } from './swan-climb';

const PASS = [0.25, 1, 4, 16, 64];
const FREE = [0.25, 1, 4, 16];
/** The plan's counted limits, ×4; the number of mercenary types its grid crosses is left alone. */
const PLAN = { climbSeeds: 32, climbRounds: 128, sweepRounds: 64 };
const COSTS = ['silver', 'gold', 'hired', 'dragonCoins', 'seconds'] as const;

/** One stop, or one Max damage march, at one budget: its campaign, and its first march. */
interface Cell {
  scale: number;
  pick: string;
  campaign: Bill;
  march: Bill;
}
interface Army {
  label: string;
  swan: Bill | null;
  plan: Cell[];
  pass: Cell[];
  free: Cell[];
  ms: { plan: number[]; pass: number[]; free: number[] };
}

const totals = (r: PlanTotals): Bill => ({
  damage: r.totalDamage,
  silver: r.silver,
  gold: r.gold,
  hired: r.mercLost,
  dragonCoins: r.dragonCoins,
  seconds: r.seconds,
});
const one = (m: PlanMarch): Bill => ({
  damage: m.damage,
  silver: m.silver,
  gold: m.gold,
  hired: m.mercLost,
  dragonCoins: m.dragonCoins,
  seconds: m.seconds,
});

describe.skipIf(!process.env.THEORY)('402 the budget, scaled', () => {
  const parts = process.env.PARTS ?? '/tmp';

  it.skipIf(Boolean(process.env.MERGE))(
    'searches one shard',
    () => {
      const [shard, of] = (process.env.SHARD ?? '0/1').split('/').map(Number) as [number, number];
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
      const done: Army[] = [];
      const failed: string[] = [];
      all.forEach(({ label, input, army }, at) => {
        if (at % of !== shard) return;
        const request = withMethod(input.request, 'elite');
        const cell = (scale: number, row: PlanRow): Cell => ({
          scale,
          pick: row.pick ?? '?',
          campaign: totals(row),
          march: one(priceCounts(request, row.counts)),
        });
        const timed = <T>(list: number[], run: () => T): T => {
          const t0 = performance.now();
          const got = run();
          list.push(performance.now() - t0);
          return got;
        };
        const ms: Army['ms'] = { plan: [], pass: [], free: [] };
        let rows: PlanRow[];
        let wide: PlanRow[];
        try {
          rows = timed(ms.plan, () => planCampaign(input)).alternatives;
          wide = timed(ms.plan, () => planCampaign({ ...input, limits: PLAN })).alternatives;
        } catch (error) {
          failed.push(`${label}: ${(error as Error).message}`);
          return;
        }
        const pass = PASS.flatMap((scale) => {
          const tries = CAMPAIGN.lastStrike.tries * scale;
          const found = timed(ms.pass, () => rows.map((row) => runStrike({ request, row, tries })));
          const bar = strikeBar(
            rows,
            found.map((f) => f.shown),
            found.map((f) => f.struck),
          );
          return bar.map((row) =>
            cell(scale, row.struck ? row : found[rows.findIndex((r) => r.pick === row.pick)]!.shown),
          );
        });
        const top = rows.reduce((a, b) => (b.totalDamage > a.totalDamage ? b : a));
        const { tries, seeds } = CAMPAIGN.lastStrike.maxDamage;
        const free = FREE.map((scale) => {
          const found = timed(ms.free, () =>
            Array.from(
              { length: seeds },
              (_, seed) =>
                runStrike({ request, row: top, tries: tries * scale, free: { seed: seed + 1 } }).struck,
            ),
          );
          return cell(scale, { ...found.reduce((a, b) => (b.totalDamage > a.totalDamage ? b : a)) });
        });
        done.push({
          label,
          swan: army && one(priceCounts(request, army)),
          plan: [...rows.map((r) => cell(1, r)), ...wide.map((r) => cell(4, r))],
          pass,
          free: free.map((c) => ({ ...c, pick: 'max-damage' })),
          ms,
        });
        writeFileSync(`${parts}/402-${shard}.json`, JSON.stringify({ done, failed }));
      });
    },
    3_600_000,
  );

  it.skipIf(!process.env.MERGE)('writes the tables', () => {
    const read = readdirSync(parts)
      .filter((f) => /^402-\d+\.json$/.test(f))
      .map((f) => JSON.parse(readFileSync(`${parts}/${f}`, 'utf8')) as { done: Army[]; failed: string[] });
    const done = read.flatMap((r) => r.done);
    const failed = read.flatMap((r) => r.failed);
    const out = new Report('402-budget-scale');
    const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
    const median = (list: number[]): number =>
      [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
    const f = (x: number): string => (Object.is(Number(x.toFixed(2)), -0) ? '0.00' : x.toFixed(2));
    out.add('# 402 — the computation budget, scaled\n');
    out.add(
      `${done.length} armies planned over four marches: ${done.filter((a) => a.swan).length} of TotalStack’s, ${done.filter((a) => !a.swan).length} of ours${failed.length ? `; ${failed.length} not planned (${failed.join('; ')})` : ''}. Whole campaigns, worst opening, in percent against the same stop at today’s budget (×1), a mean over the stops present at both; a cost below 0 is cheaper. The rating is the app’s own. Times are one thread, several runs side by side.\n`,
    );
    const table = (name: 'plan' | 'pass' | 'free', scales: number[], what: string): void => {
      out.add(`\n## ${what}\n`);
      out.add(
        '| budget | stops | better / same / worse rated | armies with a worse stop | stops gone / new | damage | least / most | silver | gold | mercs lost | coins | queue | rating mean | median | s an army |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
      );
      scales.forEach((scale, at) => {
        const ratings: number[] = [];
        const damage: number[] = [];
        const costs = COSTS.map(() => [] as number[]);
        let gone = 0;
        let fresh = 0;
        let hurt = 0;
        for (const army of done) {
          const was = army[name].filter((c) => c.scale === 1);
          const now = army[name].filter((c) => c.scale === scale);
          fresh += now.filter((c) => !was.some((w) => w.pick === c.pick)).length;
          let bad = false;
          for (const w of was) {
            const n = now.find((c) => c.pick === w.pick);
            if (!n) {
              gone += 1;
              continue;
            }
            const rating = rate(w.campaign, n.campaign, CAMPAIGN.markerRates);
            if (rating < -0.005) bad = true;
            ratings.push(rating);
            damage.push((n.campaign.damage / w.campaign.damage - 1) * 100);
            COSTS.forEach((c, i) => {
              if (w.campaign[c]) costs[i]!.push(-saved(w.campaign[c], n.campaign[c] ?? 0));
            });
          }
          if (bad) hurt += 1;
        }
        const better = ratings.filter((r) => r > 0.005).length;
        const worse = ratings.filter((r) => r < -0.005).length;
        out.add(
          `| ×${scale} | ${ratings.length} | ${better} / ${ratings.length - better - worse} / ${worse} | ${hurt} | ${gone} / ${fresh} | ${f(mean(damage))} | ${f(Math.min(...damage))} / ${f(Math.max(...damage))} | ${costs.map((c) => f(mean(c))).join(' | ')} | ${f(mean(ratings))} | ${f(median(ratings))} | ${(mean(done.map((a) => a.ms[name][at]!)) / 1000).toFixed(2)} |`,
        );
      });
    };
    table('plan', [1, 4], 'The plan’s own search (before the last-strike pass)');
    table('pass', PASS, 'The last-strike pass, on every normal stop');
    table('free', FREE, 'The Max damage search');

    out.add('\n## Against Swan Song’s army, first march, TotalStack’s accounts\n');
    out.add(
      '| stop | budget | ahead on damage | damage mean | least / most | silver | gold | mercs lost | coins | queue |\n|---|---|---|---|---|---|---|---|---|---|',
    );
    const theirs = done.filter((a) => a.swan);
    for (const [name, scales] of [
      ['pass', PASS],
      ['free', FREE],
    ] as const)
      for (const scale of scales) {
        const got = theirs.map((a) => ({
          swan: a.swan!,
          ours: a[name]
            .filter((c) => c.scale === scale)
            .map((c) => c.march)
            .reduce((x, y) => (y.damage > x.damage ? y : x)),
        }));
        const damage = got.map((g) => (g.ours.damage / g.swan.damage - 1) * 100);
        const cost = COSTS.map((c) =>
          median(got.filter((g) => g.swan[c]).map((g) => -saved(g.swan[c]!, g.ours[c] ?? 0))),
        );
        out.add(
          `| ${name === 'pass' ? 'hardest normal' : 'Max damage'} | ×${scale} | ${damage.filter((d) => d > 0).length} of ${got.length} | ${f(mean(damage))} | ${f(Math.min(...damage))} / ${f(Math.max(...damage))} | ${cost.map(f).join(' | ')} |`,
        );
      }
    out.add('\nCosts in this table are medians, over the accounts where Swan Song’s army has that cost.');

    out.add('\n## Army by army: campaign damage · rating against today’s budget\n');
    const heads = [...PASS.filter((s) => s > 1), ...FREE.filter((s) => s > 1)];
    out.add(
      `| army | ${PASS.filter((s) => s > 1)
        .map((s) => `normal ×${s}`)
        .join(' | ')} | ${FREE.filter((s) => s > 1)
        .map((s) => `Max ×${s}`)
        .join(' | ')} |\n|---|${heads.map(() => '---|').join('')}`,
    );
    for (const army of done) {
      const cells = (['pass', 'free'] as const).flatMap((name) =>
        (name === 'pass' ? PASS : FREE)
          .filter((s) => s > 1)
          .map((scale) => {
            const both = army[name]
              .filter((c) => c.scale === 1)
              .flatMap((w) => {
                const n = army[name].find((c) => c.scale === scale && c.pick === w.pick);
                return n ? [{ w: w.campaign, n: n.campaign }] : [];
              });
            return `${f(mean(both.map((b) => (b.n.damage / b.w.damage - 1) * 100)))} · ${f(mean(both.map((b) => rate(b.w, b.n, CAMPAIGN.markerRates))))}`;
          }),
      );
      out.add(
        `| ${army.label.replace(/^pyrrhic-my-account-(.*)\.json$/, 'owner $1')} | ${cells.join(' | ')} |`,
      );
    }
    out.save();
  });
});
