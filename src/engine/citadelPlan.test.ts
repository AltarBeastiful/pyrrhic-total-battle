/**
 * What a player sees of the citadel planner (B-99), on invented armies: who wins, what dies, what it costs and
 * which warning. Nothing here says how the search finds it.
 */
import { describe, expect, test } from 'vitest';

import { unitById } from '../data';
import type { UnitDef } from '../data/types';
import { CAMPAIGN } from '../config';
import { emptyTotals } from './bonuses';
import { replayCitadel } from './citadel';
import { planCitadel, type CitadelArmy, type CitadelRequest } from './citadelPlan';
import { recoveryCosts } from './recovery';
import type { Stack } from './types';

const units = (...ids: string[]): UnitDef[] =>
  ids.map((id) => {
    const unit = unitById(id);
    if (unit === undefined) throw new Error(`unknown unit ${id}`);
    return unit;
  });

const GUARDS = ['archer-3', 'spearman-3', 'rider-3', 'archer-2', 'spearman-2', 'catapult-3'];

function request(over: Partial<CitadelRequest> = {}): CitadelRequest {
  return {
    citadelId: 'elven-10',
    units: units(...GUARDS, 'emerald-dragon'),
    caps: {},
    housing: { leadership: 30_000, authority: 0, dominance: 700 },
    totals: emptyTotals(),
    recovery: {
      templeLevel: 10,
      trainingCostReduction: {},
      trainingSpeed: {},
      plan: { mode: 'retrain' },
    },
    rates: CAMPAIGN.markerRates,
    ...over,
  };
}

function armies(input: CitadelRequest): CitadelArmy[] {
  const plan = planCitadel(input);
  if (plan.kind !== 'armies') throw new Error(`no army: ${JSON.stringify(plan)}`);
  return plan.armies;
}

const stacksOf = (army: CitadelArmy) =>
  army.stacks.map((stack) => ({ unit: unitById(stack.unitId) as UnitDef, count: stack.count }));

describe('planning a citadel', () => {
  const input = request();
  const offered = armies(input);

  test('offers one to three armies, each with every pick named once', () => {
    expect(offered.length).toBeGreaterThanOrEqual(1);
    expect(offered.length).toBeLessThanOrEqual(3);
    expect(offered.flatMap((army) => army.picks).sort()).toEqual(['best', 'rare', 'silver']);
  });

  test('every army wins in both strike orders, at full strength and with 5 % less', () => {
    for (const army of offered) {
      for (const first of ['enemy', 'army'] as const) {
        for (const strength of [1, 0.95]) {
          const fight = replayCitadel(input.citadelId, stacksOf(army), {
            totals: input.totals,
            first,
            strength,
          });
          expect(fight.won, `${army.picks.join()} ${first} ${String(strength)}`).toBe(true);
        }
      }
    }
  });

  test('no army uses more than the capacities', () => {
    for (const army of offered) {
      for (const pool of ['leadership', 'authority', 'dominance'] as const) {
        const used = stacksOf(army)
          .filter(({ unit }) => unit.pool === pool)
          .reduce((sum, { unit, count }) => sum + unit.cost * count, 0);
        expect(used).toBe(army.used[pool]);
        expect(used).toBeLessThanOrEqual(input.housing[pool]);
      }
    }
  });

  test('takes exactly the engineers the walls need with 5 % less strength', () => {
    for (const army of offered) {
      const engineers = stacksOf(army).filter(({ unit }) => unit.id === 'catapult-3');
      const one = engineers[0];
      expect(one).toBeDefined();
      const short = replayCitadel(input.citadelId, [{ unit: one!.unit, count: one!.count - 1 }], {
        totals: input.totals,
        first: 'enemy',
        strength: 0.95,
      });
      expect(short.wallsLeft).toBeGreaterThan(0);
    }
  });

  test('prices only the units that die, by the recovery settings', () => {
    for (const army of offered) {
      for (const stack of army.stacks) expect(stack.lost).toBeLessThanOrEqual(stack.count);
      const bill = recoveryCosts(
        army.stacks.map((stack) => ({ unitId: stack.unitId, count: stack.lost }) as Stack),
        input.units,
        input.recovery,
      ).plan;
      expect(army.cost).toEqual(bill);
    }
  });

  test('no offered army beats another on every cost', () => {
    const figures = (army: CitadelArmy) => [
      army.cost.silver,
      army.cost.gold,
      army.cost.dragonCoins,
      army.cost.seconds,
      army.mercenariesLost,
    ];
    for (const a of offered) {
      for (const b of offered) {
        if (a === b) continue;
        const x = figures(a);
        const y = figures(b);
        const beats = x.every((value, i) => value <= y[i]!) && x.some((value, i) => value < y[i]!);
        expect(beats).toBe(false);
      }
    }
  });

  test('keeps to the mercenary stock and says how many more attacks it allows', () => {
    const merc = 'epic-monster-hunter-5';
    const withMercs = request({
      units: units(...GUARDS, merc),
      caps: { [merc]: 30 },
      housing: { leadership: 30_000, authority: 2_000, dominance: 0 },
    });
    for (const army of armies(withMercs)) {
      const stack = army.stacks.find((entry) => entry.unitId === merc);
      expect(stack?.count ?? 0).toBeLessThanOrEqual(30);
      if (army.mercenariesLost === 0) expect(army.spareAttacks).toBeNull();
      else expect(army.spareAttacks).toBe(Math.floor((30 - stack!.count) / army.mercenariesLost));
    }
  });
});

describe('when there is no army', () => {
  test('without engineers, the walls are the reason', () => {
    const plan = planCitadel(request({ units: units('archer-3', 'spearman-3') }));
    expect(plan).toEqual({ kind: 'noArmy', reason: { type: 'noEngineers' } });
  });

  test('with too little leadership for the walls, says how much is missing', () => {
    // Elven 10: 90 walls of 30,000; a Catapult III does 810 × 2.46 × 20 × 0.95 of it, so 72 of them, 720 leadership.
    const plan = planCitadel(request({ housing: { leadership: 500, authority: 0, dominance: 0 } }));
    expect(plan).toEqual({ kind: 'noArmy', reason: { type: 'walls', leadershipShort: 220 } });
  });

  test('when the walls fall but the fight is lost, says what would win it', () => {
    const plan = planCitadel(request({ housing: { leadership: 1_500, authority: 0, dominance: 0 } }));
    if (plan.kind !== 'noArmy' || plan.reason.type !== 'short') throw new Error(JSON.stringify(plan));
    const short = plan.reason.leadership;
    expect(short).toBeGreaterThan(0);
    const grown = request({ housing: { leadership: 1_500 + short!, authority: 0, dominance: 0 } });
    expect(planCitadel(grown).kind).toBe('armies');
  });

  test('names a higher tier when that would win', () => {
    const plan = planCitadel(
      request({
        units: units('archer-1', 'catapult-3'),
        nextTiers: units('archer-5', 'spearman-5', 'rider-5'),
        housing: { leadership: 4_000, authority: 0, dominance: 0 },
      }),
    );
    if (plan.kind !== 'noArmy' || plan.reason.type !== 'short') throw new Error(JSON.stringify(plan));
    expect(plan.reason.tier).toBe(5);
  });
});
