/**
 * B-83: hero talents. Expected totals are worked by hand from the built-in talent table (value at the rank, summed
 * per scope), never recomputed with the code under test.
 */
import { beforeEach, describe, expect, test } from 'vitest';

import { newProfile } from '@/state/defaults';
import type { Profile } from '@/state/schema';

import { applyImport, undoImport } from '../apply';
import { inventedProfileText, KNOWN_TALENTS } from '../fixtures';
import { planImport } from '../plan';
import { readGameProfile } from '../read';

const read = (text: string) => {
  const result = readGameProfile(text);
  if (!result.ok) throw new Error(result.reason);
  return result.profile;
};
const hero = (profile: Profile) => profile.sources.permanent.find((p) => p.builtin === 'heroTalents')!;

let saved: Profile;
beforeEach(() => {
  saved = newProfile('test', 'device');
});

describe('importing hero talents', () => {
  test('ranks and the Hero talents total match the table per scope', () => {
    const plan = planImport(read(inventedProfileText({ talents: KNOWN_TALENTS })), saved);
    const after = applyImport(saved, plan).profile;
    expect(after.talents.ranks).toEqual({
      '25030': 20,
      '25014': 2,
      '25007': 3,
      '25015': 1,
      '25031': 1,
      '25011': 1,
      '25005': 4,
    });
    expect(hero(after)).toMatchObject({
      strength: { monster: 46 },
      health: { monster: 1.5 },
      special: { monstersDoubleDamageChance: 3, guardsmenDoubleDamageChance: 1 },
    });
    const change = plan.changes.find((c) => c.id === 'heroTalents')!;
    expect(change.current).toEqual({ strength: {}, health: {} });
    expect(change.next).toEqual({
      strength: { monster: 46 },
      health: { monster: 1.5 },
      special: { monstersDoubleDamageChance: 3, guardsmenDoubleDamageChance: 1 },
    });
  });

  test('the game wins: a rank the saved ranks hold and the profile lowers is replaced, others stay', () => {
    saved = { ...saved, talents: { ...saved.talents, ranks: { '25014': 9, '25099': 2 } } };
    const text = inventedProfileText({ talents: [{ id: 25014, level: 2 }] });
    const after = applyImport(saved, planImport(read(text), saved)).profile;
    expect(after.talents.ranks).toEqual({ '25014': 2, '25099': 2 });
  });

  test('a rank at 0 in the profile removes the saved rank', () => {
    saved = { ...saved, talents: { ...saved.talents, ranks: { '25014': 9 } } };
    const text = inventedProfileText({ talents: [{ id: 25014, level: 0 }] });
    const after = applyImport(saved, planImport(read(text), saved)).profile;
    expect(after.talents.ranks).toEqual({});
    expect(hero(after).strength).toEqual({});
  });

  test('a talent or a rank the table does not know is listed as not applied', () => {
    const text = inventedProfileText({
      talents: [
        { id: 99_999, level: 3 },
        { id: 25014, level: 21 }, // max rank is 20
        { id: 25007, level: 3 },
      ],
    });
    const plan = planImport(read(text), saved);
    expect(plan.notApplied).toEqual([
      { category: 'talents', id: 99_999, name: 'tech 99999', reason: 'unknown' },
      { category: 'talents', id: 25014, name: 'tech 25014', reason: 'level' },
    ]);
    const after = applyImport(saved, plan).profile;
    expect(after.talents.ranks).toEqual({ '25007': 3 });
  });

  test('a profile without talents, or matching the saved ones, plans no change', () => {
    expect(planImport(read(inventedProfileText()), saved).changes).toEqual([]);
    const game = read(inventedProfileText({ talents: KNOWN_TALENTS }));
    const applied = applyImport(saved, planImport(game, saved)).profile;
    expect(planImport(game, applied).changes.map((c) => c.id)).not.toContain('heroTalents');
  });

  test('apply then undo restores ranks and entry exactly; the planner settings are untouched', () => {
    saved = {
      ...saved,
      talents: { ...saved.talents, goals: ['economy', 'battle', 'archeology'], pointsOverride: 40 },
    };
    const plan = planImport(read(inventedProfileText({ talents: KNOWN_TALENTS })), saved);
    const { profile, undo } = applyImport(saved, plan);
    expect(profile.talents).toEqual({ ...saved.talents, ranks: profile.talents.ranks });
    expect(JSON.stringify(undoImport(profile, undo))).toBe(JSON.stringify(saved));
  });
});
