/**
 * B-47: which of the account's equipment entries the report's pieces are. Pyrrhic keeps equipment as named sets
 * at a quality, not as pieces with a tier, and the report's ids correlate with nothing here, so a piece is matched
 * by what it gives: the same stats over the same family of units, with the same values as one quality of a set.
 * Nothing is ever added; a piece with no entry in the account is counted as not found.
 */
import { equipmentRecordOf } from '@/data';
import type { BonusContribution } from '@/data';
import type { ProfileSources } from '@/state/schema';

import type { ReportPiece } from './parse';
import { sameFlat as same } from './names';

/** The double damage chance key of the families that have one. */
const CRIT: Record<string, string> = {
  guardsmen: 'guardsmenDoubleDamageChance',
  specialist: 'specialistsDoubleDamageChance',
};

type Flat = Record<string, number>;

/** A piece as the data tables would write it, or null when a stat of it has no home there. */
export function signatureOf(piece: ReportPiece): Flat | null {
  const flat: Flat = {};
  for (const { stat, percent, family } of piece.stats) {
    if (stat === 'UNIT_POWER') flat[`strength.${family}`] = percent;
    else if (stat === 'UNIT_HEALTH') flat[`health.${family}`] = percent;
    else if (stat === 'UNIT_CRIT' && CRIT[family] !== undefined) flat[`special.${CRIT[family]}`] = percent;
    else return null;
  }
  return Object.keys(flat).length === 0 ? null : flat;
}

function recordFlat(contribution: BonusContribution | undefined): Flat {
  const flat: Flat = {};
  for (const group of ['health', 'strength', 'special'] as const) {
    for (const [key, value] of Object.entries(contribution?.[group] ?? {})) flat[`${group}.${key}`] = value;
  }
  return flat;
}

/** Whether this entry, at its quality, gives exactly what the report's piece gives. */
function gives(entry: ProfileSources['equipment'][number], wanted: Flat): boolean {
  return same(recordFlat(equipmentRecordOf(entry.equipmentId)?.byQuality[entry.quality]), wanted);
}

export interface EquipmentMatch {
  /** Entry ids to switch on, one per piece matched. */
  entryIds: string[];
  /** Pieces worn in the report. */
  worn: number;
  /** Pieces with no entry in the account. */
  missing: number;
  /** Those pieces themselves, for the owner to see which ones. */
  unmatched: ReportPiece[];
}

/** Prefer an entry already switched on, then one in a set the choice already uses. */
export function matchEquipment(
  pieces: readonly ReportPiece[],
  roster: ProfileSources['equipment'],
  switchedOn: readonly string[],
): EquipmentMatch {
  const taken = new Set<string>();
  const sets = new Set<string>();
  const unmatched: ReportPiece[] = [];
  for (const piece of pieces) {
    const wanted = signatureOf(piece);
    const free = roster.filter((entry) => !taken.has(entry.id) && wanted !== null && gives(entry, wanted));
    const rank = (entry: (typeof roster)[number]): number =>
      (switchedOn.includes(entry.id) ? 2 : 0) + (entry.setId !== undefined && sets.has(entry.setId) ? 1 : 0);
    const best = [...free].sort((a, b) => rank(b) - rank(a))[0];
    if (best === undefined) {
      unmatched.push(piece);
      continue;
    }
    taken.add(best.id);
    if (best.setId !== undefined) sets.add(best.setId);
  }
  return { entryIds: [...taken], worn: pieces.length, missing: pieces.length - taken.size, unmatched };
}
