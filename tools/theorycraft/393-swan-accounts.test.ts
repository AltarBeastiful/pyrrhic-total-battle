/**
 * 393 — the benchmark accounts as the flat numbers `kernel/swan/lastStrike.ts` reads, for `393-swan-run.mjs`.
 *
 * `THEORY=1 OUT=<file> pnpm vitest run tools/theorycraft/393-swan-accounts.test.ts`
 */
import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';

import { effectiveUnit, hitDamage, strengthPercent } from '../../src/engine/units';
import { ACCOUNTS } from './384-swan-song.data';
import { find, pairs, requestOf, scorer } from './swan-climb';

describe.skipIf(!process.env.THEORY || !process.env.OUT)('393 swan accounts', () => {
  it('writes the accounts', () => {
    const accounts = ACCOUNTS.map((a) => {
      const request = requestOf(a);
      const swan = Object.fromEntries(pairs(a.army).map(([name, k]) => [find(name).id, k]));
      return {
        name: a.name,
        squads: Object.values(request.enemy).reduce((s, v) => s + v, 0),
        budget: [request.housing.leadership, request.housing.dominance, request.housing.authority],
        stacks: Object.keys(swan).length,
        swan: scorer(request, true)(request.units.map((u) => swan[u.id] ?? 0)),
        units: request.units.map((u) => {
          const e = effectiveUnit(u, request.totals, request.enemy, request.activeEvents);
          return {
            id: u.id,
            hp: e.hpPerUnit,
            key: u.strength * (100 + strengthPercent(u, request.totals) + a.epic),
            hit: (hitDamage(e, 1_000_000).damage / 1_000_000) * (1 + e.doubleDamageChance / 100),
            cost: u.cost,
            cap: request.caps[u.id] ?? 1e18,
            pool: ['leadership', 'dominance', 'authority'].indexOf(u.pool),
          };
        }),
      };
    });
    writeFileSync(process.env.OUT!, JSON.stringify(accounts));
  });
});
