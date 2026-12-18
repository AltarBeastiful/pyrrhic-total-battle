/**
 * B-87: owned frames and skins fill the permanent entry "Frames and skins". The figures come from the built-in
 * customizations table (Primus Palus +7.5 strength, Fortress of Triumph +5 strength, Fortress of Victory +5 health,
 * Standard and Stormguard none), the profile only says which ids are owned.
 */
import { beforeEach, describe, expect, test } from 'vitest';

import { newProfile } from '@/state/defaults';
import type { Profile } from '@/state/schema';

import { applyImport, undoImport } from './apply';
import { inventedProfileText } from './fixtures';
import { planImport } from './plan';
import { readGameProfile } from './read';

const PRIMUS_PALUS = 10_000_058;
const STORMGUARD = 10_000_069;
const STANDARD = 1;
const FORTRESS_OF_TRIUMPH = 29;
const FORTRESS_OF_VICTORY = 31;

const read = (appearances: number[]) => {
  const result = readGameProfile(inventedProfileText({ appearances }));
  if (!result.ok) throw new Error(result.reason);
  return result.profile;
};
const frames = (profile: Profile) => profile.sources.permanent.find((p) => p.builtin === 'framesAndSkins')!;

let saved: Profile;
beforeEach(() => {
  saved = newProfile('test', 'device');
});

describe('importing frames and skins', () => {
  test('a new profile has the empty permanent entry "Frames and skins"', () => {
    expect(frames(saved)).toMatchObject({ name: 'Frames and skins', strength: {}, health: {} });
  });

  test('one owned +7.5 frame gives strength +7.5 on army and nothing else, named in the note', () => {
    const plan = planImport(read([STANDARD, PRIMUS_PALUS]), saved);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0]).toMatchObject({
      id: 'framesAndSkins',
      label: 'Frames and skins',
      next: { strength: { army: 7.5 }, health: {} },
    });
    const entry = frames(applyImport(saved, plan).profile);
    expect(entry.strength).toEqual({ army: 7.5 });
    expect(entry.health).toEqual({});
    expect(entry.note).toBe('Primus Palus');
  });

  test('frames and skins add up, every owned one counts, and the names are listed', () => {
    const plan = planImport(read([PRIMUS_PALUS, FORTRESS_OF_TRIUMPH, FORTRESS_OF_VICTORY]), saved);
    const entry = frames(applyImport(saved, plan).profile);
    expect(entry.strength).toEqual({ army: 12.5 });
    expect(entry.health).toEqual({ army: 5 });
    expect(entry.note).toBe('Primus Palus, Fortress of Triumph, Fortress of Victory');
  });

  test('a frame without a bonus adds nothing: no change, no error line', () => {
    const plan = planImport(read([STANDARD, STORMGUARD]), saved);
    expect(plan.changes).toEqual([]);
    expect(plan.notApplied).toEqual([]);
  });

  test('an id the built-in data does not know is listed as not applied, never guessed', () => {
    const plan = planImport(read([PRIMUS_PALUS, 99_999_999]), saved);
    expect(plan.notApplied).toEqual([
      { category: 'appearances', id: 99_999_999, name: 'look 99999999', reason: 'unknown' },
    ]);
    expect(plan.changes[0]?.next.strength).toEqual({ army: 7.5 });
  });

  test('the game wins: a frame no longer owned leaves the entry; the same profile twice plans nothing', () => {
    const applied = applyImport(saved, planImport(read([PRIMUS_PALUS]), saved)).profile;
    expect(planImport(read([PRIMUS_PALUS]), applied).changes).toEqual([]);
    const later = applyImport(applied, planImport(read([STANDARD]), applied)).profile;
    expect(frames(later).strength).toEqual({});
    expect(frames(later).note).toBeUndefined();
  });

  test('a profile without the section leaves the saved entry alone', () => {
    const typed = applyImport(saved, planImport(read([PRIMUS_PALUS]), saved)).profile;
    const none = readGameProfile(inventedProfileText());
    if (!none.ok) throw new Error(none.reason);
    expect(planImport(none.profile, typed).changes).toEqual([]);
  });

  test('your typed Customization is not touched, and Undo restores the entry', () => {
    const typed: Profile = {
      ...saved,
      sources: {
        ...saved.sources,
        permanent: saved.sources.permanent.map((p) =>
          p.builtin === 'customization' ? { ...p, strength: { army: 2 } } : p,
        ),
      },
    };
    const { profile, undo } = applyImport(typed, planImport(read([PRIMUS_PALUS]), typed));
    expect(profile.sources.permanent.find((p) => p.builtin === 'customization')?.strength).toEqual({
      army: 2,
    });
    expect(JSON.stringify(undoImport(profile, undo))).toBe(JSON.stringify(typed));
  });
});
