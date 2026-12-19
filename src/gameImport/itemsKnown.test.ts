/**
 * Artifacts, equipment pieces and captains the hosted game data knows but no table holds (`itemsKnown.json`). The
 * names and ids are the game's own; levels are invented.
 */
import { expect, test } from 'vitest';

import { newProfile } from '@/state/defaults';

import { inventedProfileText } from './fixtures';
import { planImport } from './plan';
import { readGameProfile } from './read';

const planOf = (sections: Record<string, unknown>) => {
  const json = JSON.parse(inventedProfileText({})) as Record<string, unknown>;
  const result = readGameProfile(JSON.stringify({ ...json, ...sections }));
  if (!result.ok) throw new Error(result.reason);
  return planImport(result.profile, newProfile('test', 'device'));
};
const artifact = (id: number, name: string) => ({ id, name, level: 1, stars: '0.1', lines: [] });

test('a non-combat artifact is quiet with what it gives; Shadow Dagger is a gap on 14 units', () => {
  const plan = planOf({
    artifacts: [
      artifact(10, 'Mythril Pickaxe'),
      artifact(16, 'Torch of Olympus'),
      artifact(20, 'Chronoglyph'),
      artifact(7, 'Shadow Dagger'),
      artifact(999, 'Invented Relic'),
    ],
  });
  expect(plan.quiet.map((line) => [line.name, line.reason])).toEqual([
    ['Mythril Pickaxe', 'no effect'],
    ['Torch of Olympus', 'no effect'],
    ['Chronoglyph', 'no effect'],
  ]);
  expect(plan.quiet[0]?.gives).toEqual(['MAP_MINING_SPEED', 'UNIT_LOAD_CAPACITY']);
  expect(plan.notApplied).toEqual([
    { category: 'artifacts', id: 7, name: 'Shadow Dagger', reason: 'no scope', units: [14] },
    { category: 'artifacts', id: 999, name: 'Invented Relic', reason: 'unknown' },
  ]);
});

test('a non-combat piece is quiet under its name; an id the data does not know stays unknown', () => {
  const ids = [4203, 4211, 4219, 4300, 4316, 4412, 4419, 4427, 4443];
  const plan = planOf({ equipment: [...ids, 99_999_999].map((equipmentId) => ({ equipmentId })) });
  expect(plan.quiet.map((line) => line.id)).toEqual(ids);
  expect(plan.quiet.every((line) => (line.gives?.length ?? 0) > 0)).toBe(true);
  expect(plan.notApplied).toEqual([
    { category: 'equipment', id: 99_999_999, name: 'piece 99999999', reason: 'unknown' },
  ]);
});

test('the captain "Hero", every level empty, is quiet', () => {
  const plan = planOf({ captains: [{ id: 1, name: 'Hero', level: 3, stars: 1, loadouts: [] }] });
  expect(plan.notApplied).toEqual([]);
  expect(plan.quiet).toEqual([{ category: 'captains', id: 1, name: 'Hero', reason: 'no effect' }]);
});
