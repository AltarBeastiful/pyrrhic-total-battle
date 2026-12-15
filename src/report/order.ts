/**
 * B-50: the Battle order tab's numbers. The report gives the order your unit types struck in the first round (the
 * attacker's strikes until one type strikes a second time). Pyrrhic's order for the same army is the engine's own:
 * the types that marched, at the counts the report names, take the bonuses Pyrrhic gives them for the adapted
 * march; the enemy kills by total health, and our stacks strike by base damage (`attackOrder`). Mercenaries and
 * every other type with a sheet land where the engine puts them. A type Pyrrhic has no sheet for, or the
 * report gives no count for, cannot be ranked and keeps its report position.
 */
import { getUnits } from '@/data';
import { attackOrder, effectiveUnit } from '@/engine';
import type { BonusTotals, EnemyFormation, Stack } from '@/engine/types';

import type { BattleReport } from './parse';
import { unitNamed } from './names';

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

/** What Pyrrhic's engine needs to rank the army: the adapted march's bonuses, enemy formation and events. */
export interface OrderContext {
  totals: BonusTotals;
  enemy: EnemyFormation;
  activeEvents: readonly string[];
}

/** The unit names of the report's army in the order Pyrrhic's engine has them strike. */
function engineOrder(report: BattleReport, context: OrderContext): string[] {
  const sheets = getUnits();
  const ranked = report.unitBonuses.flatMap((bonus) => {
    const unit = unitNamed(bonus.name, sheets);
    // No sheet, or no count in the report: nothing to rank by, so it keeps its report position.
    if (unit === undefined || bonus.count === 0) return [];
    const effective = effectiveUnit(unit, context.totals, context.enemy, context.activeEvents);
    const stack = { count: bonus.count, strengthPerUnit: effective.strengthPerUnit };
    return [{ name: bonus.name, stack, totalHp: bonus.count * effective.hpPerUnit }];
  });
  // The engine's stacks are in kill order (total health, highest first); ties keep the report's order.
  const killOrdered = [...ranked].sort((a, b) => b.totalHp - a.totalHp);
  const stacks = killOrdered.map((entry) => entry.stack) as Pick<Stack, 'count' | 'strengthPerUnit'>[];
  return attackOrder(stacks).map((index) => killOrdered[index]!.name);
}

export function compareOrder(report: BattleReport, context: OrderContext): OrderComparison {
  const order = engineOrder(report, context);
  const known = new Set(order);
  const struck = report.strikeOrder.map((striker) => striker.name);
  // The first-round strikers Pyrrhic can rank, in its order; the ones it cannot stay where the report has them.
  const ranked = order.filter((name) => struck.includes(name));
  let next = 0;
  const rows = struck.map((name, index) => {
    const pyrrhic = known.has(name) ? (ranked[next++] ?? '') : name;
    return { position: index + 1, report: name, pyrrhic, same: name === pyrrhic };
  });
  return { rows, first: rows.find((row) => !row.same) ?? null };
}
