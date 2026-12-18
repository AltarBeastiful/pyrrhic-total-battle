/**
 * B-81: the reader, the plan and the apply, driven with invented profiles. The expected totals are worked by hand
 * from the built-in research table (levels to totals), never recomputed with the code under test.
 */
import { beforeEach, describe, expect, test } from 'vitest';

import { newProfile } from '@/state/defaults';
import type { Profile } from '@/state/schema';

import { applyImport, undoImport } from './apply';
import { inventedProfileText, KNOWN_LEVELS } from './fixtures';
import { planImport } from './plan';
import { readGameProfile } from './read';

const read = (text: string) => {
  const result = readGameProfile(text);
  if (!result.ok) throw new Error(result.reason);
  return result.profile;
};

const entry = (profile: Profile, builtin: string) =>
  profile.sources.permanent.find((p) => p.builtin === builtin)!;

let saved: Profile;
beforeEach(() => {
  saved = newProfile('test', 'device');
});

describe('reading a game profile', () => {
  test('reads format v2 and v1, refuses anything else', () => {
    expect(readGameProfile(inventedProfileText()).ok).toBe(true);
    expect(readGameProfile(inventedProfileText({ format: 'tb-trees-v1' })).ok).toBe(true);
    expect(readGameProfile(inventedProfileText({ format: 'tb-trees-v9' })).ok).toBe(false);
    expect(readGameProfile('not json').ok).toBe(false);
    expect(readGameProfile('{"format":"tb-trees-v2"}').ok).toBe(false);
  });
});

describe('planning a research import', () => {
  test('levels become bonus totals per scope in each entry', () => {
    const plan = planImport(read(inventedProfileText(KNOWN_LEVELS)), saved);
    const after = applyImport(saved, plan).profile;
    expect(entry(after, 'armyModernization')).toMatchObject({
      strength: { army: 1.5, ranged: 1 },
      health: { army: 1 },
    });
    expect(entry(after, 'monstersBoost')).toMatchObject({ strength: { beast: 3 }, health: {} });
    expect(entry(after, 'hallOfFame')).toMatchObject({ strength: { army: 2 }, health: { army: 1 } });
    expect(entry(after, 'clanTechnologies')).toMatchObject({ strength: {}, health: { engineers: 3 } });
  });

  test('each change names its category with the current and the new bonus', () => {
    const plan = planImport(read(inventedProfileText(KNOWN_LEVELS)), saved);
    expect(plan.changes.map((c) => c.id).sort()).toEqual([
      'armyModernization',
      'clanTechnologies',
      'hallOfFame',
      'monstersBoost',
    ]);
    const fame = plan.changes.find((c) => c.id === 'hallOfFame')!;
    expect(fame.current).toEqual({ strength: {}, health: {} });
    expect(fame.next).toEqual({ strength: { army: 2 }, health: { army: 1 } });
  });

  test('a profile that matches the saved bonuses plans no change', () => {
    const game = read(inventedProfileText(KNOWN_LEVELS));
    const applied = applyImport(saved, planImport(game, saved)).profile;
    expect(planImport(game, applied).changes).toEqual([]);
  });

  test('a profile without the clan group leaves the saved clan technologies alone', () => {
    saved = {
      ...saved,
      sources: {
        ...saved.sources,
        permanent: saved.sources.permanent.map((p) =>
          p.builtin === 'clanTechnologies' ? { ...p, health: { melee: 4 } } : p,
        ),
      },
    };
    const { clan: _clan, ...withoutClan } = KNOWN_LEVELS;
    const plan = planImport(read(inventedProfileText(withoutClan)), saved);
    expect(plan.changes.map((c) => c.id)).not.toContain('clanTechnologies');
    expect(entry(applyImport(saved, plan).profile, 'clanTechnologies').health).toEqual({ melee: 4 });
  });

  test('a research id the built-in data does not know changes nothing and is listed as not applied', () => {
    const game = read(
      inventedProfileText({
        research: [
          { id: 99_999_999, level: 4 },
          { id: 1700, level: 3 },
        ],
      }),
    );
    const plan = planImport(game, saved);
    expect(plan.notApplied).toEqual([
      { category: 'research', id: 99_999_999, name: 'tech 99999999', reason: 'unknown' },
    ]);
    expect(entry(applyImport(saved, plan).profile, 'armyModernization').strength).toEqual({ army: 1.5 });
  });

  test('a level beyond the built-in table is not applied, never guessed', () => {
    const game = read(inventedProfileText({ research: [{ id: 1700, level: 11 }] }));
    const plan = planImport(game, saved);
    expect(plan.notApplied).toMatchObject([{ id: 1700, reason: 'level' }]);
    expect(plan.changes).toEqual([]);
  });

  test('an unknown id at level 0 is not a line at all', () => {
    const plan = planImport(read(inventedProfileText({ research: [{ id: 99_999_999, level: 0 }] })), saved);
    expect(plan.notApplied).toEqual([]);
  });
});

describe('applying and undoing', () => {
  test('nothing outside research, Hall of Fame and clan is touched', () => {
    const plan = planImport(read(inventedProfileText(KNOWN_LEVELS)), saved);
    const after = applyImport(saved, plan, { hash: 'h1' }).profile;
    const strip = (p: Profile) => ({
      ...p,
      sources: {
        ...p.sources,
        permanent: p.sources.permanent.filter(
          (e) =>
            !['armyModernization', 'monstersBoost', 'hallOfFame', 'clanTechnologies'].includes(
              e.builtin ?? '',
            ),
        ),
      },
      settings: { ...p.settings, gameImport: undefined },
    });
    expect(strip(after)).toEqual(strip(saved));
    expect(after.settings.gameImport?.importedHash).toBe('h1');
  });

  test('Undo returns the saved profile byte-identical', () => {
    const plan = planImport(read(inventedProfileText(KNOWN_LEVELS)), saved);
    const { profile, undo } = applyImport(saved, plan, { hash: 'h1' });
    expect(JSON.stringify(profile)).not.toBe(JSON.stringify(saved));
    expect(JSON.stringify(undoImport(profile, undo))).toBe(JSON.stringify(saved));
  });

  test('only the ticked categories are written', () => {
    const plan = planImport(read(inventedProfileText(KNOWN_LEVELS)), saved);
    const after = applyImport(saved, plan, { only: ['hallOfFame'] }).profile;
    expect(entry(after, 'hallOfFame').strength).toEqual({ army: 2 });
    expect(entry(after, 'armyModernization').strength).toEqual({});
  });
});
