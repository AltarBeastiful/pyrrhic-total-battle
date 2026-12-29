import { describe, expect, test } from 'vitest';

import { unitById } from '../data';
import { emptyTotals } from './bonuses';
import { replayCitadel, type CitadelStack } from './citadel';
import { REFERENCE_FIGHTS } from './citadel.fixtures';

export function army(counts: Record<string, number>): CitadelStack[] {
  return Object.entries(counts).map(([id, count]) => {
    const unit = unitById(id);
    if (unit === undefined) throw new Error(`unknown unit ${id}`);
    return { unit, count };
  });
}

describe('replaying a citadel fight', () => {
  test.each(REFERENCE_FIGHTS)('$citadel: the captured fight, hit by hit', (reference) => {
    const fight = replayCitadel(reference.citadel, army(reference.army), {
      totals: emptyTotals(),
      first: 'enemy',
    });

    expect(fight.won).toBe(true);
    const seen = fight.hits.map((hit, index) => {
      const kills = reference.hits[index]?.[4];
      const row = [hit.actor, hit.attacker, hit.target, hit.damage];
      return kills === undefined ? row : [...row, hit.kills];
    });
    expect(seen).toEqual(reference.hits);
  });
});
