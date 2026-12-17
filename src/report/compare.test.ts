/** B-60: the Bonuses recap, per group, from hand-written comparisons. */
import { expect, test } from 'vitest';

import { gapLevel, recapBonuses, shareOf } from './compare';
import type { UnitComparison } from './compare';

const unit = (
  name: string,
  family: UnitComparison['family'],
  tier: number,
  strength: [number, number],
  health: [number, number],
): UnitComparison => ({
  unitId: 1,
  name,
  label: name.slice(0, 3).toUpperCase(),
  family,
  tier,
  category: 'ranged',
  report: { strength: strength[0], health: health[0], crit: 0 },
  pyrrhic: { strength: strength[1], health: health[1], crit: 0 },
  epic: null,
});

/** The same unit with its strength against epic monsters, report then Pyrrhic. */
const vsEpic = (base: UnitComparison, report: number, pyrrhic: number): UnitComparison => ({
  ...base,
  epic: { report, pyrrhic },
});

test('a gap is within 0.5 points, up to 5, or above', () => {
  expect([0, 0.49, -0.49].map(gapLevel)).toEqual(['same', 'same', 'same']);
  expect([0.5, 5, -5].map(gapLevel)).toEqual(['near', 'near', 'near']);
  expect([5.1, -20].map(gapLevel)).toEqual(['far', 'far']);
});

const rows = [
  unit('Archer', 'guardsmen', 1, [700, 697], [112, 98]),
  unit('Archer', 'guardsmen', 4, [700, 697], [112, 98]),
  unit('Swordsman', 'specialists', 1, [670, 670], [161, 146]),
  unit('Knight', 'mercenaries', 0, [670, 670], [161, 161]),
];

test('groups sort by the largest gap, and a group with no gap is flagged flat', () => {
  const { groups } = recapBonuses(rows);
  expect(groups.map((group) => group.family)).toEqual(['specialists', 'guardsmen', 'mercenaries']);
  expect(groups.map((group) => group.flat)).toEqual([false, false, true]);
  expect(groups[1]).toMatchObject({ units: 2, strength: { report: 700, pyrrhic: 697, gap: 3 } });
  expect(groups[1]!.health).toMatchObject({ report: 112, pyrrhic: 98, gap: 14 });
});

test('the totals are the mean gap over every unit and name the worst unit', () => {
  const { totals } = recapBonuses(rows);
  expect(totals.strength.gap).toBeCloseTo(1.5, 5);
  expect(totals.health.gap).toBeCloseTo(10.75, 5);
  expect(totals.health.worst).toMatchObject({ label: 'SWO', tier: 1, gap: 15, category: 'ranged' });
});

test('units are listed biggest gap first and a unit with no gap is flagged flat', () => {
  const { groups } = recapBonuses([...rows, unit('Archer', 'guardsmen', 2, [700, 700], [112, 112])]);
  const guards = groups.find((group) => group.family === 'guardsmen')!;
  expect(guards.rows.map((row) => row.tier)).toEqual([1, 4, 2]);
  expect(guards.rows.map((row) => row.flat)).toEqual([false, false, true]);
});

test('a unit Pyrrhic has no sheet for is left out of the recap', () => {
  const orphan = { ...unit('Ghost', 'monsters', 0, [1, 1], [1, 1]), pyrrhic: null };
  expect(recapBonuses([orphan]).groups).toEqual([]);
});

test('every figure carries Pyrrhic as a share of the report, so no signed gap is needed', () => {
  const { groups, totals } = recapBonuses(rows);
  expect(groups[1]!.health.share).toBeCloseTo((98 / 112) * 100, 5);
  expect(groups[1]!.rows[0]!.strength.share).toBeCloseTo((697 / 700) * 100, 5);
  // The average is the share of the means, the worst is the worst unit's own share.
  expect(totals.health.share).toBeCloseTo((mean([98, 98, 146, 161]) / mean([112, 112, 161, 161])) * 100, 5);
  expect(totals.health.worst.share).toBeCloseTo((146 / 161) * 100, 5);
});

test('a share is above 100 when Pyrrhic gives more, and 100 when the report states nothing', () => {
  expect(shareOf({ report: 100, pyrrhic: 110 })).toBeCloseTo(110, 5);
  expect(shareOf({ report: 0, pyrrhic: 5 })).toBe(100);
});

const mean = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

test('B-65: units with identical figures merge into one line by tier range; a differing unit stays alone', () => {
  const { groups } = recapBonuses([
    unit('Archer', 'guardsmen', 1, [700, 697], [112, 98]),
    unit('Archer', 'guardsmen', 2, [700, 697], [112, 98]),
    unit('Archer', 'guardsmen', 3, [700, 697], [112, 98]),
    unit('Archer', 'guardsmen', 4, [700, 697], [112, 90]),
  ]);
  const lines = groups[0]!.lines;
  expect(lines.map((line) => [line.label, line.tiers])).toEqual([
    ['ARC', [4]],
    ['ARC', [1, 2, 3]],
  ]);
});

test('B-69: epic strength is a metric of its own, with its own share, total and worst unit', () => {
  const { totals, groups } = recapBonuses([
    vsEpic(unit('Archer', 'guardsmen', 1, [400, 400], [100, 100]), 257, 257),
    vsEpic(unit('Rider', 'guardsmen', 1, [400, 400], [100, 100]), 257, 200),
  ]);
  expect(totals.strength.share).toBeCloseTo(100, 5);
  expect(totals.epic?.share).toBeCloseTo((228.5 / 257) * 100, 5);
  expect(totals.epic?.worst).toMatchObject({ label: 'RID', gap: 57 });
  expect(groups[0]).toMatchObject({ flat: false, epic: { report: 257, pyrrhic: 228.5 } });
});

test('B-69: the epic gap alone sorts groups and units, and splits a merged line', () => {
  const { groups } = recapBonuses([
    vsEpic(unit('Archer', 'guardsmen', 1, [400, 390], [100, 100]), 257, 257),
    vsEpic(unit('Archer', 'guardsmen', 2, [400, 390], [100, 100]), 257, 100),
    vsEpic(unit('Swordsman', 'specialists', 1, [400, 380], [100, 100]), 257, 257),
  ]);
  expect(groups.map((group) => group.family)).toEqual(['guardsmen', 'specialists']);
  expect(groups[0]!.rows.map((row) => row.tier)).toEqual([2, 1]);
  expect(groups[0]!.lines.map((line) => line.tiers)).toEqual([[2], [1]]);
});

test('B-69: with no epic figures there is no epic metric anywhere', () => {
  const { totals, groups } = recapBonuses(rows);
  expect(totals.epic).toBeNull();
  expect(groups.map((group) => group.epic)).toEqual([null, null, null]);
  expect(groups[0]!.lines[0]!.epic).toBeNull();
});
