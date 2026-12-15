/** B-61: where each stack sits in the report's order and in Pyrrhic's, and how far it moved. */
import { expect, test } from 'vitest';

import { placements } from './order';
import type { OrderComparison } from './order';

const comparison = (pairs: [string, string][]): OrderComparison => ({
  rows: pairs.map(([report, pyrrhic], index) => ({
    position: index + 1,
    report,
    pyrrhic,
    same: report === pyrrhic,
  })),
  first: null,
});

test('a stack later in Pyrrhic shifts positive, earlier negative, same place zero', () => {
  const found = placements(
    comparison([
      ['A', 'B'],
      ['B', 'C'],
      ['C', 'A'],
      ['D', 'D'],
    ]),
  );
  expect(found.map((place) => [place.name, place.report, place.pyrrhic, place.shift])).toEqual([
    ['A', 1, 3, 2],
    ['B', 2, 1, -1],
    ['C', 3, 2, -1],
    ['D', 4, 4, 0],
  ]);
});

test('a name Pyrrhic cannot place keeps its report place', () => {
  const found = placements(comparison([['A', '']]));
  expect(found[0]).toMatchObject({ report: 1, pyrrhic: 1, shift: 0 });
});
