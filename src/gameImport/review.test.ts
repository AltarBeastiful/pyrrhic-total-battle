/**
 * Review fixes of B-80: strict reading, unique captain ids, setups repaired after a captain leaves, owned
 * appearances counted once, a double-damage-only talent change visible in the headline. Invented data only.
 */
import { beforeEach, describe, expect, test } from 'vitest';

import { newProfile } from '@/state/defaults';
import type { Profile } from '@/state/schema';

import { applyImport, undoImport } from './apply';
import { pointsOf } from './figures';
import { inventedProfileText } from './fixtures';
import { inventedAccountText } from './fixturesAccount';
import { planImport } from './plan';
import { readGameProfile } from './read';

let saved: Profile;
beforeEach(() => {
  saved = newProfile('test', 'device');
});

const readText = (text: string) => {
  const result = readGameProfile(text);
  if (!result.ok) throw new Error(result.reason);
  return result.profile;
};

describe('a malformed entry is never read as "the game says 0"', () => {
  const broken = (patch: (group: { branches: { techs?: unknown }[] }) => void) => {
    const json = JSON.parse(inventedProfileText({ research: [{ id: 1700, level: 3 }] }));
    patch(json.groups[0]);
    return JSON.stringify(json);
  };
  test('a level that is not a number fails the read', () => {
    const text = broken((g) => {
      (g.branches[0]!.techs as { level: unknown }[])[0]!.level = 'three';
    });
    expect(readGameProfile(text).ok).toBe(false);
  });
  test('a branch whose techs are not a list fails the read', () => {
    const text = broken((g) => {
      g.branches[0]!.techs = 'oops';
    });
    expect(readGameProfile(text).ok).toBe(false);
  });
});

describe('captains', () => {
  const twin = {
    captains: [
      { id: 1, name: 'Alexander', level: 10, stars: 3 },
      { id: 2, name: 'Alexander', level: 5, stars: 2 },
    ],
  };
  test('two captains of the same name get distinct entry ids', () => {
    const after = applyImport(saved, planImport(readText(inventedAccountText(twin)), saved)).profile;
    const ids = after.sources.captains.map((c) => c.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  test('a setup that selected a captain the account no longer has is cleared, and Undo restores it', () => {
    const before: Profile = {
      ...saved,
      sources: {
        ...saved.sources,
        captains: [
          { id: 'mine-1', captainId: 'alexander', level: 1, star: 0 },
          { id: 'mine-2', captainId: 'skadi', level: 5, star: 1 },
        ],
      },
      setups: saved.setups.map((s) => ({ ...s, active: { ...s.active, captains: ['mine-1', 'mine-2'] } })),
    };
    const plan = planImport(
      readText(inventedAccountText({ captains: [{ id: 1, name: 'Alexander', level: 10, stars: 3 }] })),
      before,
    );
    const { profile, undo } = applyImport(before, plan);
    expect(profile.setups[0]!.active.captains).toEqual(['mine-1']);
    expect(undoImport(profile, undo).setups[0]!.active.captains).toEqual(['mine-1', 'mine-2']);
  });
});

test('an owned appearance repeated in the profile counts once', () => {
  const text = inventedProfileText({ appearances: [10_000_058, 10_000_058] });
  const once = inventedProfileText({ appearances: [10_000_058] });
  const a = planImport(readText(text), saved).changes[0]!;
  const b = planImport(readText(once), saved).changes[0]!;
  expect(a.next).toEqual(b.next);
  const note = a.writes.find((w) => w.path.at(-1) === 'note')!.value as string;
  expect(note.split(', ').length).toBe(1);
});

test('a talent change only in double damage moves the headline', () => {
  const plan = planImport(readText(inventedProfileText({ talents: [{ id: 25015, level: 1 }] })), saved);
  const change = plan.changes.find((c) => c.id === 'heroTalents')!;
  expect(pointsOf(change.next) - pointsOf(change.current)).toBe(1);
});
