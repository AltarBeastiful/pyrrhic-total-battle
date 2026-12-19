import type { Profile } from '@/state/schema';

import { CATEGORIES } from './registry';
import type { GameProfile, ImportPlan } from './types';

/**
 * The one planning function: what the game profile would change in the saved profile, per category, and the lines
 * the built-in data could not place. Pure. A category with no difference is not in `changes`.
 */
export function planImport(game: GameProfile, saved: Profile): ImportPlan {
  const plan: ImportPlan = { changes: [], notApplied: [], quiet: [] };
  for (const category of CATEGORIES) {
    const result = category.plan({ game, saved });
    plan.changes.push(...result.changes);
    plan.notApplied.push(...result.notApplied);
    plan.quiet.push(...(result.quiet ?? []));
  }
  return plan;
}
