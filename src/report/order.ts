/**
 * B-58: the Battle order tab's numbers: the **hit order**, which of your stacks the enemy targets first. The
 * report's defender steps name them, and Pyrrhic's counterpart is its kill order, the enemy wiping the highest
 * total health first. (The B-50 strike-order comparison was dropped on 2026-12-15 as redundant with this.)
 *
 * Pyrrhic's order is the engine's, not a sort written here: the types that marched, at the counts the report
 * names, take the bonuses Pyrrhic gives them for the adapted march, and `marchOf` returns the stacks in the
 * order the enemy destroys them (the search's own reading, on the kernel and on the TypeScript path).
 * Mercenaries and every other type with a sheet land where the engine
 * puts them. A type Pyrrhic has no sheet for, or the report gives no count for, cannot be ranked and keeps its
 * report position.
 */
import { getUnits } from '@/data';
import { enemySquadCount } from '@/engine';
import { effectiveTable, marchOf } from '@/engine/plan';
import type { StackRequest } from '@/engine/types';

import type { BattleReport } from './parse';
import { unitNamed } from './names';

export interface OrderRow {
  position: number;
  report: string;
  pyrrhic: string;
  same: boolean;
  /** Hit order only: the report says every unit of this type fell. */
  wiped?: boolean;
}

export interface OrderComparison {
  rows: OrderRow[];
  /** The first row where the two disagree, or null when they agree throughout. */
  first: OrderRow | null;
}

/** What Pyrrhic's engine needs to rank the army: the adapted march's request (bonuses, enemy, events). */
export type OrderContext = StackRequest;

interface EngineOrders {
  /** Unit names, first to fall first. */
  kill: string[];
}

function engineOrders(report: BattleReport, context: OrderContext): EngineOrders {
  const sheets = getUnits();
  const named = report.unitBonuses.flatMap((bonus) => {
    const unit = unitNamed(bonus.name, sheets);
    // No sheet, or no count in the report: nothing to rank by, so it keeps its report position.
    return unit === undefined || bonus.count === 0 ? [] : [{ name: bonus.name, unit, count: bonus.count }];
  });
  if (named.length === 0) return { kill: [] };
  const request: StackRequest = { ...context, units: named.map((entry) => entry.unit) };
  const table = effectiveTable(request);
  const entryOf = new Map(table.map((entry) => [entry.id, entry]));
  const nameOfUnit = new Map(named.map((entry) => [entry.unit.id, entry.name]));
  const march = marchOf(
    named.map((entry) => ({ entry: entryOf.get(entry.unit.id)!, count: entry.count })),
    enemySquadCount(context.enemy),
  );
  // `march.stacks` is the engine's kill order: total health descending, rank breaking a tie.
  return { kill: march.stacks.map((stack) => nameOfUnit.get(stack.unitId)!) };
}

/** Line the report's names up with the engine's order: the ones the engine can rank take its order, the rest stay put. */
function compare(
  reported: readonly string[],
  engine: readonly string[],
  wiped: ReadonlySet<string> = new Set(),
): OrderComparison {
  const known = new Set(engine);
  // The reported names Pyrrhic can rank, in its order; the ones it cannot stay where the report has them.
  const ranked = engine.filter((name) => reported.includes(name));
  let next = 0;
  const rows = reported.map((name, index) => {
    const pyrrhic = known.has(name) ? (ranked[next++] ?? '') : name;
    return {
      position: index + 1,
      report: name,
      pyrrhic,
      same: name === pyrrhic,
      ...(wiped.has(name) ? { wiped: true } : {}),
    };
  });
  return { rows, first: rows.find((row) => !row.same) ?? null };
}

/** B-58: the order your stacks are first targeted in the report, against the engine's kill order. */
export function compareHitOrder(report: BattleReport, context: OrderContext): OrderComparison {
  return compare(
    report.hitOrder.map((hit) => hit.name),
    engineOrders(report, context).kill,
    new Set(report.hitOrder.filter((hit) => hit.wiped).map((hit) => hit.name)),
  );
}

/** B-61: one stack's place in the report's order and in Pyrrhic's. */
export interface Placement {
  name: string;
  /** 1-based place in the report. */
  report: number;
  /** 1-based place in Pyrrhic's order. */
  pyrrhic: number;
  /** Pyrrhic place minus report place: positive is later in Pyrrhic, negative earlier. */
  shift: number;
}

/** Each reported stack, in report order, with where Pyrrhic puts it. */
export function placements(comparison: OrderComparison): Placement[] {
  return comparison.rows.map((row) => {
    const at = comparison.rows.findIndex((other) => other.pyrrhic === row.report);
    const pyrrhic = at < 0 ? row.position : at + 1;
    return { name: row.report, report: row.position, pyrrhic, shift: pyrrhic - row.position };
  });
}
