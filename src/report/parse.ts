/**
 * B-47, B-57: reads a battle report. Pure: text in, the few facts the importer needs out. The one format read is
 * `pyrrhic-v1` (parseV1.ts); everything else in the file is ignored on purpose.
 */
import { NOT_A_REPORT } from './constants';
import { parseV1 } from './parseV1';

export interface ReportCaptain {
  heroId: number;
  name: string;
  /** March slot, 1 first. */
  slot: number;
  level: number;
  /** In-game stars. */
  stars: number;
}

/** One stat a random line gives, as the report states it: the game's stat name and the percentage. */
export interface ReportStat {
  stat: string;
  percent: number;
}

export interface ReportArtifact {
  name: string;
  /** The captain slot of the hero that carries it, so artifacts follow the captains' order. */
  slot: number;
  level: number;
  /** Star segments unlocked, 1 for the first. */
  segment: number;
  /** Random line k (1 first) as the stats it gives. */
  lines: { line: number; stats: ReportStat[] }[];
}

/** The dragon's level and grade; what they give comes from the game table (`dragons.json`). */
export interface ReportDragon {
  level: number;
  grade: number;
}

/** A stat of a piece of equipment, with the family of units it reaches (derived from the units it applies to). */
export interface PieceStat extends ReportStat {
  family: string;
}

export interface ReportPiece {
  name: string;
  tier: number;
  stats: PieceStat[];
  /** Where it is worn: the wearer and the report's slot id. */
  slot: string;
}

/** What the report's effects give one unit of the army, in percent as the game states them. */
export interface ReportUnitBonus {
  unitId: number;
  name: string;
  /** How many of this type marched; 0 when the report does not say. */
  count: number;
  /** Army strength alone; the strength against epic monsters is {@link epicStrength}. */
  strength: number;
  health: number;
  /** Chance to deal double damage, from effects alone (a unit's own base chance is not in it). */
  crit: number;
  /** Strength that only counts against an epic monster; not part of `strength`. */
  epicStrength: number;
  /** B-75: the unit's own strength and health in the report, before any bonus. */
  baseStrength: number;
  baseHealth: number;
  /** Every effect behind the figures above. */
  sources: ReportSource[];
}

/** One effect's part of a unit's strength, strength against epic monsters, health or double damage chance. */
export interface ReportSource {
  effectId: number;
  name: string;
  stat: 'strength' | 'epic' | 'health' | 'crit';
  percent: number;
}

/** One hit of the battle: `side` A is ours. */
export interface ReportStep {
  side: 'A' | 'D';
  striker: number;
  target: number | null;
  strikers: number;
  damage: number;
  /** The part of `damage` from strength against the target. */
  bonusDamage: number;
  critDamage: number;
  /** Units of the target left standing; null when the report does not say. */
  countAfter: number | null;
}

/** What {@link measureUnlisted} reads of one unit of the army; the listed figures are the report's totals. */
export interface MeasuredUnit {
  unitId: number;
  count: number;
  baseStrength: number;
  baseHealth: number;
  /** Strength listed, against epic monsters included. */
  listedStrength: number;
  listedHealth: number;
}

export interface ReportHit {
  unitId: number;
  name: string;
  /** Some hit on this type left no unit of it standing. */
  wiped: boolean;
}

export interface BattleReport {
  entryId: string;
  target: { name: string; level: number };
  /** When the battle was fought, in Unix seconds; null when the report does not say. */
  fought: number | null;
  /** B-75: the battle's hits, in order. */
  steps: ReportStep[];
  /** In march slot order. */
  captains: ReportCaptain[];
  /** In captain slot order. */
  artifacts: ReportArtifact[];
  /** B-58: your unit types in the order the enemy first targeted them, never-targeted ones after. */
  hitOrder: ReportHit[];
  /** One per unit type of the army, in the report's order. */
  unitBonuses: ReportUnitBonus[];
  /** Every piece worn, as often as it is worn. */
  equipment: ReportPiece[];
  /** Null when the march had no dragon. */
  dragon: ReportDragon | null;
  /** Things worth saying that do not stop the import. */
  warnings: string[];
}

export type ParsedReport = { ok: true; report: BattleReport } | { ok: false; reason: string };

export function parseReport(text: string): ParsedReport {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: NOT_A_REPORT };
  }
  if ((json as { format?: unknown } | null)?.format !== 'pyrrhic-v1')
    return { ok: false, reason: NOT_A_REPORT };
  return parseV1(json);
}
