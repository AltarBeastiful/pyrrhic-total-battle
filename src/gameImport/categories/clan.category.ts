import { planResearchGroup } from '../researchTotals';
import type { Category } from '../types';

/** Clan technologies; a profile that did not read the clan screen has no `clan` group and leaves the entry alone. */
export const category: Category = {
  order: 120,
  plan: (context) =>
    planResearchGroup(context, 'clan', [
      { entry: 'clanTechnologies', label: 'Clan technologies', tableGroup: 'clan' },
    ]),
};
