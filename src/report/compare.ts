/**
 * B-47: the Bonuses tab's numbers. For every unit type the report's army fought with, what the report's effects
 * gave it (strength, health, chance to deal double damage, and strength against epic monsters apart, B-69)
 * against what Pyrrhic gives it for the same march once the report's setup is applied. Percentages as the game states them; the interface shows Pyrrhic as a share of the report (B-64); the gap (report minus Pyrrhic) only orders and colours.
 */
import { getUnits } from '@/data';
import { healthPercent, strengthPercent, unitFamily } from '@/engine';
import type { BonusTotals, UnitDef, UnitFamily } from '@/engine/types';

import type { ReportUnitBonus } from './parse';
import { unitNamed } from './names';

export interface Triple {
  strength: number;
  health: number;
  crit: number;
}

export interface UnitComparison {
  unitId: number;
  name: string;
  /** The unit's category as Pyrrhic names it; "other" for a unit it has no sheet for. */
  category: string;
  /** The family the interface colours it by; mercenaries are their own. */
  family: UnitFamily;
  /** The short code without its tier digits ("ARC"). */
  label: string;
  tier: number;
  report: Triple;
  /** Null when Pyrrhic has no unit of this name. */
  pyrrhic: Triple | null;
  /** B-69: strength against epic monsters, apart from strength; null off an epic target or without a sheet. */
  epic: { report: number; pyrrhic: number } | null;
}

const CRIT_KEY = {
  guardsmen: 'guardsmenDoubleDamageChance',
  specialist: 'specialistsDoubleDamageChance',
  engineers: 'engineersDoubleDamageChance',
  monster: 'monstersDoubleDamageChance',
} as const;

function pyrrhicTriple(unit: UnitDef, totals: BonusTotals): Triple {
  const groupKey =
    unit.group === undefined ? undefined : (CRIT_KEY as Record<string, string | undefined>)[unit.group];
  const special = totals.special as Record<string, number>;
  return {
    strength: strengthPercent(unit, totals),
    health: healthPercent(unit, totals),
    crit: totals.special.doubleDamageChance + (groupKey === undefined ? 0 : (special[groupKey] ?? 0)),
  };
}

/** `epicTotals` are the bonuses of an epic march, or null when the report's target is no epic monster. */
export function compareBonuses(
  units: readonly ReportUnitBonus[],
  totals: BonusTotals,
  epicTotals: BonusTotals | null,
): UnitComparison[] {
  const sheets = getUnits();
  return units.map((bonus) => {
    const unit = unitNamed(bonus.name, sheets);
    return {
      unitId: bonus.unitId,
      name: bonus.name,
      category: unit?.category ?? 'other',
      family: unit === undefined ? 'monsters' : unitFamily(unit),
      label: unit === undefined ? bonus.name : unit.label.replace(/\d+$/, '') || unit.label,
      tier: unit?.tier ?? 0,
      report: { strength: bonus.strength, health: bonus.health, crit: bonus.crit },
      pyrrhic: unit === undefined ? null : pyrrhicTriple(unit, totals),
      epic:
        unit === undefined || epicTotals === null
          ? null
          : { report: bonus.epicStrength, pyrrhic: epicTotals.special.armyStrengthAgainstEpicMonsters },
    };
  });
}

/** Below this a gap is rounding; up to {@link NEAR_LIMIT} it is small; past it, large. */
export const SAME_LIMIT = 0.5;
export const NEAR_LIMIT = 5;

export type GapLevel = 'same' | 'near' | 'far';

export function gapLevel(gap: number): GapLevel {
  const size = Math.abs(gap);
  return size < SAME_LIMIT ? 'same' : size <= NEAR_LIMIT ? 'near' : 'far';
}

/** Pyrrhic's figure as a share of the report's, in percent: under 100 means Pyrrhic is weaker. 100 when the report states nothing. */
export function shareOf(figure: { report: number; pyrrhic: number }): number {
  return figure.report <= 0 ? 100 : (figure.pyrrhic / figure.report) * 100;
}

export interface RecapFigure {
  report: number;
  pyrrhic: number;
  /** Report minus Pyrrhic, in points; it only orders and colours, the interface shows {@link share}. */
  gap: number;
  /** Pyrrhic as a share of the report, in percent. */
  share: number;
}

/** The figures the recap compares, in the order the interface shows them. */
export const METRICS = ['strength', 'epic', 'health'] as const;
export type Metric = (typeof METRICS)[number];

/** One figure per metric; the epic one is null off an epic target. */
export interface Figures {
  strength: RecapFigure;
  epic: RecapFigure | null;
  health: RecapFigure;
}

export interface RecapRow extends Figures {
  unitId: number;
  name: string;
  label: string;
  tier: number;
  category: string;
  /** No figure has a gap. */
  flat: boolean;
}

export interface RecapGroup extends Figures {
  family: UnitFamily;
  units: number;
  flat: boolean;
  rows: RecapRow[];
  /** B-65: the rows with identical figures merged, biggest gap first. */
  lines: RecapLine[];
}

/** B-65: one or more units of a family and category that carry the same figures, shown as one line. */
export interface RecapLine extends Figures {
  label: string;
  category: string;
  /** Ascending tiers merged into the line. */
  tiers: number[];
  flat: boolean;
}

/** The largest gap over every metric a row, line or group carries: what it sorts and colours by. */
export const biggestGap = (figures: Figures): number =>
  Math.max(...METRICS.map((metric) => Math.abs(figures[metric]?.gap ?? 0)));

const byGap = (a: Figures, b: Figures): number => biggestGap(b) - biggestGap(a);
const isFlat = (figures: Figures): boolean => gapLevel(biggestGap(figures)) === 'same';

const lineKey = (row: RecapRow): string =>
  [row.label, row.category, ...METRICS.flatMap((metric) => [row[metric]?.report, row[metric]?.pyrrhic])].join(
    '|',
  );

/** B-65: merge rows that differ only by tier. */
export function mergeRows(rows: readonly RecapRow[]): RecapLine[] {
  const merged = new Map<string, RecapLine>();
  for (const row of rows) {
    const key = lineKey(row);
    const line = merged.get(key);
    if (line !== undefined) {
      line.tiers.push(row.tier);
      continue;
    }
    const { label, category, strength, epic, health, flat } = row;
    merged.set(key, { label, category, tiers: [row.tier], strength, epic, health, flat });
  }
  const lines = [...merged.values()];
  for (const line of lines) line.tiers.sort((a, b) => a - b);
  return lines.sort(byGap);
}

export interface RecapWorst {
  label: string;
  tier: number;
  /** The unit's own category, so its pill carries its own glyph. */
  category: string;
  gap: number;
  share: number;
}

export interface RecapTotal {
  gap: number;
  /** Pyrrhic's mean as a share of the report's mean. */
  share: number;
  worst: RecapWorst;
}

export interface BonusesRecap {
  totals: { strength: RecapTotal; epic: RecapTotal | null; health: RecapTotal };
  groups: RecapGroup[];
}

const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / values.length;
const compared = (pair: { report: number; pyrrhic: number }): RecapFigure => ({
  ...pair,
  gap: pair.report - pair.pyrrhic,
  share: shareOf(pair),
});
/** The mean figure of a metric over the rows that carry it, or null when none does. */
const figure = (rows: readonly RecapRow[], metric: Metric): RecapFigure | null => {
  const figures = rows.flatMap((row) => row[metric] ?? []);
  if (figures.length === 0) return null;
  const report = mean(figures.map((one) => one.report));
  const pyrrhic = mean(figures.map((one) => one.pyrrhic));
  return { report, pyrrhic, gap: mean(figures.map((one) => one.gap)), share: shareOf({ report, pyrrhic }) };
};

/** B-60: the comparison per group, biggest gap first, and the average over every unit with a sheet. */
export function recapBonuses(units: readonly UnitComparison[]): BonusesRecap {
  const rows = new Map<UnitFamily, RecapRow[]>();
  for (const unit of units) {
    if (unit.pyrrhic === null) continue;
    const row: RecapRow = {
      unitId: unit.unitId,
      name: unit.name,
      label: unit.label,
      tier: unit.tier,
      category: unit.category,
      strength: compared({ report: unit.report.strength, pyrrhic: unit.pyrrhic.strength }),
      epic: unit.epic === null ? null : compared(unit.epic),
      health: compared({ report: unit.report.health, pyrrhic: unit.pyrrhic.health }),
      flat: false,
    };
    row.flat = isFlat(row);
    rows.set(unit.family, [...(rows.get(unit.family) ?? []), row]);
  }
  const groups = [...rows.entries()]
    .map(([family, members]): RecapGroup => {
      const figures: Figures = {
        strength: figure(members, 'strength')!,
        epic: figure(members, 'epic'),
        health: figure(members, 'health')!,
      };
      return {
        family,
        units: members.length,
        ...figures,
        flat: isFlat(figures),
        rows: [...members].sort(byGap),
        lines: mergeRows(members),
      };
    })
    .sort(byGap);
  const all = groups.flatMap((group) => group.rows);
  const total = (metric: Metric): RecapTotal | null => {
    const mine = all.flatMap((row) => {
      const one = row[metric];
      return one === null ? [] : [{ row, one }];
    });
    const overall = figure(all, metric);
    if (overall === null) return null;
    const worst = mine.reduce((best, next) =>
      Math.abs(next.one.gap) > Math.abs(best.one.gap) ? next : best,
    );
    return {
      gap: overall.gap,
      share: overall.share,
      worst: {
        label: worst.row.label,
        tier: worst.row.tier,
        category: worst.row.category,
        gap: worst.one.gap,
        share: worst.one.share,
      },
    };
  };
  return {
    totals: {
      strength: total('strength') ?? NONE,
      epic: total('epic'),
      health: total('health') ?? NONE,
    },
    groups,
  };
}

const NONE: RecapTotal = {
  gap: 0,
  share: 100,
  worst: { label: '', tier: 0, category: '', gap: 0, share: 100 },
};
