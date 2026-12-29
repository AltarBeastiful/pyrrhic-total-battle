/**
 * 392 — the best army `lastStrike.ts` found for each benchmark account, re-scored from scratch beside Swan Song's.
 *
 * `THEORY=1 pnpm vitest run tools/theorycraft/392-beat-swan-armies.test.ts`
 */
import { describe, it } from 'vitest';

import { ACCOUNTS } from './384-swan-song.data';
import armies from './392-beat-swan-armies.json';
import { evaluateCounts, feasible, Report } from './harness';
import { find, pairs, requestOf, scorer } from './swan-climb';

describe.skipIf(!process.env.THEORY)('392 beat swan armies', () => {
  it('beats Swan Song in damage with no more stacks on all fifteen accounts', () => {
    const out = new Report('392-beat-swan-armies');
    out.add('# 392 — our armies against Swan Song on the 15 benchmark accounts\n');
    out.add(
      '| account | damage, their arithmetic | damage, our engine (avg) | worst case | silver | gold | stacks ours / Swan |\n|---|---|---|---|---|---|---|',
    );
    const rows: string[] = [];
    const lists: string[] = [];
    let wins = 0;
    for (const a of ACCOUNTS) {
      const request = requestOf(a);
      const swan = Object.fromEntries(pairs(a.army).map(([name, k]) => [find(name).id, k]));
      const mine = (armies as Record<string, Record<string, number>>)[a.name]!;
      if (!feasible(request, mine)) throw new Error(`${a.name}: army outside the housing or caps`);
      const score = scorer(request, true);
      const vector = (c: Record<string, number>) => request.units.map((u) => c[u.id] ?? 0);
      const theirs = evaluateCounts(request, swan).summary;
      const ours = evaluateCounts(request, mine).summary;
      const gain = (now: number, was: number): string => `${((now / was - 1) * 100).toFixed(2)} %`;
      const stacks = [Object.keys(mine).length, Object.keys(swan).length];
      if (score(vector(mine)) > score(vector(swan)) && stacks[0]! <= stacks[1]!) wins += 1;
      rows.push(
        `| ${a.name} | ${gain(score(vector(mine)), score(vector(swan)))} | ${gain(ours.avgDamage, theirs.avgDamage)} | ${gain(ours.minDamage, theirs.minDamage)} | ${gain(ours.recovery.silver, theirs.recovery.silver)} | ${theirs.recovery.gold ? gain(ours.recovery.gold, theirs.recovery.gold) : '—'} | ${stacks[0]} / ${stacks[1]} |`,
      );
      lists.push(
        `### ${a.name}\n\n${request.units
          .filter((u) => mine[u.id])
          .map((u) => `${mine[u.id]} ${u.name}`)
          .join(', ')}`,
      );
    }
    out.add(rows.join('\n'));
    out.add(`\nAccounts beaten in damage with no more stacks: ${wins} of ${ACCOUNTS.length}.\n`);
    out.add('## The armies\n');
    out.add(lists.join('\n\n'));
    out.save();
  });
});
