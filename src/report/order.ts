/**
 * B-47: the Battle order tab's numbers. The report gives the order your unit types struck in the first round (the
 * attacker's strikes until one type strikes a second time). Pyrrhic's order for the same types is the game's own
 * battle selection table: monsters first, then troops, as the screen lists them. A type that table does not list
 * (a mercenary, a unit the owner's copy left out) has no place there and keeps its report position after the rest.
 */
import { battleSelection, getUnits } from '@/data';

import type { ReportStriker } from './parse';

export interface OrderRow {
  position: number;
  report: string;
  pyrrhic: string;
  same: boolean;
}

export interface OrderComparison {
  rows: OrderRow[];
  /** The first row where the two disagree, or null when they agree throughout. */
  first: OrderRow | null;
}

const plain = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '');
const RANK = new Map([...battleSelection.monsters, ...battleSelection.troops].map((id, index) => [id, index]));

export function compareOrder(strikers: readonly ReportStriker[]): OrderComparison {
  const sheets = getUnits();
  const ranked = strikers.map((striker, index) => {
    const unit = sheets.find((candidate) => plain(candidate.name) === plain(striker.name));
    return { name: striker.name, rank: (unit === undefined ? undefined : RANK.get(unit.id)) ?? RANK.size + index };
  });
  const expected = [...ranked].sort((a, b) => a.rank - b.rank);
  const rows = strikers.map((striker, index) => ({
    position: index + 1,
    report: striker.name,
    pyrrhic: expected[index]?.name ?? '',
    same: striker.name === expected[index]?.name,
  }));
  return { rows, first: rows.find((row) => !row.same) ?? null };
}
