import { planResearchGroup } from '../researchTotals';
import type { Category } from '../types';

export const category: Category = {
  order: 110,
  plan: (context) =>
    planResearchGroup(context, 'fame', [
      { entry: 'hallOfFame', label: 'Hall of Fame', tableGroup: 'hallOfFame' },
    ]),
};
