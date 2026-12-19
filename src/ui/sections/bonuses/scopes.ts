/**
 * Which keys each builtin permanent source can really carry, read off the Academy research tree
 * (tb_research_tree.json, 2026-11-01). A field the game has no line for is not drawn, so the sheet
 * asks only for numbers that exist on the screen it points at.
 *
 * - Army Modernization: Army, Melee, Ranged, Mounted, Flying and Siege Engines (engineers), strength
 *   and health. Scouts and Fortifications lines exist in game but have no key in the model.
 * - Monsters Boost: the four races, strength and health, and "strike two squads" per race. The
 *   "chance to block a strike" lines have no special key yet.
 *
 * - Hall of Fame: Army strength and Army health. What each also gives against other players is read from the
 *   typed total (`hallOfFameAgainstPlayers`), not typed.
 *
 * - Other Arena bonus (B-46): what the game counts in the arena and the app has no source for, army only.
 *
 * - Hero Talents (B-25): strength and health on the nine keys the talent tree can touch.
 *
 * Sources not listed here keep the full grid.
 */
import { HERO_TALENT_KEYS } from '@/state/schema';

import type { BonusKeyScope } from './BonusKeyGrid';

const ARMY_MODERNIZATION_KEYS = ['army', 'melee', 'ranged', 'mounted', 'flying', 'engineers'] as const;
const RACE_KEYS = ['beast', 'giant', 'elemental', 'dragon'] as const;

export const PERMANENT_SCOPE: Record<string, BonusKeyScope | undefined> = {
  heroTalents: {
    health: HERO_TALENT_KEYS,
    strength: HERO_TALENT_KEYS,
    // The double-damage talents (B-83): the game import fills them, so the form shows them.
    special: [
      'guardsmenDoubleDamageChance',
      'specialistsDoubleDamageChance',
      'engineersDoubleDamageChance',
      'monstersDoubleDamageChance',
    ],
  },
  hallOfFame: { health: ['army'], strength: ['army'], special: [] },
  otherArenaBonus: { health: ['army'], strength: ['army'], special: [] },
  armyModernization: { health: ARMY_MODERNIZATION_KEYS, strength: ARMY_MODERNIZATION_KEYS, special: [] },
  monstersBoost: {
    health: RACE_KEYS,
    strength: RACE_KEYS,
    special: [
      'beastsStrikeTwoSquadsChance',
      'giantsStrikeTwoSquadsChance',
      'elementalsStrikeTwoSquadsChance',
      'dragonsStrikeTwoSquadsChance',
    ],
  },
};
