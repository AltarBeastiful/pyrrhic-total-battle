/**
 * B-96: research and clan ids the hosted game data knows but the research table has no row for. The ids are the
 * game's own (from `researchKnown.json`); the levels and names are invented.
 */
import { beforeEach, describe, expect, test } from 'vitest';

import { newProfile } from '@/state/defaults';
import type { Profile } from '@/state/schema';

import { applyImport } from './apply';
import { inventedProfileText, KNOWN_LEVELS } from './fixtures';
import { planImport } from './plan';
import { readGameProfile } from './read';

const plan = (spec: Parameters<typeof inventedProfileText>[0], saved: Profile) => {
  const result = readGameProfile(inventedProfileText(spec));
  if (!result.ok) throw new Error(result.reason);
  return planImport(result.profile, saved);
};

let saved: Profile;
beforeEach(() => {
  saved = newProfile('test', 'device');
});

describe('known research ids with no row in the research table', () => {
  test('no army effect: quiet, with no gap', () => {
    const p = plan(
      {
        research: [
          { id: 1, level: 2, name: 'Production I' },
          { id: 1700, level: 3 },
        ],
        fame: [{ id: 802, level: 1, name: 'Hall of Fame 802' }],
      },
      saved,
    );
    expect(p.notApplied).toEqual([]);
    expect(p.quiet).toEqual([
      expect.objectContaining({ category: 'research', id: 1, name: 'Production I', reason: 'no effect' }),
      {
        category: 'fame',
        id: 802,
        name: 'Building speed · research speed · leadership',
        reason: 'no effect',
        tree: 'Hall of Fame',
      },
    ]);
  });

  test('a fortification tech is quiet and shows its real level in place of %level%', () => {
    const p = plan({ research: [], clan: [{ id: 30, level: 1, name: 'Fortification %level%' }] }, saved);
    expect(p.notApplied).toEqual([]);
    expect(p.quiet).toEqual([
      expect.objectContaining({
        category: 'clan',
        id: 30,
        name: 'Fortification 3',
        reason: 'no effect',
        tree: 'Fortifications',
      }),
    ]);
  });

  test('an id the data does not know is still a gap', () => {
    const p = plan({ research: [{ id: 99_999_999, level: 1 }] }, saved);
    expect(p.notApplied).toEqual([
      { category: 'research', id: 99_999_999, name: 'tech 99999999', reason: 'unknown' },
    ]);
    expect(p.quiet).toEqual([]);
  });

  test("scouts' techs are listed not applied with their unit count, nothing guessed", () => {
    const p = plan({ research: [{ id: 1706, level: 2 }], clan: [{ id: 10105, level: 1 }] }, saved);
    expect(p.notApplied).toEqual([
      expect.objectContaining({ id: 1706, reason: 'no scope', units: [14], tree: expect.any(String) }),
      expect.objectContaining({ id: 10105, reason: 'no scope', units: [14], tree: expect.any(String) }),
    ]);
    expect(p.changes).toEqual([]);
  });

  test('an army effect on another realm is quiet with its own reason', () => {
    const p = plan({ research: [{ id: 1000, level: 1 }] }, saved);
    expect(p.notApplied).toEqual([]);
    expect(p.quiet).toEqual([
      expect.objectContaining({
        id: 1000,
        name: 'tech 1000',
        reason: 'other realm',
        tree: expect.any(String),
      }),
    ]);
  });

  test('a level of zero is skipped, and the totals of known rows do not move', () => {
    const base = plan(KNOWN_LEVELS, saved);
    const withQuiet = plan(
      {
        ...KNOWN_LEVELS,
        research: [
          ...KNOWN_LEVELS.research,
          { id: 1, level: 5 },
          { id: 1706, level: 0 },
          { id: 1000, level: 2 },
        ],
        clan: [...KNOWN_LEVELS.clan, { id: 30, level: 1, name: 'Fort %level%' }],
      },
      saved,
    );
    expect(withQuiet.changes).toEqual(base.changes);
    expect(withQuiet.notApplied).toEqual([]);
    expect(applyImport(saved, withQuiet).profile).toEqual(applyImport(saved, base).profile);
  });
});
