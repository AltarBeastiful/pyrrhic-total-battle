/** Goal of B-99's search: many independent searches, then a second round from their winners, never worse than one. */
import { describe, expect, test } from 'vitest';

import { unitById } from '../data';
import { CAMPAIGN } from '../config';
import { emptyTotals } from './bonuses';
import { mergeCitadelPlans, planCitadel, type CitadelPlan, type CitadelRequest } from './citadelPlan';
import { planCitadelPortfolio } from './citadelPortfolio';

const ids = ['archer-3', 'spearman-3', 'rider-3', 'archer-2', 'catapult-3', 'emerald-dragon'];
const request: CitadelRequest = {
  citadelId: 'elven-10',
  units: ids.map((id) => unitById(id)!),
  caps: {},
  housing: { leadership: 30_000, authority: 0, dominance: 700 },
  totals: emptyTotals(),
  recovery: { templeLevel: 10, trainingCostReduction: {}, trainingSpeed: {}, plan: { mode: 'retrain' } },
  rates: CAMPAIGN.markerRates,
};

const silverOf = (plan: CitadelPlan): number => {
  if (plan.kind !== 'armies') throw new Error(JSON.stringify(plan));
  return Math.min(...plan.armies.map((army) => army.cost.silver));
};

describe('the citadel portfolio', () => {
  test(
    'is never dearer than its own first search, and gives the same armies again',
    { timeout: 200_000 },
    async () => {
      const run = (requests: CitadelRequest[]) => Promise.resolve(requests.map(planCitadel));
      const once = await planCitadelPortfolio(request, run, { seeds: 3 });
      const again = await planCitadelPortfolio(request, run, { seeds: 3 });
      const single = planCitadel({ ...request, search: { seed: 0 } });

      expect(silverOf(once)).toBeLessThanOrEqual(silverOf(single));
      expect(again).toEqual(once);
    },
  );

  test('merging keeps, for each pick, the best army any search found', () => {
    const plans = [1, 2].map((seed) => planCitadel({ ...request, search: { seed } }));
    const merged = mergeCitadelPlans(plans, request.rates);

    expect(silverOf(merged)).toBe(Math.min(...plans.map(silverOf)));
  });
});
