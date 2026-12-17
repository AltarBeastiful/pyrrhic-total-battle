/** B-75: the bonus the report does not list, read back from the battle's own damage lines. */
import { expect, test } from 'vitest';

import { measureUnlisted } from './measure';
import type { MeasuredUnit, ReportStep } from './parse';

// 100 strikers of base strength 50 with 200 % listed and 80.5 % unlisted deal 100 × 50 × 3.805 = 19 025.
const archer: MeasuredUnit = {
  unitId: 1,
  count: 100,
  baseStrength: 50,
  baseHealth: 150,
  listedStrength: 200,
  listedHealth: 10,
};
const hit = (step: Partial<ReportStep>): ReportStep => ({
  side: 'A',
  striker: 1,
  target: 9,
  strikers: 100,
  damage: 19025,
  bonusDamage: 0,
  critDamage: 0,
  countAfter: 5,
  ...step,
});

test('strength is what our hits deal over the base figure and the listed percentages', () => {
  expect(measureUnlisted(archer, [hit({ damage: 20025, bonusDamage: 1000 })]).strength).toBeCloseTo(80.5, 6);
});

test('a critical hit says nothing, and two hits that disagree give no figure', () => {
  expect(measureUnlisted(archer, [hit({ critDamage: 10 })]).strength).toBeNull();
  expect(measureUnlisted(archer, [hit({}), hit({ damage: 19100 })]).strength).toBeNull();
});

// 100 archers of base health 150 with 10 % listed and 53 % unlisted take 100 × 150 × 1.63 = 24 450 to wipe.
const wipe = (step: Partial<ReportStep>) =>
  hit({ side: 'D', striker: 9, target: 1, damage: 24450, countAfter: 0, ...step });

test('health is read from the hit that wipes the stack, on the count still alive', () => {
  expect(measureUnlisted(archer, [wipe({})]).health).toBeCloseTo(53, 6);
  const thinned = [wipe({ damage: 999, countAfter: 40 }), wipe({ damage: 9780 })];
  expect(measureUnlisted(archer, thinned).health).toBeCloseTo(53, 6);
});

test('a stack never wiped, or wiped by a critical hit, has no health figure', () => {
  expect(measureUnlisted(archer, [wipe({ countAfter: 3 })]).health).toBeNull();
  expect(measureUnlisted(archer, [wipe({ critDamage: 5 })]).health).toBeNull();
});
