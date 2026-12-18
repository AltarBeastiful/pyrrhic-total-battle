/**
 * B-86: owned equipment imported by the game's ids. Invented profiles only; the figures of the pieces used here are
 * worked by hand from the built-in table (4002: guardsmen strength 5, health 5; 5504: melee strength 60, health 60;
 * 5503: melee 46 each).
 */
import { beforeEach, describe, expect, test } from 'vitest';

import { newProfile } from '@/state/defaults';
import type { Profile } from '@/state/schema';

import { applyImport, undoImport } from './apply';
import { inventedProfileText } from './fixtures';
import { planImport } from './plan';
import { readGameProfile } from './read';

const read = (rows: unknown[] | undefined) => {
  const json = JSON.parse(inventedProfileText());
  if (rows !== undefined) json.equipment = rows;
  const result = readGameProfile(JSON.stringify(json));
  if (!result.ok) throw new Error(result.reason);
  return result.profile;
};
const piece = (equipmentId: number | string, extra: object = {}) => ({
  equipmentId,
  durability: 10,
  gems: [],
  ...extra,
});

let saved: Profile;
beforeEach(() => {
  saved = newProfile('test', 'device');
});

const withEntries = (
  profile: Profile,
  entries: Profile['sources']['equipment'],
  ticked: string[],
): Profile => ({
  ...profile,
  sources: { ...profile.sources, equipment: entries },
  setups: profile.setups.map((s) => ({ ...s, active: { ...s.active, equipment: ticked } })),
});
const applied = (game: ReturnType<typeof read>, profile: Profile) =>
  applyImport(profile, planImport(game, profile)).profile;
const ownedIds = (p: Profile) => p.sources.equipment.map((e) => `${e.equipmentId}/${e.quality}`).sort();

describe('importing owned equipment', () => {
  test('every owned piece becomes an entry by its game id, at the piece quality, whoever wears it', () => {
    const after = applied(read([piece(4002), piece(5504), piece(4002)]), saved);
    expect(ownedIds(after)).toEqual(['4002/uncommon', '4002/uncommon', '5504/epic']);
  });

  test('a saved entry under an old string id that the profile still owns keeps its entry and its tick', () => {
    const before = withEntries(
      saved,
      [
        {
          id: 'e1',
          equipmentId: 'emerald-guardian',
          quality: 'epic',
          setId: 's1',
          extra: { health: { melee: 5 } },
        },
      ],
      ['e1'],
    );
    const after = applied(read([piece(5504), piece(4002)]), before);
    expect(after.sources.equipment.find((e) => e.id === 'e1')).toEqual({
      id: 'e1',
      equipmentId: '5504',
      quality: 'epic',
      setId: 's1',
      extra: { health: { melee: 5 } },
    });
    expect(after.setups[0]!.active.equipment).toEqual(['e1']);
  });

  test('a new piece starts unticked', () => {
    const after = applied(read([piece(4002)]), saved);
    expect(after.sources.equipment).toHaveLength(1);
    expect(after.setups[0]!.active.equipment).toEqual([]);
    expect(after.primeArena.setup.active.equipment).toEqual([]);
  });

  test('a piece the account no longer owns leaves the list and every setup tick', () => {
    const before = withEntries(
      saved,
      [
        { id: 'e1', equipmentId: '4002', quality: 'uncommon' },
        { id: 'e2', equipmentId: '5503', quality: 'rare' },
      ],
      ['e1', 'e2'],
    );
    before.primeArena.setup.active.equipment = ['e2'];
    const after = applied(read([piece(5503)]), before);
    expect(ownedIds(after)).toEqual(['5503/rare']);
    expect(after.setups[0]!.active.equipment).toEqual(['e2']);
    expect(after.primeArena.setup.active.equipment).toEqual(['e2']);
  });

  test('an id the built-in data does not know is listed as not applied and never added', () => {
    const plan = planImport(read([piece(4002), piece(99_999_999)]), saved);
    expect(plan.notApplied).toMatchObject([{ category: 'equipment', id: 99_999_999, reason: 'unknown' }]);
    expect(ownedIds(applyImport(saved, plan).profile)).toEqual(['4002/uncommon']);
  });

  test('gems and enchants are ignored: they neither add a line nor change an entry', () => {
    const plain = applied(read([piece(4002)]), saved);
    const gemmed = applied(read([piece(4002, { gems: [{ id: 7 }], enhancement: 3 })]), saved);
    expect(gemmed.sources.equipment.map(({ id: _id, ...rest }) => rest)).toEqual(
      plain.sources.equipment.map(({ id: _id, ...rest }) => rest),
    );
  });

  test('the change shows the ticked pieces total before and after', () => {
    const before = withEntries(
      saved,
      [
        { id: 'e1', equipmentId: '4002', quality: 'uncommon' },
        { id: 'e2', equipmentId: '5503', quality: 'rare' },
      ],
      ['e1', 'e2'],
    );
    const change = planImport(read([piece(5503)]), before).changes.find((c) => c.id === 'equipment')!;
    expect(change.current).toMatchObject({
      strength: { guardsmen: 5, melee: 46 },
      health: { guardsmen: 5, melee: 46 },
    });
    expect(change.next).toEqual({ strength: { melee: 46 }, health: { melee: 46 } });
  });

  test('a profile without equipment, or with the same pieces, plans nothing', () => {
    expect(planImport(read(undefined), saved).changes).toEqual([]);
    const once = applied(read([piece(4002)]), saved);
    expect(planImport(read([piece(4002)]), once).changes).toEqual([]);
  });

  test('Apply then Undo is byte-identical', () => {
    const before = withEntries(
      saved,
      [{ id: 'e1', equipmentId: 'emerald-guardian', quality: 'epic' }],
      ['e1'],
    );
    before.primeArena.setup.active.equipment = ['e1'];
    const { profile, undo } = applyImport(before, planImport(read([piece(4002)]), before));
    expect(JSON.stringify(profile)).not.toBe(JSON.stringify(before));
    expect(JSON.stringify(undoImport(profile, undo))).toBe(JSON.stringify(before));
  });
});
