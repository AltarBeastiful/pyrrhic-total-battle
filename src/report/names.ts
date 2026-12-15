/** B-47: how a report's names and values are matched against Pyrrhic's tables, in one place. */
import { getUnits } from '@/data';
import type { UnitDef } from '@/engine/types';

/** A name as the report spells it, reduced to what survives spelling differences. */
export const plain = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Pyrrhic's unit sheet for a name as the report spells it. */
export function unitNamed(name: string, sheets: readonly UnitDef[] = getUnits()): UnitDef | undefined {
  return sheets.find((candidate) => plain(candidate.name) === plain(name));
}

/** Two flat stat maps that hold exactly the same values. */
export const sameFlat = (
  a: Readonly<Record<string, number>>,
  b: Readonly<Record<string, number>>,
): boolean => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};
