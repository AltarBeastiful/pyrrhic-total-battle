/**
 * The dragon table is built from the game-data service's dragon dataset by `scripts/dragons-convert.ts`.
 * A small hand-made dump checks the decoding rules; when the real dataset is on this machine
 * (`DRAGONS_DATASET`) the whole table is rebuilt from it and must equal what is committed.
 */
import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { convertDragons, type DragonDump } from '../../scripts/dragons-convert.ts';
import { dragons } from '../../src/data/index.ts';
import { dragonRows } from '../../src/state/derive.ts';

const line = (text: string, value: number) => ({ text, value });
const dump = (mutate?: (dragon: DragonDump['data'][string]) => void): DragonDump => {
  const dragon: DragonDump['data'][string] = {
    id: 1,
    name: 'Red dragon',
    levels: Object.fromEntries(
      Array.from({ length: 300 }, (_, i) => [
        String(i + 1),
        {
          experience: i * 10,
          shown: [line('Army strength', 5 + i), line('Army health', 5 + i), line('Leadership', 0)],
        },
      ]),
    ),
    grades: Object.fromEntries(
      Array.from({ length: 8 }, (_, i) => [
        String(i + 1),
        {
          required_level: 20 + i,
          cost: i === 0 ? [] : [{ id: 602002, name: 'Dragon Orb', amount: 100 * i }],
          shown: [line('Strength against players', i === 0 ? 0 : 15), line('Experience points', 5)],
        },
      ]),
    ),
  };
  mutate?.(dragon);
  return { dataset: 'dragons', schema_version: 2, game_data: 'x', data: { '1': dragon } } as DragonDump;
};

describe('convertDragons', () => {
  it('reads each level and grade, leaves out zero lines and reward lines', () => {
    const [red] = convertDragons(dump());
    expect(red?.id).toBe('red-dragon');
    expect(red?.levels['2']).toEqual({ experience: 10, strength: { army: 6 }, health: { army: 6 } });
    expect(red?.grades['1']).toEqual({ requiredLevel: 20, orbs: 0 });
    expect(red?.grades['3']).toEqual({
      requiredLevel: 22,
      orbs: 200,
      againstPlayers: { strength: { army: 15 } },
    });
  });

  it('throws on a line, a cost or a ladder it does not know', () => {
    expect(() => convertDragons(dump((d) => d.levels['1']!.shown.push(line('Mystery', 1))))).toThrow(
      /Mystery/,
    );
    expect(() => convertDragons(dump((d) => (d.grades['2']!.cost[0]!.name = 'Gold')))).toThrow(/Gold/);
    expect(() => convertDragons(dump((d) => delete d.levels['300']))).toThrow(/299 levels/);
  });
});

describe('the dragon table', () => {
  it('gives the level row plus the grade row, and nothing without a level', () => {
    expect(dragonRows({})).toEqual([]);
    const rows = dragonRows({ level: 96, grade: 3 });
    expect(rows).toHaveLength(2);
    expect(rows[0]?.strength).toEqual({ army: 44 });
    expect(rows[1]?.againstPlayers?.strength).toEqual({ army: 15 });
    expect(dragonRows({ level: 96 })[1]).toEqual(dragons[0]?.grades['1']);
  });

  const dataset = process.env['DRAGONS_DATASET'];
  it.skipIf(dataset === undefined || !existsSync(dataset))(
    'equals the table rebuilt from the dataset',
    () => {
      const rebuilt = convertDragons(JSON.parse(readFileSync(dataset!, 'utf8')) as DragonDump);
      expect(JSON.parse(JSON.stringify(rebuilt))).toEqual(dragons);
    },
  );
});
