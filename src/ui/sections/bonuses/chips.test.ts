/**
 * B-93: the title chips follow the game's title table (game ids), and a title saved under its old string id still
 * shows as worn.
 */
import { describe, expect, it, test } from 'vitest';

import { defaultSetup, newProfile } from '@/state/defaults';

import { titleChips } from './chips';
import { sourceGroups } from './rows';

const chipsOf = (active: string[]) => {
  const setup = defaultSetup('device');
  setup.active.titles = active;
  return titleChips(setup).flatMap((family) => family.chips);
};

describe('title chips', () => {
  it('list the titles that give an army figure by their game id, and none of the empty ones', () => {
    const chips = chipsOf([]);
    expect(chips.find((chip) => chip.id === '112')?.name).toBe('Administrator');
    expect(chips.find((chip) => chip.id === '2')).toBeUndefined(); // Senator: reward points only
  });

  it('show a title worn under its game id, or under the old string id a saved profile holds', () => {
    expect(chipsOf(['112']).find((chip) => chip.id === '112')?.worn).toBe(true);
    expect(chipsOf(['administrator']).find((chip) => chip.id === '112')?.worn).toBe(true);
    expect(chipsOf([]).find((chip) => chip.id === '112')?.worn).toBe(false);
  });
});

describe('the Titles list', () => {
  it('lists an owned title saved under its old string id, on when worn, and toggles the id it holds', () => {
    const profile = newProfile('p', 'device');
    profile.sources.titles = ['administrator'];
    const setup = defaultSetup('device');
    setup.active.titles = ['administrator'];
    const group = sourceGroups(profile, setup).find((g) => g.id === 'titles')!;
    expect(group.rows).toHaveLength(1);
    expect(group.rows[0]?.on).toBe(true);
    expect(group.rows[0]?.toggle).toEqual({ list: 'titles', id: 'administrator' });
  });
});

describe('titles against other players', () => {
  const families = (marchType: 'unspecified' | 'arena') =>
    titleChips({ ...defaultSetup('device'), marchType });

  test('a march heads the titles that only count against players as not counted', () => {
    const against = families('unspecified').find((family) => family.family === 'againstPlayers')!;
    expect(against.label).toBe('Against other players, not counted');
    // 394 Rudiarius gives nothing else; 356 Battlemaster stays with its plain bonus.
    expect(against.chips.map((chip) => chip.name)).toContain('Rudiarius');
    expect(against.chips.map((chip) => chip.name)).not.toContain('Battlemaster');
  });

  test('the arena lists every title that gives something against players, and no other', () => {
    const [only, ...others] = families('arena');
    expect(others).toEqual([]);
    expect(only?.label).toBe('Against other players');
    expect(only?.chips.map((chip) => chip.name)).toEqual(
      expect.arrayContaining(['Battlemaster', 'Rudiarius']),
    );
  });
});
