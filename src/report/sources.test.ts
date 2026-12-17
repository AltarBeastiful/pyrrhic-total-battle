/** B-70: the Bonuses tab's "By source" block, from the sample report and hand-built sources. */
import { expect, test } from 'vitest';

import { aggregateBonuses } from '@/engine/bonuses';
import type { ResolvedSource } from '@/engine/types';

import { compareBonuses } from './compare';
import { parseReport } from './parse';
import { recapBySource } from './sources';
import sample from './fixtures/pyrrhic-v1-arachne-full.json?raw';

const report = () => {
  const parsed = parseReport(sample);
  if (!parsed.ok) throw new Error(parsed.reason);
  return parsed.report;
};

const mine: ResolvedSource[] = [
  { id: 'captain:leonidas', label: 'Leonidas', kind: 'captain', strength: { guardsmen: 100 } },
  {
    id: 'permanent:armyModernization',
    label: 'Army Modernization',
    kind: 'permanent',
    strength: { army: 20 },
  },
  { id: 'permanent:clanTechnologies', label: 'Clan Technologies', kind: 'permanent', health: { army: 8 } },
  { id: 'vip', label: 'VIP 5', kind: 'vip', strength: { army: 4 }, health: { army: 4 } },
  {
    id: 'artifact:lantern',
    label: 'Lantern',
    kind: 'artifact',
    special: { armyStrengthAgainstEpicMonsters: 200 },
  },
];

const mean = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length;
const sum = (values: (number | null)[]): number => values.reduce<number>((a, b) => a + (b ?? 0), 0);

test('the categories add up to the tile totals, report and Pyrrhic, for every metric', () => {
  const { unitBonuses } = report();
  const rows = recapBySource(report(), mine, mine);
  const totals = aggregateBonuses(mine);
  const units = compareBonuses(unitBonuses, totals, totals).filter((unit) => unit.pyrrhic !== null);

  expect(rows.map((row) => row.category)).toEqual([
    'captains',
    'artifacts',
    'equipment',
    'research',
    'other',
  ]);
  for (const side of ['report', 'pyrrhic'] as const) {
    expect(sum(rows.map((row) => row.strength[side]))).toBeCloseTo(
      mean(units.map((unit) => (side === 'report' ? unit.report : unit.pyrrhic!).strength)),
      5,
    );
    expect(sum(rows.map((row) => row.health[side]))).toBeCloseTo(
      mean(units.map((unit) => (side === 'report' ? unit.report : unit.pyrrhic!).health)),
      5,
    );
    expect(sum(rows.map((row) => row.epic?.[side] ?? null))).toBeCloseTo(
      mean(units.map((unit) => unit.epic![side])),
      5,
    );
  }
});

test('a category one side has nothing in is null there, never 0', () => {
  const rows = recapBySource(report(), mine, mine);
  const by = Object.fromEntries(rows.map((row) => [row.category, row]));
  expect(by.equipment!.strength.pyrrhic).toBeNull();
  expect(by.equipment!.strength.report).toBeGreaterThan(0);
  // The sample names no VIP, clan or title entry.
  expect(by.other!.strength.report).toBeNull();
  expect(by.other!.strength.pyrrhic).toBeGreaterThan(0);
  expect(by.research!.epic).toBeNull();
  expect(by.artifacts!.epic).toMatchObject({ report: 257, pyrrhic: 200 });
});

test('a report entry no category names, and what the entries leave of the stated figure, count in other', () => {
  const parsed = report();
  const odd = {
    ...parsed,
    unitBonuses: parsed.unitBonuses.map((unit) => ({
      ...unit,
      strength: unit.strength + 3,
      sources: [...unit.sources, { name: 'Mystery Banner', stat: 'strength' as const, percent: 2 }],
    })),
  };
  const other = recapBySource(odd, [], null).find((row) => row.category === 'other')!;
  expect(other.strength.report).toBeCloseTo(3, 5);
  expect(other.names.report).toContain('Mystery Banner');
});

test('off an epic target there is no epic figure, and each side lists its entry names', () => {
  const rows = recapBySource(report(), mine, null);
  expect(rows.every((row) => row.epic === null)).toBe(true);
  const captains = rows[0]!;
  expect(captains.names.report).toContain('Cleopatra, level 100');
  expect(captains.names.pyrrhic).toEqual(['Leonidas']);
});
