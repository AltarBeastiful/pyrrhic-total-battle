/**
 * 385 — experiment 384's free climb over the counts on the owner's account (export of 2026-09-17, the bonuses of
 * scenario C), one march, against our priority search. Single-march figures: the climb knows nothing of the hired stock
 * that later marches need.
 *
 * `THEORY=1 pnpm vitest run tools/theorycraft/385-swan-climb-owner.test.ts`
 */
import { describe, it } from 'vitest';

import { searchPriority } from '../../src/engine/search';
import { climb } from './swan-climb';
import { countsOf, evaluateCounts, EXPORT_2026_09_17, loadOwner, Report, scenarioC } from './harness';

describe.skipIf(!process.env.THEORY)('385 climb on the owner', () => {
  it('climbs from our search', () => {
    const out = new Report('385-swan-climb-owner');
    out.add('# 385 — free climb over the counts, owner account, one march\n');
    out.add(
      '| army | march | min | avg | max | silver | gold | stacks | hired fielded |\n|---|---|---|---|---|---|---|---|---|',
    );
    const owner = loadOwner(EXPORT_2026_09_17);
    for (const [name, base] of [
      ['all types', owner.twelve],
      ['his march types', owner.eight],
    ] as const) {
      const request = scenarioC(base);
      const search = searchPriority({ request, objective: 'avgDamage', budgetMs: 20_000, seed: 1 });
      const start = countsOf(search.result);
      const best = [11, 12, 13]
        .map((seed) => climb(request, start, false, 10_000, seed))
        .sort((a, b) => b.value - a.value)[0]!;
      for (const [label, counts] of [
        ['priority search', start],
        ['free climb', best.counts],
      ] as const) {
        const { summary } = evaluateCounts(request, counts);
        const hired = request.units
          .filter((u) => u.kind === 'mercenary')
          .reduce((sum, u) => sum + (counts[u.id] ?? 0), 0);
        out.add(
          `| ${name} | ${label} | ${summary.minDamage} | ${summary.avgDamage} | ${summary.maxDamage} | ${summary.recovery.silver} | ${summary.recovery.gold} | ${summary.stackCount} | ${hired} |`,
        );
      }
    }
    out.save();
  }, 300_000);
});
