/**
 * 397 — the last strike as the app runs it: every stop re-arranged (`strikeRow`), the bar's promises kept
 * (`strikeBar`), shown as they are. Compared with the march and the campaign shown
 * before, on every benchmark army.
 *
 * `THEORY=1 pnpm vitest run tools/theorycraft/397-strike-in-the-app.test.ts` (EXTRA=<export.json,…> adds accounts)
 */
import { describe, it } from 'vitest';

import { CAMPAIGN } from '../../src/config';
import { planCampaign, planMarch, withMethod } from '../../src/engine';
import { strikeBar, strikeRow } from '../../src/engine/lastStrike';
import { priceCounts, type PlanTotals } from '../../src/engine/plan';
import { rate, type Bill } from '../../src/engine/rating';
import { positionTrades } from '../../src/ui/sections/march/positions';
import { troopFloor } from '../../src/ui/sections/march/raise';
import { armies } from './396-strike-kernel.test';
import { Report } from './harness';

describe.skipIf(!process.env.THEORY)('397 the strike in the app', () => {
  it('compares what the player sees', () => {
    const tries = Number(process.env.TRIES ?? CAMPAIGN.lastStrike.tries);
    const out = new Report('397-strike-in-the-app');
    out.add(`# 397 — the last strike in the app, ${tries.toLocaleString('en-US')} tries a march\n`);
    out.add(
      'The march shown (Tight) before → after, in percent; the campaign columns are the bar’s own totals.\n',
    );
    out.add(
      '| army | stop | damage | silver | gold | mercs lost | coins | queue | rating | campaign damage | campaign rating | ms |\n|---|---|---|---|---|---|---|---|---|---|---|---|',
    );
    let n = 0,
      up = 0,
      worse = 0,
      reverted = 0,
      dropped = 0,
      dearer = 0;
    const ratings: number[] = [];
    for (const { label, input } of armies()) {
      let plan;
      try {
        plan = planCampaign(input);
      } catch {
        continue;
      }
      const request = withMethod(input.request, 'elite');
      const shownOf = (counts: Record<string, number>) => {
        const plain = planMarch(request, counts).result;
        return troopFloor(plain) === null
          ? counts
          : positionTrades(request, plain, ['tight']).rows[0]!.counts;
      };
      const rows = plan.alternatives;
      const ms: number[] = [];
      const struck = rows.map((row) => {
        const shown = shownOf(row.counts);
        const t0 = performance.now();
        const next = strikeRow(request, row, shown, tries);
        ms.push(performance.now() - t0);
        return next;
      });
      const bar = strikeBar(
        rows,
        struck.map((s) => s.shown),
        struck.map((s) => s.struck),
      );
      rows.forEach((row, at) => {
        const kept = bar.find((r) => r.pick === row.pick);
        if (!kept) dropped += 1;
        const next = kept ?? row;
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
        const totals = (r: PlanTotals): Bill => ({
          damage: r.totalDamage,
          silver: r.silver,
          gold: r.gold,
          hired: r.mercLost,
          dragonCoins: r.dragonCoins,
          seconds: r.seconds,
        });
        const was = bill(shownOf(row.counts));
        const after = next.struck ? next.counts : shownOf(next.counts);
        const now = bill(after);
        const pct = (a: number | undefined, b: number | undefined) =>
          b ? (((a ?? 0) / b - 1) * 100).toFixed(2) : String(a ?? 0);
        const rating = rate(was, now, CAMPAIGN.markerRates);
        ratings.push(rating);
        n += 1;
        if (rating > 0.001) up += 1;
        if (rating < -1e-9 || now.damage < was.damage) worse += 1;
        if ((['silver', 'gold', 'hired', 'dragonCoins', 'seconds'] as const).some((c) => now[c]! > was[c]!))
          dearer += 1;
        const back = next.counts === row.counts && struck[at]!.struck.struck === true && kept !== undefined;
        if (back) reverted += 1;
        out.add(
          `| ${label} | ${row.pick}${kept ? (back ? ' (kept as it was)' : '') : ' (left out)'} | ${pct(now.damage, was.damage)} | ${pct(now.silver, was.silver)} | ${pct(now.gold, was.gold)} | ${pct(now.hired, was.hired)} | ${pct(now.dragonCoins, was.dragonCoins)} | ${pct(now.seconds, was.seconds)} | ${rating.toFixed(2)} | ${pct(next.totalDamage, struck[at]!.shown.totalDamage)} | ${rate(totals(struck[at]!.shown), totals(next), CAMPAIGN.markerRates).toFixed(2)} | ${ms[at]!.toFixed(0)} |`,
        );
      });
    }
    const sorted = [...ratings].sort((a, b) => a - b);
    out.add(
      `\n${n} stops: ${up} rate better, ${worse} worse in rating or damage, ${dearer} dearer in some cost, ${reverted} kept as they were to hold the bar's promises, ${dropped} left out. Rating: median ${sorted[Math.floor(n / 2)]!.toFixed(2)}, mean ${(ratings.reduce((a, b) => a + b, 0) / n).toFixed(2)}.`,
    );
    out.save();
  }, 3_600_000);
});
