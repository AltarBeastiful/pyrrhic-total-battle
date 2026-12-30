/**
 * 390 — our count-level optimizer against Swan Song on the 15 accounts of TotalStack's benchmark, in their arithmetic.
 *
 * `THEORY=1 pnpm vitest run tools/theorycraft/390-beat-swan.test.ts` (MS = budget an account, MARGIN = stacks under Swan)
 */
import { readFileSync } from 'node:fs';
import { describe, it } from 'vitest';

import { ACCOUNTS } from './384-swan-song.data';
import { optimise } from './lastStrike';
import { find, pairs, requestOf, scorer } from './swan-climb';

/** The best army an earlier run printed for this account (FROM = its log files). */
function earlier(name: string, limit: number): Record<string, number> | undefined {
  let best: [number, Record<string, number>] | undefined;
  for (const file of (process.env.FROM ?? '').split(',').filter(Boolean))
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const m = /ARMY ([^|]+)\|([^|]+)\|(.*)$/.exec(line);
      if (!m || m[1] !== name || (best && Number(m[2]) <= best[0])) continue;
      const army = JSON.parse(m[3]!) as Record<string, number>;
      if (Object.keys(army).length <= limit) best = [Number(m[2]), army];
    }
  return best?.[1];
}

describe.skipIf(!process.env.THEORY)('390 beat swan', () => {
  it('builds our army for each account and sets it beside theirs', () => {
    const ms = Number(process.env.MS ?? 1000);
    const under = Number(process.env.MARGIN ?? 0);
    let wins = 0;
    for (const a of ACCOUNTS.filter((_, k) => !process.env.AT || Number(process.env.AT) === k)) {
      const request = requestOf(a);
      const theirs = Object.fromEntries(pairs(a.army).map(([name, k]) => [find(name).id, k]));
      const score = scorer(request, true);
      const swan = score(request.units.map((u) => theirs[u.id] ?? 0));
      const limit = Object.keys(theirs).length - under;
      const mine = optimise(request, {
        ms,
        seed: Number(process.env.SEED ?? 1),
        maxStacks: limit,
        theirs: true,
        start: earlier(a.name, limit),
      });
      const check = score(request.units.map((u) => mine.counts[u.id] ?? 0));
      if (Math.abs(check / mine.value - 1) > 1e-9) throw new Error(`${a.name}: scorers disagree`);
      const gain = (check / swan - 1) * 100;
      if (process.env.ARMY) console.log(`ARMY ${a.name}|${gain}|${JSON.stringify(mine.counts)}`);
      if (gain > 0) wins += 1;
      console.log(
        `${a.name.padEnd(20)} ${gain.toFixed(2).padStart(7)} %  stacks ${mine.stacks}/${Object.keys(theirs).length}  ${(mine.ms / 1000).toFixed(2)} s  ${(mine.tries / 1000).toFixed(0)}k`,
      );
    }
    console.log(`wins ${wins}/${ACCOUNTS.length}`);
  }, 600_000);
});
