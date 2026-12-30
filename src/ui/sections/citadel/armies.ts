/** The words and figures the citadel summary and its fight share. */
import { unitById } from '@/data';
import type { UnitDef } from '@/data/types';
import type { CitadelArmy, CitadelPick, CitadelRequest } from '@/engine/citadelPlan';

const PICK_WORDS: Record<CitadelPick, string> = {
  best: 'Best overall',
  silver: 'Least silver',
  rare: 'Spares mercs and dragon coins',
};

export const picksName = (army: CitadelArmy): string =>
  army.picks.map((pick) => PICK_WORDS[pick]).join(' · ');

export const unitOf = (request: CitadelRequest, id: string): UnitDef | undefined =>
  request.units.find((unit) => unit.id === id) ?? unitById(id);

export const stacksOf = (army: CitadelArmy, request: CitadelRequest): { unit: UnitDef; count: number }[] =>
  army.stacks.flatMap(({ unitId, count }) => {
    const unit = unitOf(request, unitId);
    return unit === undefined ? [] : [{ unit, count }];
  });
