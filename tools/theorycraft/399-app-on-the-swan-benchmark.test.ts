/**
 * 399 — the app's own Generate on the 15 accounts of TotalStack's benchmark: every stop of the bar with the last-strike
 * pass, against the march shown without it and against Swan Song's army.
 *
 * `THEORY=1 pnpm vitest run tools/theorycraft/399-app-on-the-swan-benchmark.test.ts`
 */
import { describe, it } from 'vitest';

import { CAMPAIGN } from '../../src/config';
import { planCampaign, withMethod } from '../../src/engine';
import { strikeBar } from '../../src/engine/lastStrike';
import { priceCounts, type CampaignPlan } from '../../src/engine/plan';
import { rate, type Bill } from '../../src/engine/rating';
import type { StackRequest } from '../../src/engine/types';
import { runStrike } from '../../src/worker/jobs';
import { ACCOUNTS } from './384-swan-song.data';
import { Report } from './harness';
import { find, pairs, requestOf } from './swan-climb';

const COSTS = ['silver', 'gold', 'hired', 'dragonCoins', 'seconds'] as const;

describe.skipIf(!process.env.THEORY)('399 the app on the swan benchmark', () => {
  it('generates each account', () => {
    const out = new Report('399-app-on-the-swan-benchmark');
    out.add('# 399 — Generate on TotalStack’s 15 benchmark accounts\n');
    out.add(
      'One march each, in our engine, worst opening. Percent; Swan Song is their army for the account.\n',
    );
    for (const horizon of [1, 4]) {
      out.add(`\n## Planned over ${horizon} march${horizon > 1 ? 'es' : ''}\n`);
      out.add(
        '| account | stops | pass: least / most damage gained | worse or dearer | hardest stop vs Swan, before | after | its silver | gold | mercs lost | coins | best rating vs Swan |\n|---|---|---|---|---|---|---|---|---|---|---|',
      );
      let stops = 0;
      let better = 0;
      let bad = 0;
      let wins = 0;
      let planned = 0;
      const all: number[] = [];
      for (const account of ACCOUNTS) {
        const request: StackRequest = withMethod(requestOf(account), 'elite');
        const bill = (counts: Record<string, number>): Bill => {
          const m = priceCounts(request, counts);
          return {
            damage: m.damage,
            silver: m.silver,
            gold: m.gold,
            hired: m.mercLost,
            dragonCoins: m.dragonCoins,
            seconds: m.seconds,
          };
        };
        const swan = bill(Object.fromEntries(pairs(account.army).map(([name, k]) => [find(name).id, k])));
        let plan: CampaignPlan;
        try {
          plan = planCampaign({
            request,
            marchTarget: horizon,
            ...CAMPAIGN.planFixes,
            putBack: CAMPAIGN.putBack,
          });
        } catch (error) {
          out.add(`| ${account.name} | — ${(error as Error).message.slice(0, 70)} | | | | | | | | | |`);
          continue;
        }
        planned += 1;
        const rows = plan.alternatives;
        const found = rows.map((row) => runStrike({ request, row, tries: CAMPAIGN.lastStrike.tries }));
        const bar = strikeBar(
          rows,
          found.map((f) => f.shown),
          found.map((f) => f.struck),
        );
        const gains: number[] = [];
        let wrong = 0;
        for (const row of bar) {
          const was = bill(found[rows.findIndex((r) => r.pick === row.pick)]!.shown.counts);
          const now = row.struck ? bill(row.counts) : was;
          const gain = (now.damage / was.damage - 1) * 100;
          gains.push(gain);
          if (gain < 0 || COSTS.some((c) => now[c]! > was[c]!)) wrong += 1;
        }
        stops += bar.length;
        better += gains.filter((g) => g > 0.001).length;
        bad += wrong;
        all.push(...gains);
        const hardest = (list: Bill[]): Bill => list.reduce((a, b) => (b.damage > a.damage ? b : a));
        const before = hardest(found.map((f) => bill(f.shown.counts)));
        const shown = bar.map((row) =>
          bill(row.struck ? row.counts : found[rows.findIndex((r) => r.pick === row.pick)]!.shown.counts),
        );
        const after = hardest(shown);
        if (after.damage >= swan.damage) wins += 1;
        const pct = (a = 0, b = 0): string => (b ? ((a / b - 1) * 100).toFixed(1) : a ? `+${a}` : '—');
        const best = Math.max(...shown.map((s) => rate(swan, s, CAMPAIGN.markerRates)));
        out.add(
          `| ${account.name} | ${bar.length} | ${Math.min(...gains).toFixed(2)} / ${Math.max(...gains).toFixed(2)} | ${wrong} | ${pct(before.damage, swan.damage)} | ${pct(after.damage, swan.damage)} | ${pct(after.silver, swan.silver)} | ${pct(after.gold, swan.gold)} | ${pct(after.hired, swan.hired)} | ${pct(after.dragonCoins, swan.dragonCoins)} | ${best.toFixed(1)} |`,
        );
      }
      out.add(
        `\n${planned} of ${ACCOUNTS.length} accounts planned, ${stops} stops: ${better} better, ${bad} worse or dearer, mean gain ${(all.reduce((a, b) => a + b, 0) / all.length).toFixed(2)} %. The hardest stop hits at least as hard as Swan Song on ${wins}.`,
      );
    }
    out.save();
  }, 3_600_000);
});
