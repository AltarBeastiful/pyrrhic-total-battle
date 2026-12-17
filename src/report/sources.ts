/**
 * B-70: what the Bonuses tab compares, by source. The report names every effect that fed a unit; Pyrrhic's
 * side is the resolved sources of the adapted march, grouped by kind. Both are averaged over the units Pyrrhic
 * has a sheet for, as the tab's tiles are, so the categories add up to the tile totals. A side with nothing in
 * a category is null: it is "not there", not 0 %.
 */
import { getUnits } from '@/data';
import { healthPercent, strengthPercent } from '@/engine';
import { aggregateBonuses } from '@/engine/bonuses';
import type { ResolvedSource, UnitDef } from '@/engine/types';

import { METRICS } from './compare';
import type { Metric } from './compare';
import type { BattleReport, ReportUnitBonus } from './parse';
import { unitNamed } from './names';

export const SOURCE_CATEGORIES = ['captains', 'artifacts', 'equipment', 'research', 'other'] as const;
export type SourceCategory = (typeof SOURCE_CATEGORIES)[number];

export interface SourceFigure {
  report: number | null;
  pyrrhic: number | null;
}

export interface SourceRow {
  category: SourceCategory;
  strength: SourceFigure;
  /** Null off an epic target, or when neither side has any. */
  epic: SourceFigure | null;
  health: SourceFigure;
  /** The entries behind the figures, as each side names them. */
  names: { report: string[]; pyrrhic: string[] };
}

/**
 * The permanent rows that are research; clan technologies and the rest count as "other". Hero Talents is one:
 * that row holds the academy research figures a report lists (the game's own talents are typed there too).
 */
const RESEARCH_ROWS = ['heroTalents', 'armyModernization', 'monstersBoost', 'personalTechnologies'];

function pyrrhicCategory(source: ResolvedSource): SourceCategory {
  switch (source.kind) {
    case 'captain':
    case 'hero':
      return 'captains';
    case 'artifact':
      return 'artifacts';
    case 'equipment':
      return 'equipment';
    case 'permanent':
      return RESEARCH_ROWS.some((row) => source.id === `permanent:${row}`) ? 'research' : 'other';
    default:
      return 'other';
  }
}

function reportCategory(name: string, report: BattleReport): SourceCategory {
  // The game writes "Cleopatra, level 100" and "Ifrit Lord's Belt, random bonus"; a piece is its bare name.
  const of = (owners: readonly { name: string }[]) =>
    owners.some((owner) => name === owner.name || name.startsWith(`${owner.name},`));
  if (/ research level \d+$/.test(name)) return 'research';
  if (of(report.captains)) return 'captains';
  if (of(report.artifacts)) return 'artifacts';
  if (of(report.equipment)) return 'equipment';
  return 'other';
}

/** One entry's part of one unit's metric. */
interface Part {
  category: SourceCategory;
  metric: Metric;
  name: string;
  percent: number;
}

/** What the report's figures exceed its own entries by is nobody's: it counts in "other", under this name. */
const UNLISTED = 'Unlisted';

function reportParts(bonus: ReportUnitBonus, report: BattleReport): Part[] {
  const parts: Part[] = bonus.sources.map(({ name, stat, percent }) => ({
    category: reportCategory(name, report),
    metric: stat,
    name,
    percent,
  }));
  const stated = { strength: bonus.strength, epic: bonus.epicStrength, health: bonus.health };
  for (const metric of METRICS) {
    const listed = parts.reduce((sum, part) => (part.metric === metric ? sum + part.percent : sum), 0);
    const rest = stated[metric] - listed;
    if (Math.abs(rest) > 0.001) parts.push({ category: 'other', metric, name: UNLISTED, percent: rest });
  }
  return parts;
}

/** `plain` and `epic` are one category's totals each source alone, so their parts stay additive. */
function pyrrhicParts(unit: UnitDef, plain: ResolvedSource[], epic: ResolvedSource[] | null): Part[] {
  const parts: Part[] = [];
  const add = (source: ResolvedSource, metric: Metric, percent: number) => {
    if (percent !== 0) parts.push({ category: pyrrhicCategory(source), metric, name: source.label, percent });
  };
  for (const source of plain) {
    const totals = aggregateBonuses([source]);
    add(source, 'strength', strengthPercent(unit, totals));
    add(source, 'health', healthPercent(unit, totals));
  }
  for (const source of epic ?? []) {
    add(source, 'epic', aggregateBonuses([source]).special.armyStrengthAgainstEpicMonsters);
  }
  return parts;
}

/** `epic` are the sources of an epic march, or null when the report's target is no epic monster. */
export function recapBySource(
  report: BattleReport,
  plain: ResolvedSource[],
  epic: ResolvedSource[] | null,
): SourceRow[] {
  const sheets = getUnits();
  const units = report.unitBonuses.flatMap((bonus) => {
    const unit = unitNamed(bonus.name, sheets);
    return unit === undefined ? [] : [{ bonus, unit }];
  });
  const sides = {
    report: units.flatMap(({ bonus }) => reportParts(bonus, report)),
    pyrrhic: units.flatMap(({ unit }) => pyrrhicParts(unit, plain, epic)),
  };
  return SOURCE_CATEGORIES.map((category): SourceRow => {
    const of = (side: keyof typeof sides) => sides[side].filter((part) => part.category === category);
    const mean = (side: keyof typeof sides, metric: Metric): number | null => {
      const parts = of(side).filter((part) => part.metric === metric);
      return parts.length === 0 ? null : parts.reduce((sum, part) => sum + part.percent, 0) / units.length;
    };
    const figure = (metric: Metric): SourceFigure => ({
      report: mean('report', metric),
      pyrrhic: mean('pyrrhic', metric),
    });
    const names = (side: keyof typeof sides) => [
      ...new Set(
        of(side)
          .filter((part) => part.metric !== 'epic' || epic !== null)
          .map((part) => part.name),
      ),
    ];
    const epicFigure = epic === null ? null : figure('epic');
    return {
      category,
      strength: figure('strength'),
      epic: epicFigure?.report === null && epicFigure.pyrrhic === null ? null : epicFigure,
      health: figure('health'),
      names: { report: names('report'), pyrrhic: names('pyrrhic') },
    };
  });
}
