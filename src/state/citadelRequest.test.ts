/** B-99: the citadel request is the player's own army and bonuses, less what cannot apply to a citadel. */
import { describe, expect, it } from 'vitest';

import { captains as captainTable } from '../data';
import { newProfile } from './defaults';
import { buildCitadelRequest } from './derive';

function fixture() {
  const profile = newProfile('Test', 'device-1');
  const setup = profile.setups[0]!;
  return { profile, setup };
}

describe('buildCitadelRequest', () => {
  it('takes the army, the capacities and the mercenary stock as they are', () => {
    const { profile, setup } = fixture();
    profile.troops = { ...profile.troops, guardsmen: { min: 1, max: 3 }, engineers: { min: 1, max: 2 } };
    profile.mercenaries.selected = [{ id: 'epic-monster-hunter-5', cap: 40 }];
    setup.housing = { leadership: 1000, authority: 200, dominance: 0 };

    const request = buildCitadelRequest(profile, setup, 'elven-15');

    expect(request.citadelId).toBe('elven-15');
    expect(request.housing).toEqual({ leadership: 1000, authority: 200, dominance: 0 });
    expect(request.units.map((unit) => unit.id)).toContain('archer-3');
    expect(request.units.map((unit) => unit.id)).not.toContain('archer-4');
    expect(request.caps).toEqual({ 'epic-monster-hunter-5': 40 });
    // The tiers above the player's, for saying a tier is what is missing.
    expect(request.nextTiers?.map((unit) => unit.id)).toContain('archer-4');
    expect(request.nextTiers?.map((unit) => unit.id)).not.toContain('archer-3');
  });

  it('leaves out the Dragon, the events and captains limited to one kind of march', () => {
    const { profile, setup } = fixture();
    const limited = captainTable.find((captain) => captain.onlyOn === 'group')!;
    const free = captainTable.find((captain) => captain.id === 'attila')!;
    profile.sources.captains = [
      { id: 'a', captainId: limited.id, level: 100, star: 3 },
      { id: 'b', captainId: free.id, level: 100, star: 3 },
    ];
    profile.sources.dragon = { health: { army: 50 }, strength: { army: 50 } };
    setup.active.captains = ['a', 'b'];
    setup.active.dragon = true;
    setup.active.events = ['arachnes', 'ragnarok-fenrir'];

    const { totals } = buildCitadelRequest(profile, setup, 'elven-10');
    const bare = fixture();
    bare.profile.sources.captains = [{ id: 'b', captainId: free.id, level: 100, star: 3 }];
    bare.setup.active.captains = ['b'];
    const expected = buildCitadelRequest(bare.profile, bare.setup, 'elven-10').totals;

    expect(totals.strength).toEqual(expected.strength);
    expect(totals.health).toEqual(expected.health);
    expect(totals.eventStrength).toBe(0);
  });
});
