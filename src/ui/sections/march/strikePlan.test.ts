import { expect, test } from 'vitest';

import type { CampaignPlan, PlanRow } from '@/engine/plan';
import type { StackRequest } from '@/engine/types';
import type { CalcClient } from '@/worker/client';
import type { StrikeInput } from '@/worker/protocol';

import { strikePlan } from './generate';

const totals = (totalDamage: number, silver: number) => ({
  totalDamage,
  silver,
  hiredDamage: 0,
  gold: 0,
  mercLost: 0,
  repeat: { damage: totalDamage, silver, gold: 0, mercLost: 0, hiredDamage: 0 },
});
const stop = (pick: PlanRow['pick'], damage: number, silver: number) =>
  ({
    ...totals(damage, silver),
    pick,
    label: '',
    counts: {},
    bestFor: { silver: false, hired: false },
  }) as unknown as PlanRow;
const rows = [stop('silver-saver', 100, 10), stop('sweet-spot', 200, 30)];
const plan = { ...totals(200, 30), alternatives: rows, recommend: rows[1] } as unknown as CampaignPlan;

/** A worker whose free searches find 300, 400, … by seed and whose others find nothing. */
function worker(asked: StrikeInput[]): CalcClient {
  return {
    mode: 'worker',
    strike: (input: StrikeInput) => {
      asked.push(input);
      const { row, free } = input;
      const struck = free ? { ...row, ...totals(200 + 100 * free.seed, 90), struck: true } : row;
      return Promise.resolve({ struck, shown: row });
    },
  } as unknown as CalcClient;
}
const run = (asked: StrikeInput[], maxDamage: { tries: number; seeds: number } | null) =>
  strikePlan(worker(asked), null, {} as StackRequest, plan, 10, new AbortController().signal, maxDamage);

test('the Max damage stop is the best of its searches, all from the hardest stop', async () => {
  const asked: StrikeInput[] = [];
  const next = await run(asked, { tries: 50, seeds: 3 });
  expect(next.alternatives.map((row) => [row.pick, row.totalDamage])).toEqual([
    ['silver-saver', 100],
    ['sweet-spot', 200],
    ['max-damage', 500],
  ]);
  const free = asked.filter((input) => input.free);
  expect(free.map((input) => [input.row.pick, input.tries, input.free?.seed])).toEqual([
    ['sweet-spot', 50, 1],
    ['sweet-spot', 50, 2],
    ['sweet-spot', 50, 3],
  ]);
});

test('hidden, it is neither shown nor searched', async () => {
  const asked: StrikeInput[] = [];
  const next = await run(asked, null);
  expect(next.alternatives.map((row) => row.pick)).toEqual(['silver-saver', 'sweet-spot']);
  expect(asked.every((input) => input.free === undefined)).toBe(true);
});
