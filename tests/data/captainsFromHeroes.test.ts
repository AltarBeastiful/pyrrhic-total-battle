/**
 * The captains the app lacks, built from the hosted `heroes` dataset (schema 3): the game's per-level effects become
 * a `perLevel` rate, never typed by hand. The tests read an INVENTED dataset (`fixtures/gamedata/heroes.json`).
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  compareStars,
  convertCaptains,
  NO_STAR_NOTE,
  type HeroesV3,
} from '../../scripts/captains-from-heroes.ts';
import { memberKey, type ScopeTable } from '../../scripts/data-fetch.ts';
import { validateTable } from '../../src/data/schema.ts';
import type { CaptainRecord } from '../../src/data/types.ts';

const dataset = JSON.parse(
  await readFile(path.join(import.meta.dirname, 'fixtures', 'gamedata', 'heroes.json'), 'utf8'),
) as HeroesV3;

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
  const { rows, added, unplaced, unplacedStars } = convertCaptains(dataset, [MONSTER_CAPTAIN], SCOPES);
  const row = (id: string) => rows.find((captain) => captain.id === id);

  it('keeps the rows the table has, byte for byte, and adds the ones it lacks in id order', () => {
    expect(row('known-captain')).toBe(MONSTER_CAPTAIN);
    expect(added).toEqual([
      'invented-captain',
      'invented-conditional-star',
      'invented-extra-scope',
      'invented-monster',
      'invented-newcomer',
      'invented-pvp',
      'invented-utility',
    ]);
    expect(rows.map((captain) => captain.id)).toEqual([
      'invented-captain',
      'invented-conditional-star',
      'invented-extra-scope',
      'invented-monster',
      'invented-newcomer',
      'invented-pvp',
      'invented-utility',
      'known-captain',
    ]);
  });

  it('reads the rate from the first level and the star ladder from the stars, a star replacing the one below', () => {
    // Star 1 is empty (0); a star that omits a stat gives 0 of it; star lines name the list by another id, same members.
    expect(row('invented-captain')).toEqual({
      id: 'invented-captain',
      name: 'Invented Captain',
      health: { key: 'guardsmen', perLevel: 1.5, stars: [0, 10, 20, 0, 30, 40, 50] },
      strength: { key: 'guardsmen', perLevel: 1.5, stars: [0, 10, 20, 25, 30, 40, 50] },
    });
  });

  it('puts the _PVP stats in againstPlayers, with their ladder, on the army when the effect names no unit list', () => {
    expect(row('invented-pvp')).toEqual({
      id: 'invented-pvp',
      name: 'Invented Pvp',
      againstPlayers: {
        strength: { key: 'specialist', perLevel: 2, stars: [0, 10, 15, 20, 25, 30, 35] },
        health: { key: 'army', perLevel: 0.5, stars: [0, 4, 0, 8, 10, 12, 14] },
      },
    });
  });

  it('reads a unit list no scope matches as the key the table already gives the same list', () => {
    expect(row('invented-newcomer')?.health).toEqual({
      key: 'monster',
      perLevel: 0.7,
      stars: [0, 2.8, 4.2, 5.6, 7, 8.4, 9.8],
    });
  });

  it('keeps the no-star note and a zero ladder when the dataset gives no star, or a star it cannot place', () => {
    expect(row('invented-monster')).toMatchObject({ note: NO_STAR_NOTE, strength: { stars: NO_STARS } });
    expect(row('invented-extra-scope')).toMatchObject({ note: NO_STAR_NOTE, strength: { stars: NO_STARS } });
    expect(row('invented-conditional-star')).toMatchObject({
      note: NO_STAR_NOTE,
      strength: { stars: NO_STARS },
    });
    expect(unplacedStars.map(({ name, why }) => [name, why])).toEqual([
      ['Invented Conditional Star', expect.stringMatching(/star 3.*UNIT_POWER.*condition \(IsSomething\)/)],
      ['Invented Extra Scope', expect.stringMatching(/star 3.*UNIT_POWER.*unit list g2.*not .*level/)],
    ]);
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

describe('the star ladders the table already holds, against the hosted stars', () => {
  const known: CaptainRecord[] = [
    MONSTER_CAPTAIN,
    {
      id: 'invented-captain',
      name: 'Invented Captain',
      health: { key: 'guardsmen', perLevel: 1.5, stars: [0, 10, 20, 0, 30, 40, 51] },
      strength: { key: 'guardsmen', perLevel: 1.5, stars: [0, 10, 20, 25, 30, 40, 50] },
    },
  ];
  const rows = compareStars(dataset, known, SCOPES);
  it('lists every star of every stat, match or not, and never changes a record', () => {
    const own = rows.filter((one) => one.captain === 'Invented Captain');
    expect(own).toHaveLength(14);
    expect(
      own
        .filter((one) => one.hosted !== one.table)
        .map(({ stat, star, table, hosted }) => [stat, star, table, hosted]),
    ).toEqual([['health', 7, 51, 50]]);
    expect(known[1]?.health?.stars[6]).toBe(51);
  });
  it('reads a star the hosted data does not give as nothing to compare', () => {
    const monster = rows.filter((one) => one.captain === 'Known Captain');
    expect(monster.map(({ star, table, hosted }) => [star, table, hosted])).toEqual([
      [1, 0, 0],
      [2, 1, 9],
      [3, 2, 0],
      [4, 3, 0],
      [5, 4, 0],
      [6, 5, 0],
      [7, 6, 0],
    ]);
  });
});

describe('a row built before the dataset had stars', () => {
  it('is built again with its ladder, listed as refreshed and not as added; a hand-entered row stays', () => {
    const old: CaptainRecord = {
      id: 'invented-captain',
      name: 'Invented Captain',
      strength: { key: 'guardsmen', perLevel: 1.5, stars: NO_STARS },
      note: NO_STAR_NOTE,
    };
    const result = convertCaptains(dataset, [MONSTER_CAPTAIN, old], SCOPES);
    expect(result.refreshed).toEqual(['invented-captain']);
    expect(result.added).not.toContain('invented-captain');
    const rebuilt = result.rows.find((captain) => captain.id === 'invented-captain');
    expect(rebuilt?.strength?.stars).toEqual([0, 10, 20, 25, 30, 40, 50]);
    expect(rebuilt?.health?.stars).toEqual([0, 10, 20, 0, 30, 40, 50]);
    expect(rebuilt?.note).toBeUndefined();
    expect(result.rows.find((captain) => captain.id === 'known-captain')).toBe(MONSTER_CAPTAIN);
  });
});
