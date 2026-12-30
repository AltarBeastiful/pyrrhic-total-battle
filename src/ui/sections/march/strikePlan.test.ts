import { afterEach, expect, test, vi } from 'vitest';

import type { CampaignPlan, PlanRow } from '@/engine/plan';
import type { StackRequest } from '@/engine/types';
import type * as Client from '@/worker/client';
import type { CalcClient } from '@/worker/client';
import type { StrikeInput } from '@/worker/protocol';

const asked: StrikeInput[] = [];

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

/** What a free search finds, by seed; `gain` 0 is nothing over the hardest stop. */
let gain = 100;
const fake = {
  mode: 'worker',
  dispose: () => undefined,
  positions: () => Promise.resolve(null),
  strike: (input: StrikeInput) => {
    asked.push(input);
    const { row, free } = input;
    const damage = 200 + (free ? gain * free.seed : 0);
    const struck = free ? { ...row, ...totals(damage, 90), struck: true } : row;
    return Promise.resolve({ struck, shown: row });
  },
} as unknown as CalcClient;

vi.mock('@/worker/client', async (original) => ({
  ...(await original<typeof Client>()),
  createCalcClient: () => fake,
}));
vi.mock('./advisorSearch', () => ({ advisorPoolUnlessBusy: () => null, advisorPoolIfIdle: () => null }));

const { strikePlan } = await import('./generate');
const { useMaxDamageStore } = await import('./maxDamage');
const { useRunStore } = await import('./runStore');

afterEach(() => {
  asked.length = 0;
  gain = 100;
});

const request = {} as StackRequest;

test('Generate searches the stops of the bar and no Max damage', async () => {
  const next = await strikePlan(fake, null, request, plan, 10, new AbortController().signal);
  expect(next.alternatives.map((row) => row.pick)).toEqual(['silver-saver', 'sweet-spot']);
  expect(asked.map((input) => input.free)).toEqual([undefined, undefined]);
});

const search = async (mine: CampaignPlan) => {
  useRunStore.setState({ plan: mine });
  await useMaxDamageStore.getState().start(mine, request);
  return useRunStore.getState().plan;
};

test('the Max damage stop is added to the plan on screen: the best of its searches, from the hardest stop', async () => {
  const next = await search({ ...plan });
  expect(next?.alternatives.map((row) => [row.pick, row.totalDamage])).toEqual([
    ['silver-saver', 100],
    ['sweet-spot', 200],
    ['max-damage', 600],
  ]);
  expect(useMaxDamageStore.getState().status).toBe('added');
  expect(asked.map((input) => [input.row.pick, input.tries, input.free?.seed])).toEqual(
    [1, 2, 3, 4].map((seed) => ['sweet-spot', 800_000, seed]),
  );
});

test('under 1 % more, no stop is added', async () => {
  gain = 0.1;
  const mine = { ...plan };
  expect(await search(mine)).toBe(mine);
  expect(useMaxDamageStore.getState().status).toBe('adds-nothing');
});

test('cancelled, the plan stays as it was', async () => {
  const mine = { ...plan };
  const running = search(mine);
  useMaxDamageStore.getState().cancel();
  expect(await running).toBe(mine);
  expect(useMaxDamageStore.getState().status).toBe('stopped');
});
