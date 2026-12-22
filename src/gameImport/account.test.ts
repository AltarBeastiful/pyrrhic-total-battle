/**
 * B-84: captains, VIP, dragon and titles from an invented game profile. Expected figures are worked by hand from
 * the built-in tables (captains.json, vip.json, dragons.json, titles.json), never recomputed with the code under test.
 */
import { beforeEach, describe, expect, test } from 'vitest';

import { newProfile } from '@/state/defaults';
import type { Profile } from '@/state/schema';

import { applyImport, undoImport } from './apply';
import { inventedAccountText, type InventedAccount } from './fixturesAccount';
import { planImport } from './plan';
import { readGameProfile } from './read';

const read = (account: InventedAccount) => {
  const result = readGameProfile(inventedAccountText(account));
  if (!result.ok) throw new Error(result.reason);
  return result.profile;
};
const run = (account: InventedAccount, saved: Profile) => {
  const plan = planImport(read(account), saved);
  return { plan, after: applyImport(saved, plan).profile };
};

let saved: Profile;
beforeEach(() => {
  saved = newProfile('test', 'device');
});

describe('captains', () => {
  const account: InventedAccount = {
    captains: [
      { id: 1, name: 'Alexander', level: 10, stars: 3 },
      { id: 2, name: 'Amanitore', level: 20, stars: 1 },
    ],
  };

  test('level and stars are written in Pyrrhic star convention (in-game stars minus one)', () => {
    const { after } = run(account, saved);
    expect(after.sources.captains.map(({ captainId, level, star }) => ({ captainId, level, star }))).toEqual([
      { captainId: 'alexander', level: 10, star: 2 },
      { captainId: 'amanitore', level: 20, star: 0 },
    ]);
  });

  test('the change shows the captains bonus from the built-in table: current and new', () => {
    const { plan } = run(account, saved);
    const change = plan.changes.find((c) => c.id === 'captains')!;
    expect(change.current).toEqual({ strength: {}, health: {} });
    expect(change.next).toEqual({
      strength: { mounted: 60, army: 30 },
      health: { mounted: 50, army: 30 },
    });
  });

  describe('the captains the hosted data added', () => {
    const six: InventedAccount = {
      captains: [
        { id: 32, name: 'Artemisia', level: 10, stars: 7 },
        { id: 33, name: 'Attila', level: 10, stars: 7 },
        { id: 34, name: 'Boudica', level: 10, stars: 1 },
        { id: 35, name: 'Hannibal Barca', level: 10, stars: 1 },
        { id: 36, name: 'Montezuma', level: 10, stars: 1 },
        { id: 37, name: 'Joan of Arc', level: 10, stars: 1 },
      ],
    };

    test('are placed by name, none listed unknown, none quiet', () => {
      const { plan, after } = run(six, saved);
      expect(plan.notApplied).toEqual([]);
      expect(plan.quiet ?? []).toEqual([]);
      expect(after.sources.captains.map((c) => c.captainId)).toEqual([
        'artemisia',
        'attila',
        'boudica',
        'hannibal-barca',
        'montezuma',
        'joan-of-arc',
      ]);
    });

    test('add their battle figures to the change, with their stars, and say what is against players in the item name', () => {
      const { plan } = run(six, saved);
      const change = plan.changes.find((c) => c.id === 'captains')!;
      // Attila 1.4 × 10 + star 7 (294) guardsmen; Boudica 2 × 10 specialists; Hannibal 0.7 × 10 army; Montezuma 2 × 10
      // monsters (the others at star 1: nothing). Artemisia's star 7 counts against players only.
      expect(change.next).toEqual({
        strength: { guardsmen: 308, specialist: 20, army: 7, monster: 20 },
        health: { guardsmen: 308, specialist: 20, army: 7, monster: 20 },
      });
      const names = change.items.map((item) => item.name);
      expect(names).toContain('Artemisia · health and strength against other players');
      expect(names).toContain('Joan of Arc · health against other players');
    });
  });

  test('a captain the profile lacks leaves the list; a kept captain keeps its entry id and the selection', () => {
    saved = {
      ...saved,
      sources: {
        ...saved.sources,
        captains: [
          { id: 'mine-1', captainId: 'alexander', level: 1, star: 0 },
          { id: 'mine-2', captainId: 'skadi', level: 5, star: 1 },
        ],
      },
    };
    const setup = saved.setups[0]!;
    saved = {
      ...saved,
      setups: [{ ...setup, active: { ...setup.active, captains: ['mine-1'] } }],
    };
    const { after } = run(account, saved);
    expect(after.sources.captains.map((c) => c.id)).toContain('mine-1');
    expect(after.sources.captains.map((c) => c.captainId)).not.toContain('skadi');
    expect(after.setups[0]!.active.captains).toEqual(['mine-1']);
  });

  test('a captain the data does not know is listed as not applied, never guessed', () => {
    const { plan, after } = run(
      { captains: [{ id: 9, name: 'Nobody Yet', level: 3, stars: 2 }, ...account.captains!] },
      saved,
    );
    expect(plan.notApplied).toEqual([{ category: 'captains', id: 9, name: 'Nobody Yet', reason: 'unknown' }]);
    expect(after.sources.captains).toHaveLength(2);
  });

  test('a profile without a captains section leaves the saved list alone', () => {
    const { plan } = run({ vip: 3 }, saved);
    expect(plan.changes.map((c) => c.id)).not.toContain('captains');
  });
});

describe('VIP', () => {
  test('the level is written and the bonus comes from the VIP table', () => {
    const { plan, after } = run({ vip: 3 }, saved);
    expect(after.sources.vipLevel).toBe(3);
    const change = plan.changes.find((c) => c.id === 'vip')!;
    expect(change.current).toEqual({ strength: {}, health: {} });
    expect(change.next).toEqual({ strength: { army: 1.5 }, health: { army: 1.5 } });
  });

  test('a level beyond the table is not applied', () => {
    const { plan, after } = run({ vip: 99 }, saved);
    expect(plan.notApplied).toEqual([{ category: 'vip', id: 99, name: 'VIP 99', reason: 'level' }]);
    expect(after.sources.vipLevel).toBe(0);
  });
});

describe('dragon', () => {
  test('level and grade are written; the bonus comes from the dragon table', () => {
    const { plan, after } = run({ dragons: [{ id: 1, name: 'Red dragon', level: 20, grade: 2 }] }, saved);
    expect(after.sources.dragon).toMatchObject({ level: 20, grade: 2 });
    const change = plan.changes.find((c) => c.id === 'dragon')!;
    expect(change.next).toEqual({ strength: { army: 15 }, health: { army: 15 } });
  });

  test('a dragon the table does not know, or a level beyond it, is not applied', () => {
    const { plan, after } = run(
      {
        dragons: [
          { id: 7, name: 'Blue dragon', level: 5, grade: 1 },
          { id: 1, name: 'Red dragon', level: 301, grade: 1 },
        ],
      },
      saved,
    );
    expect(plan.notApplied.map((l) => l.reason)).toEqual(['unknown', 'level']);
    expect(after.sources.dragon).toEqual(saved.sources.dragon);
  });
});

describe('titles', () => {
  const withSaved = (titles: string[], active: string[]): Profile => {
    const setup = saved.setups[0]!;
    return {
      ...saved,
      sources: { ...saved.sources, titles },
      setups: [{ ...setup, active: { ...setup.active, titles: active } }],
    };
  };

  test('owned titles are replaced by game id; one the profile lacks leaves the owned list only, not the setup', () => {
    saved = withSaved(['101', '112'], ['101']);
    const { plan, after } = run({ titles: [112, 356] }, saved);
    expect(after.sources.titles).toEqual(['112', '356']);
    expect(after.setups[0]!.active.titles).toEqual(['101']);
    const change = plan.changes.find((c) => c.id === 'titles')!;
    expect(change.next.health).toEqual({ army: 175 });
    expect(change.next.strength).toEqual({ army: 150 });
  });

  test('a title saved under its old string id resolves to the game id and counts once', () => {
    saved = withSaved(['blademaster', 'administrator'], []);
    const { plan, after } = run({ titles: [112, 356] }, saved);
    expect(after.sources.titles).toEqual(['112', '356']);
    const change = plan.changes.find((c) => c.id === 'titles')!;
    expect(change.current.health).toEqual({ army: 35 });
    expect(change.current.strength).toEqual({ army: 10 });
  });

  test('a title with no army effect is a known row: owned, with no bonus', () => {
    saved = withSaved([], []);
    const { plan, after } = run({ titles: [2, 112] }, saved);
    expect(plan.notApplied).toEqual([]);
    expect(after.sources.titles).toEqual(['2', '112']);
    expect(plan.changes.find((c) => c.id === 'titles')!.next.health).toEqual({ army: 25 });
  });

  test('a known title with no army stat is listed as no battle effect, apart from the gaps', () => {
    saved = withSaved([], []);
    const { plan } = run({ titles: [2, 4242] }, saved);
    expect(plan.notApplied.map((line) => line.id)).toEqual([4242]);
    expect(plan.quiet).toEqual([{ category: 'titles', id: 2, name: 'Senator', reason: 'no effect' }]);
  });

  test('a title with only against-players bonuses counts in the Arena only: owned, marked, not quiet', () => {
    saved = withSaved([], []);
    // 394: Rudiarius, +100 % strength and health against other players and nothing else.
    const { plan, after } = run({ titles: [394] }, saved);
    expect(plan.quiet).toEqual([]);
    expect(after.sources.titles).toEqual(['394']);
    const change = plan.changes.find((c) => c.id === 'titles')!;
    expect(change.next).toEqual({ strength: {}, health: {} });
    expect(change.items).toEqual([
      {
        kind: 'added',
        name: 'Rudiarius · +100 % health and strength (army) against other players',
      },
    ]);
  });

  test('a title id the data cannot place is listed, and nothing is removed from the owned list', () => {
    saved = withSaved(['101'], []);
    const { plan, after } = run({ titles: [4242, 112] }, saved);
    expect(plan.notApplied).toEqual([
      { category: 'titles', id: 4242, name: 'title 4242', reason: 'unknown' },
    ]);
    expect(after.sources.titles).toEqual(['101', '112']);
  });

  test('a name that two game titles share is not guessed', () => {
    saved = withSaved([], []);
    const { plan } = run({ titles: ['Hoplite'] }, saved);
    expect(plan.notApplied.map((line) => line.reason)).toEqual(['unknown']);
  });
});

describe('apply and undo', () => {
  test('Undo after Apply is byte-identical and nothing else is touched', () => {
    saved = {
      ...saved,
      sources: { ...saved.sources, titles: ['101'], vipLevel: 1 },
    };
    const account: InventedAccount = {
      vip: 5,
      captains: [{ id: 1, name: 'Alexander', level: 10, stars: 3 }],
      dragons: [{ id: 1, name: 'Red dragon', level: 20, grade: 2 }],
      titles: [112],
    };
    const plan = planImport(read(account), saved);
    expect(plan.changes.map((c) => c.id).sort()).toEqual(['captains', 'dragon', 'titles', 'vip']);
    const { profile, undo } = applyImport(saved, plan, { hash: 'h' });
    expect(JSON.stringify(profile)).not.toBe(JSON.stringify(saved));
    expect(JSON.stringify(undoImport(profile, undo))).toBe(JSON.stringify(saved));
    expect(profile.sources.permanent).toEqual(saved.sources.permanent);
    expect(profile.sources.artifacts).toEqual(saved.sources.artifacts);
  });

  test('a profile that matches the saved account plans no change', () => {
    const account: InventedAccount = { vip: 5, titles: [112] };
    const { after } = run(account, saved);
    expect(planImport(read(account), after).changes).toEqual([]);
  });
});
