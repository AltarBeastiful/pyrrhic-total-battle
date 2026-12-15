/**
 * B-47: the Bonuses tab's numbers. For every unit type the report's army fought with, what the report's effects
 * gave it (strength, health, chance to deal double damage) against what Pyrrhic gives it for the same march once
 * the report's setup is applied. Percentages as the game states them; the interface shows Pyrrhic as a share of the report (B-64); the gap (report minus Pyrrhic) only orders and colours.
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
  /** The part of Pyrrhic's strength that only counts against an epic monster; 0 on any other march. */
  epicStrength: number;
  /** The part of the report's strength that only counts against an epic monster. */
  reportEpicStrength: number;
}

const CRIT_KEY = {
  guardsmen: 'guardsmenDoubleDamageChance',
  specialist: 'specialistsDoubleDamageChance',
  engineers: 'engineersDoubleDamageChance',
  monster: 'monstersDoubleDamageChance',
} as const;

function pyrrhicTriple(unit: UnitDef, totals: BonusTotals, epic: boolean): Triple {
  const groupKey =
    unit.group === undefined ? undefined : (CRIT_KEY as Record<string, string | undefined>)[unit.group];
  const special = totals.special as Record<string, number>;
  return {
    strength: strengthPercent(unit, totals) + (epic ? totals.special.armyStrengthAgainstEpicMonsters : 0),
    health: healthPercent(unit, totals),
    crit: totals.special.doubleDamageChance + (groupKey === undefined ? 0 : (special[groupKey] ?? 0)),
  };
}

export function compareBonuses(
  units: readonly ReportUnitBonus[],
  totals: BonusTotals,
  epic: boolean,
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
      pyrrhic: unit === undefined ? null : pyrrhicTriple(unit, totals, epic),
      reportEpicStrength: bonus.epicStrength,
      epicStrength: unit === undefined || !epic ? 0 : totals.special.armyStrengthAgainstEpicMonsters,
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

export interface RecapRow {
  unitId: number;
  name: string;
  label: string;
  tier: number;
  category: string;
  strength: RecapFigure;
  health: RecapFigure;
  /** Strength that only counts against an epic monster, in the report and in Pyrrhic; 0 off an epic march. */
  reportEpicStrength: number;
  epicStrength: number;
  /** Neither figure has a gap. */
  flat: boolean;
}

export interface RecapGroup {
  family: UnitFamily;
  units: number;
  strength: RecapFigure;
  health: RecapFigure;
  flat: boolean;
  rows: RecapRow[];
  /** B-65: the rows with identical figures merged, biggest gap first. */
  lines: RecapLine[];
}

/** B-65: one or more units of a family and category that carry the same figures, shown as one line. */
export interface RecapLine {
  label: string;
  category: string;
  /** Ascending tiers merged into the line. */
  tiers: number[];
  strength: RecapFigure;
  health: RecapFigure;
  /** The epic part differs between report and Pyrrhic (only then is it worth a mark). */
  epic: boolean;
  flat: boolean;
}

const lineKey = (row: RecapRow): string =>
  [
    row.label,
    row.category,
    row.strength.report,
    row.strength.pyrrhic,
    row.health.report,
    row.health.pyrrhic,
    row.reportEpicStrength,
    row.epicStrength,
  ].join('|');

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
    merged.set(key, {
      label: row.label,
      category: row.category,
      tiers: [row.tier],
      strength: row.strength,
      health: row.health,
      epic:
        row.reportEpicStrength > 0 &&
        row.epicStrength > 0 &&
        gapLevel(row.reportEpicStrength - row.epicStrength) !== 'same',
      flat: row.flat,
    });
  }
  const lines = [...merged.values()];
  for (const line of lines) line.tiers.sort((a, b) => a - b);
  return lines.sort((a, b) => biggest(b.strength.gap, b.health.gap) - biggest(a.strength.gap, a.health.gap));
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
  totals: { strength: RecapTotal; health: RecapTotal };
  groups: RecapGroup[];
}

const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / values.length;
const figure = (rows: readonly RecapRow[], metric: 'strength' | 'health'): RecapFigure => {
  const report = mean(rows.map((row) => row[metric].report));
  const pyrrhic = mean(rows.map((row) => row[metric].pyrrhic));
  return {
    report,
    pyrrhic,
    gap: mean(rows.map((row) => row[metric].gap)),
    share: shareOf({ report, pyrrhic }),
  };
};
const biggest = (strength: number, health: number): number => Math.max(Math.abs(strength), Math.abs(health));

/** B-60: the comparison per group, biggest gap first, and the average over every unit with a sheet. */
export function recapBonuses(units: readonly UnitComparison[]): BonusesRecap {
  const rows = new Map<UnitFamily, RecapRow[]>();
  for (const unit of units) {
    if (unit.pyrrhic === null) continue;
    const strength = { report: unit.report.strength, pyrrhic: unit.pyrrhic.strength };
    const health = { report: unit.report.health, pyrrhic: unit.pyrrhic.health };
    const row: RecapRow = {
      unitId: unit.unitId,
      name: unit.name,
      label: unit.label,
      tier: unit.tier,
      category: unit.category,
      strength: { ...strength, gap: strength.report - strength.pyrrhic, share: shareOf(strength) },
      health: { ...health, gap: health.report - health.pyrrhic, share: shareOf(health) },
      reportEpicStrength: unit.reportEpicStrength,
      epicStrength: unit.epicStrength,
      flat: false,
    };
    row.flat = gapLevel(row.strength.gap) === 'same' && gapLevel(row.health.gap) === 'same';
    rows.set(unit.family, [...(rows.get(unit.family) ?? []), row]);
  }
  const groups = [...rows.entries()]
    .map(([family, members]): RecapGroup => {
      const strength = figure(members, 'strength');
      const health = figure(members, 'health');
      return {
        family,
        units: members.length,
        strength,
        health,
        flat: gapLevel(strength.gap) === 'same' && gapLevel(health.gap) === 'same',
        rows: [...members].sort(
          (a, b) => biggest(b.strength.gap, b.health.gap) - biggest(a.strength.gap, a.health.gap),
        ),
        lines: mergeRows(members),
      };
    })
    .sort((a, b) => biggest(b.strength.gap, b.health.gap) - biggest(a.strength.gap, a.health.gap));
  const all = groups.flatMap((group) => group.rows);
  const total = (metric: 'strength' | 'health'): RecapTotal => {
    const worst = all.reduce(
      (best, row) => (Math.abs(row[metric].gap) > Math.abs(best[metric].gap) ? row : best),
      all[0]!,
    );
    return {
      gap: mean(all.map((row) => row[metric].gap)),
      share: shareOf({
        report: mean(all.map((row) => row[metric].report)),
        pyrrhic: mean(all.map((row) => row[metric].pyrrhic)),
      }),
      worst: {
        label: worst.label,
        tier: worst.tier,
        category: worst.category,
        gap: worst[metric].gap,
        share: worst[metric].share,
      },
    };
  };
  return {
    totals: all.length === 0 ? EMPTY : { strength: total('strength'), health: total('health') },
    groups,
  };
}

const NONE: RecapTotal = {
  gap: 0,
  share: 100,
  worst: { label: '', tier: 0, category: '', gap: 0, share: 100 },
};
const EMPTY = { strength: NONE, health: NONE };
