/**
 * Experiment 400: what one big tier VI mercenary unit is worth in a citadel. Elven 10, no bonuses, invented
 * capacities; the planner runs without it, then with a stock of one Archdemon VI or Ent VI.
 * Slow (about six minutes): run with `EXP400=1 npx vitest run tools/theorycraft/400`.
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';

import { CAMPAIGN } from '../../src/config';
import { getUnits, unitById } from '../../src/data';
import type { UnitDef } from '../../src/data/types';
import { emptyTotals } from '../../src/engine/bonuses';
import { citadelMatchups, fight } from '../../src/engine/citadel';
import { planCitadel, type CitadelRequest } from '../../src/engine/citadelPlan';
import { planCitadelPortfolio } from '../../src/engine/citadelPortfolio';

const RANGE: Record<string, [number, number]> = { guardsmen: [1, 4], specialist: [1, 2], engineers: [1, 3] };
const OWNED = ['arbalester-6', 'epic-monster-hunter-6', 'legionary-6', 'knight-6'];

const base = getUnits().filter((unit: UnitDef) => {
  if (unit.kind === 'mercenary') return OWNED.includes(unit.id);
  if (unit.kind === 'monster') return unit.tier === 3 || unit.tier === 4;
  const range = RANGE[unit.group ?? ''];
  return range !== undefined && unit.tier >= range[0] && unit.tier <= range[1];
});

const request = (extra: string[]): CitadelRequest => ({
  citadelId: 'elven-10',
  units: [...base, ...extra.map((id) => unitById(id) as UnitDef)],
  caps: Object.fromEntries(extra.map((id) => [id, 1])),
  housing: { leadership: 13_000, authority: 1_200, dominance: 2_000 },
  totals: emptyTotals(),
  recovery: {
    templeLevel: 0,
    trainingCostReduction: {},
    trainingSpeed: {},
    plan: {
      mode: 'selective',
      reviveFamilies: ['monsters', 'mercenaries'],
      reviveAllTiers: ['monsters', 'mercenaries'],
    },
  },
  rates: CAMPAIGN.markerRates,
});

test.runIf(process.env.EXP400)('one big mercenary unit on Elven 10', { timeout: 1_800_000 }, async () => {
  const lines = ['# 400: one big mercenary on Elven 10', ''];
  for (const extra of [[], ['ent-6'], ['archdemon-6']]) {
    const plan = await planCitadelPortfolio(request(extra), (all) => Promise.resolve(all.map(planCitadel)));
    lines.push(`## ${extra.join() || 'no extra unit'}`);
    if (plan.kind !== 'armies') lines.push(JSON.stringify(plan.reason));
    else
      for (const army of plan.armies) {
        const dead = army.stacks.reduce((sum, stack) => sum + stack.lost, 0);
        lines.push(
          `- ${army.picks.join('+')}: ${dead} dead, ${army.mercenariesLost} mercs gone, ` +
            `${Math.round(army.cost.silver)} silver, ${army.cost.gold} gold, ${army.cost.dragonCoins} dragon coins; ` +
            army.stacks.map((s) => `${s.unitId}x${s.count}${s.lost ? `(-${s.lost})` : ''}`).join(' '),
        );
      }
    lines.push('');
  }
  writeFileSync(new URL('./out/400-citadel-one-big-merc.md', import.meta.url), lines.join('\n'));
  expect(lines.length).toBeGreaterThan(3);
});

// The planner ranks by cost. This search ranks by deaths alone, to see whether zero is reachable.
test.runIf(process.env.EXP400)('fewest deaths with one Archdemon VI', { timeout: 1_800_000 }, () => {
  const pool = [...base, unitById('archdemon-6') as UnitDef];
  const m = citadelMatchups('elven-10', pool, emptyTotals());
  const room = { leadership: 13_000, authority: 1_200, dominance: 2_000 };
  const big = pool.length - 1;
  let seed = 1;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const fits = (c: number[]) =>
    (Object.keys(room) as (keyof typeof room)[]).every(
      (p) => c.reduce((sum, n, i) => sum + (pool[i]!.pool === p ? n * pool[i]!.cost : 0), 0) <= room[p],
    );
  const score = (c: number[]) => {
    let worst = 0;
    for (const first of ['enemy', 'army'] as const)
      for (const strength of [1, 0.95]) {
        const end = fight(m, c, first, strength);
        const dead = c.reduce((sum, n, i) => sum + n - (end.stood[i] ?? 0), 0);
        worst = Math.max(worst, end.won ? dead : 1e7 + end.unbeaten * 1e6);
      }
    return worst;
  };
  let best = { dead: Infinity, army: '' };
  for (let restart = 0; restart < 40; restart += 1) {
    const c: number[] = pool.map((_, i) => (i === big ? 1 : 0));
    let now = score(c);
    for (let move = 0; move < 20_000; move += 1) {
      const next = [...c];
      const i = Math.floor(random() * big);
      const unit = pool[i]!;
      const step = Math.max(1, Math.floor((random() ** 2 * room[unit.pool]) / unit.cost / 2));
      next[i] = random() < 0.25 ? 0 : Math.max(0, next[i]! + (random() < 0.5 ? -step : step));
      if (!fits(next)) continue;
      const value = score(next);
      if (value <= now) {
        c.splice(0, c.length, ...next);
        now = value;
      }
    }
    if (now < best.dead)
      best = {
        dead: now,
        army: c
          .map((n, i) => (n ? `${pool[i]!.id}x${n}` : ''))
          .filter(Boolean)
          .join(' '),
      };
    if (now === 0) break;
  }
  appendFileSync(
    new URL('./out/400-citadel-one-big-merc.md', import.meta.url),
    `\n## deaths only, archdemon-6\n- ${best.dead} dead (worst of four fights): ${best.army}\n`,
  );
});
