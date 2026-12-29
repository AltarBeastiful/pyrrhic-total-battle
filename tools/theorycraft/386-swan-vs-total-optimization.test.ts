/**
 * 386 — the benchmark accounts again, with our search in the mode that matched TotalStack's Total Optimization in 0014
 * (M's Preservation + damage trades), all scored in TotalStack's fitted arithmetic.
 *
 * `THEORY=1 pnpm vitest run tools/theorycraft/386-swan-vs-total-optimization.test.ts`
 */
import { describe, it } from 'vitest';

import { searchPriority } from '../../src/engine/search';
import { ACCOUNTS } from './384-swan-song.data';
import { countsOf, Report, withMethod } from './harness';
import { requestOf, scorer } from './swan-climb';

describe.skipIf(!process.env.THEORY)('386 against total optimization', () => {
  it('searches with trades', () => {
    const out = new Report('386-swan-vs-total-optimization');
    out.add("# 386 — our M's Preservation + damage trades search, in TotalStack's arithmetic (millions)\n");
    out.add(
      '| account | their Swan Song | their Total Optimization | our search (trades) | over their TO | Swan over ours |\n|---|---|---|---|---|---|',
    );
    for (const a of ACCOUNTS) {
      const request = withMethod(requestOf(a), 'msRelaxed');
      const search = searchPriority({ request, objective: 'avgDamage', budgetMs: 10_000, seed: 1 });
      const counts = countsOf(search.result);
      const value = scorer(request, true)(request.units.map((u) => counts[u.id] ?? 0));
      const m = (v: number): string => (v / 1e6).toFixed(1);
      const pct = (x: number, y: number): string => `${((x / y - 1) * 100).toFixed(1)} %`;
      out.add(
        `| ${a.name} | ${m(a.ss)} | ${m(a.to)} | ${m(value)} | ${pct(value, a.to)} | ${pct(a.ss, value)} |`,
      );
    }
    out.save();
  }, 600_000);
});
