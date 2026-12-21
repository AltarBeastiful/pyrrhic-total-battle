/**
 * The captains the app lacks, built from the hosted `heroes` dataset (schema 2): the game's per-level effects become
 * a `perLevel` rate, never typed by hand. The tests read an INVENTED dataset (`fixtures/gamedata/heroes.json`).
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { convertCaptains, type HeroesV2 } from '../../scripts/captains-from-heroes.ts';
import { memberKey, type ScopeTable } from '../../scripts/data-fetch.ts';
import { validateTable } from '../../src/data/schema.ts';
import type { CaptainRecord } from '../../src/data/types.ts';

const dataset = JSON.parse(
  await readFile(path.join(import.meta.dirname, 'fixtures', 'gamedata', 'heroes.json'), 'utf8'),
) as HeroesV2;

const SCOPES: ScopeTable = {
  [memberKey([1, 2, 9])]: 'guardsmen',
  [memberKey([21, 30])]: 'specialist',
  [memberKey([71, 72, 73])]: 'monster',
};
const NO_STARS = [0, 0, 0, 0, 0, 0, 0];
const MONSTER_CAPTAIN: CaptainRecord = {
  id: 'known-captain',
  name: 'Known Captain',
  strength: { key: 'monster', perLevel: 1, stars: [0, 1, 2, 3, 4, 5, 6] },
};

describe('captains from the heroes dataset', () => {
  const { rows, added, unplaced } = convertCaptains(dataset, [MONSTER_CAPTAIN], SCOPES);
  const row = (id: string) => rows.find((captain) => captain.id === id);

  it('keeps the rows the table has, byte for byte, and adds the ones it lacks in id order', () => {
    expect(row('known-captain')).toBe(MONSTER_CAPTAIN);
    expect(added).toEqual([
      'invented-captain',
      'invented-monster',
      'invented-newcomer',
      'invented-pvp',
      'invented-utility',
    ]);
    expect(rows.map((captain) => captain.id)).toEqual([
      'invented-captain',
      'invented-monster',
      'invented-newcomer',
      'invented-pvp',
      'invented-utility',
      'known-captain',
    ]);
  });

  it('reads the rate from the first level and the scope from the unit list, with no star bonus', () => {
    expect(row('invented-captain')).toEqual({
      id: 'invented-captain',
      name: 'Invented Captain',
      health: { key: 'guardsmen', perLevel: 1.5, stars: NO_STARS },
      strength: { key: 'guardsmen', perLevel: 1.5, stars: NO_STARS },
      note: expect.stringMatching(/star/i),
    });
  });

  it('puts the _PVP stats in againstPlayers, on the army when the effect names no unit list', () => {
    expect(row('invented-pvp')).toEqual({
      id: 'invented-pvp',
      name: 'Invented Pvp',
      againstPlayers: {
        strength: { key: 'specialist', perLevel: 2, stars: NO_STARS },
        health: { key: 'army', perLevel: 0.5, stars: NO_STARS },
      },
      note: expect.stringMatching(/star/i),
    });
  });

  it('reads a unit list no scope matches as the key the table already gives the same list', () => {
    expect(row('invented-newcomer')?.health).toEqual({ key: 'monster', perLevel: 0.7, stars: NO_STARS });
  });

  it('lists a captain with no army effect by name alone', () => {
    expect(row('invented-utility')).toEqual({ id: 'invented-utility', name: 'Invented Utility' });
  });

  it('leaves out, and says why, a captain it could not place or whose levels are not a straight line', () => {
    expect(
      rows.some((captain) => ['invented-odd', 'invented-bend', 'invented-epic'].includes(captain.id)),
    ).toBe(false);
    expect(unplaced.map(({ name, why }) => [name, why])).toEqual([
      ['Invented Odd', expect.stringMatching(/unit list g4 \(2 units\).*no scope/)],
      ['Invented Bend', expect.stringMatching(/level 3.*not .*level 1 × 3/)],
      ['Invented Epic', expect.stringMatching(/UNIT_POWER_EPIC_MONSTERS/)],
    ]);
  });

  it('writes a table that passes the schema', () => {
    expect(validateTable('captains.json', rows)).toEqual([]);
  });
});
