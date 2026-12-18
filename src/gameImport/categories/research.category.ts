import { planResearchGroup } from '../researchTotals';
import type { Category } from '../types';

/** The Academy research: the army and monster techs fill Army modernization and Monsters boost. */
export const category: Category = {
  order: 100,
  plan: (context) =>
    planResearchGroup(context, 'research', [
      { entry: 'armyModernization', label: 'Army modernization', tableGroup: 'armyModernization' },
      { entry: 'monstersBoost', label: 'Monsters boost', tableGroup: 'monstersBoost' },
    ]),
};
