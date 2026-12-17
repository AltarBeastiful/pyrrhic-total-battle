import { expect, test } from 'vitest';

import sample from './fixtures/pyrrhic-v1-arachne-loss.json';
import { unitNamed } from './names';
import { parseReport } from './parse';

test('a mercenary the report names without its tier is found by its base figures', () => {
  const parsed = parseReport(JSON.stringify(sample));
  if (!parsed.ok) throw new Error(parsed.reason);
  const { unitBonuses, hitOrder } = parsed.report;
  expect(unitBonuses.filter((unit) => unitNamed(unit.name) === undefined)).toEqual([]);
  expect(hitOrder.map((hit) => hit.name)).toEqual(expect.arrayContaining(['Knight VI', 'Arbalester VI']));
});
