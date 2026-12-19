/**
 * B-97: the equipment scope census. A read-only report of the unit lists the converter drops. Everything here is
 * INVENTED: a small server answer built in the test and an invented equipment export. Nothing calls the server.
 */
import { mkdtemp, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { GameDataset } from '../../scripts/data-fetch.ts';
import { censusEquipment, renderCensus, runCensus } from '../../scripts/equipment-census.ts';

/** Invented scopes: guardsmen 1-6, ranged 3-4 + 7-8, melee 1-2 + 9, giant 20-21, specialist 30-31. */
const SCOPES = {
  guardsmen: [1, 2, 3, 4, 5, 6],
  ranged: [3, 4, 7, 8],
  melee: [1, 2, 9],
  giant: [20, 21],
  specialist: [30, 31],
} as const;

const effect = (stat: string, group: string | null, condition: string | null = null) => ({
  stat,
  label: stat,
  unit_group: group,
  flat: 0,
  factor: 1.01,
  percent: 1,
  c: 0,
  condition,
});
const item = (id: number, name: string, effects: ReturnType<typeof effect>[]) => ({
  id,
  name,
  slot: 'weapon',
  quality_name: 'epic',
  set_id: null,
  effects,
});

const dataset = {
  dataset: 'equipment',
  schema_version: 2,
  game_data: 'invented',
  data: {
    unit_groups: {
      g: [1, 2, 3, 4, 5, 6], // equals guardsmen
      u: [1, 2, 3, 4, 5, 6, 20, 21], // guardsmen + giant
      rg: [3, 4], // ranged guardsmen: guardsmen ∩ ranged
      mix: [1, 20, 30], // no scope or class
    },
    items: {
      '1': item(1, 'Plain', [effect('UNIT_POWER', 'g')]),
      '2': item(2, 'Union A', [effect('UNIT_POWER', 'u'), effect('UNIT_HEALTH', 'u')]),
      '3': item(3, 'Union B', [effect('UNIT_POWER', 'u')]),
      '4': item(4, 'Ranged Bow', [effect('UNIT_POWER', 'rg'), effect('UNIT_CRIT', 'rg')]),
      '5': item(5, 'Mixed Plus', [effect('UNIT_POWER', 'g'), effect('UNIT_POWER', 'mix')]),
      '6': item(6, 'Speedy', [effect('MARCH_SPEED', 'mix')]),
      '7': item(7, 'Conditional', [effect('UNIT_POWER', 'g', 'on_defence')]),
    },
  },
} as unknown as GameDataset;

describe('the census', () => {
  const census = censusEquipment(dataset, SCOPES);
  const list = (members: number[]) => census.lists.find((l) => l.members.join() === members.join());

  it('classes a list equal to nothing as a union of known scopes', () => {
    expect(list([1, 2, 3, 4, 5, 6, 20, 21])).toMatchObject({
      kind: 'union',
      scopes: ['guardsmen', 'giant'],
      pieces: 2,
      stats: ['UNIT_HEALTH', 'UNIT_POWER'],
    });
  });

  it('classes ranged guardsmen as a class with no scope, named by its intersection', () => {
    expect(list([3, 4])).toMatchObject({
      kind: 'class',
      scopes: ['guardsmen', 'ranged'],
      pieces: 1,
      stats: ['UNIT_CRIT', 'UNIT_POWER'],
    });
  });

  it('classes a list that is neither as no class, with its size', () => {
    expect(list([1, 20, 30])).toMatchObject({ kind: 'none', size: 3, pieces: 1, stats: ['UNIT_POWER'] });
  });

  it('does not list a stat the converter ignores, nor a list it reads', () => {
    expect(list([1, 20, 30])?.stats).not.toContain('MARCH_SPEED');
    expect(list([1, 2, 3, 4, 5, 6])).toBeUndefined();
  });

  it('counts a conditioned effect on a known list apart', () => {
    expect(census.conditioned).toEqual([{ scope: 'guardsmen', condition: 'on_defence', pieces: 1 }]);
  });

  it('counts the pieces affected and the pieces left out of the table entirely', () => {
    expect(census.affected.map((p) => p.id)).toEqual([2, 3, 4, 5, 7]);
    expect(census.absent).toBe(4); // piece 5 still has a mapped figure
  });

  it('lists held dropped pieces by id and name only', () => {
    const held = censusEquipment(dataset, SCOPES, [
      { equipmentId: 4 },
      { equipmentId: '5' },
      { equipmentId: 1 },
      { equipmentId: 99 },
    ]);
    expect(held.held).toEqual([
      { id: 4, name: 'Ranged Bow' },
      { id: 5, name: 'Mixed Plus' },
    ]);
    expect(Object.keys(held.held![0]!)).toEqual(['id', 'name']);
  });

  it('renders a table that states the decision it informs', () => {
    const text = renderCensus(census, { build: 'invented' });
    expect(text).toContain('ranged guardsmen');
    expect(text).toContain('| class | guardsmen ∩ ranged |');
    expect(text).toMatch(/whether the engine should learn intersections/i);
  });
});

describe('running it', () => {
  it('writes only the table it is told to, and refuses a path under src/data', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'census-'));
    const out = path.join(dir, 'census.md');
    await runCensus({ dataset, scopes: SCOPES, out, exportRows: [{ equipmentId: 4 }] });
    expect(await readFile(out, 'utf8')).toContain('Ranged Bow');
    await expect(
      runCensus({ dataset, scopes: SCOPES, out: path.resolve('src/data/tables/x.md') }),
    ).rejects.toThrow(/app tables/);
  });
});
