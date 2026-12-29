/**
 * The citadel benchmark (B-99): on TotalStack's capacities and units, our best army must not cost more to recover
 * than theirs, both priced by our engine. Theirs are read off the three captured fights
 * (`src/engine/citadel.fixtures.ts`); ours must also hold with 5 % less strength, which theirs do not.
 */
import { describe, expect, test } from 'vitest';

import { CAMPAIGN } from '../../src/config';
import { getUnits } from '../../src/data';
import { emptyTotals } from '../../src/engine/bonuses';
import { replayCitadel } from '../../src/engine/citadel';
import { REFERENCE_FIGHTS } from '../../src/engine/citadel.fixtures';
import { planCitadel } from '../../src/engine/citadelPlan';
import { recoveryCosts } from '../../src/engine/recovery';
import type { RecoverySettings, Stack } from '../../src/engine/types';

/** Leadership and Dominance of each capture. */
const CAPACITY: Record<string, [number, number]> = {
  'elven-20': [40_000, 6_000],
  'elven-25': [800_000, 80_000],
  'cursed-20': [400_000, 40_000],
};

/** G1–G5, S1, E1–E3 and M3–M5, as TotalStack was set. */
const units = getUnits().filter((unit) => {
  if (unit.kind === 'monster') return unit.tier <= 5;
  if (unit.kind !== 'troop') return false;
  const top = { guardsmen: 5, specialist: 1, engineers: 3, monster: 5 }[unit.group ?? 'monster'];
  return unit.tier <= top;
});

describe.each(['revive', 'retrain'] as const)('citadels, losses %sd', (mode) => {
  const recovery: RecoverySettings = {
    templeLevel: 0,
    trainingCostReduction: {},
    trainingSpeed: {},
    plan: { mode },
  };

  test.each(REFERENCE_FIGHTS)(
    '$citadel: no dearer than TotalStack',
    (reference) => {
      const theirs = replayCitadel(
        reference.citadel,
        Object.entries(reference.army).map(([id, count]) => ({
          unit: units.find((unit) => unit.id === id)!,
          count,
        })),
        { totals: emptyTotals(), first: 'enemy' },
      );
      const bill = recoveryCosts(
        Object.entries(theirs.dead).map(([unitId, count]) => ({ unitId, count }) as Stack),
        units,
        recovery,
      ).plan;
      const [leadership, dominance] = CAPACITY[reference.citadel]!;
      const plan = planCitadel({
        citadelId: reference.citadel,
        units,
        caps: {},
        housing: { leadership, authority: 0, dominance },
        totals: emptyTotals(),
        recovery,
        rates: CAMPAIGN.markerRates,
      });
      if (plan.kind !== 'armies') throw new Error(JSON.stringify(plan));
      const best = plan.armies.find((army) => army.picks.includes('best'))!;
      const silver = plan.armies.find((army) => army.picks.includes('silver'))!;

      expect(silver.cost.silver).toBeLessThanOrEqual(bill.silver);
      expect(best.cost.silver).toBeLessThanOrEqual(bill.silver);
      expect(best.cost.gold).toBeLessThanOrEqual(bill.gold);
      expect(best.cost.seconds).toBeLessThanOrEqual(bill.seconds);
      expect(best.cost.dragonCoins).toBeLessThanOrEqual(bill.dragonCoins);
    },
    120_000,
  );
});
