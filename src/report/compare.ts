/**
 * B-47: the Bonuses tab's numbers. For every unit type the report's army fought with, what the report's effects
 * gave it (strength, health, chance to deal double damage) against what Pyrrhic gives it for the same march once
 * the report's setup is applied. Percentages as the game states them; a gap is the report minus Pyrrhic.
 */
import { getUnits } from '@/data';
import { healthPercent, strengthPercent } from '@/engine';
import type { BonusTotals, UnitDef } from '@/engine/types';

import type { ReportUnitBonus } from './parse';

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
  report: Triple;
  /** Null when Pyrrhic has no unit of this name. */
  pyrrhic: Triple | null;
}

const CRIT_KEY = {
  guardsmen: 'guardsmenDoubleDamageChance',
  specialist: 'specialistsDoubleDamageChance',
  engineers: 'engineersDoubleDamageChance',
  monster: 'monstersDoubleDamageChance',
} as const;

const plain = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '');

function pyrrhicTriple(unit: UnitDef, totals: BonusTotals, epic: boolean): Triple {
  const groupKey = unit.group === undefined ? undefined : (CRIT_KEY as Record<string, string | undefined>)[unit.group];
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
    const unit = sheets.find((candidate) => plain(candidate.name) === plain(bonus.name));
    return {
      unitId: bonus.unitId,
      name: bonus.name,
      category: unit?.category ?? 'other',
      report: { strength: bonus.strength, health: bonus.health, crit: bonus.crit },
      pyrrhic: unit === undefined ? null : pyrrhicTriple(unit, totals, epic),
    };
  });
}
