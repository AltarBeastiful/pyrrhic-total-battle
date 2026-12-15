/**
 * B-47, B-57: reads a battle report. Pure: text in, the few facts the importer needs out. The one format read is
 * `pyrrhic-v1` (parseV1.ts); everything else in the file is ignored on purpose.
 */
import { parseV1 } from './parseV1';

/** The `game_data` hashes and decoder versions this importer was tested against. */
export const TESTED_GAME_DATA: readonly string[] = ['88ab83f65253a51e'];
export const TESTED_DECODER_VERSIONS: readonly number[] = [3];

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

/** What the dragon gives the whole army: its level's line plus its grade's, as the report's own table says. */
export interface ReportDragon {
  armyStrength: number;
  armyHealth: number;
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
  /** Army strength, plus the strength against epic monsters the artifacts give. */
  strength: number;
  health: number;
  /** Chance to deal double damage, from effects alone (a unit's own base chance is not in it). */
  crit: number;
  /** The part of `strength` that only counts against an epic monster. */
  epicStrength: number;
}

export interface ReportStriker {
  unitId: number;
  name: string;
}

export interface ReportHit extends ReportStriker {
  /** The first hit on this type left no unit of it standing. */
  wiped: boolean;
}

export interface BattleReport {
  entryId: string;
  target: { name: string; level: number };
  /** In march slot order. */
  captains: ReportCaptain[];
  /** In captain slot order. */
  artifacts: ReportArtifact[];
  /** Your unit types in the order they struck in the first round, until one struck a second time. */
  strikeOrder: ReportStriker[];
  /** B-58: your unit types in the order the enemy first targeted them, never-targeted ones after. Absent in the old format. */
  hitOrder?: ReportHit[];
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

/** The refusal for anything that is not a report in the format this importer reads. */
export const NOT_A_REPORT = 'This file is not a battle report Pyrrhic reads.';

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
