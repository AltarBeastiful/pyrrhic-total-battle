/**
 * B-47: which of the account's equipment entries the report's pieces are. Pyrrhic keeps equipment as named sets
 * at a quality, not as pieces with a tier, and the report's ids correlate with nothing here, so a piece is matched
 * by what it gives: the same stats over the same family of units, with the same values as one quality of a set.
 * Nothing is ever added; a piece with no entry in the account is counted as not found.
 */
import { equipment as equipmentTable } from '@/data';
import type { EquipmentRecord, Quality } from '@/data';
import type { ProfileSources } from '@/state/schema';

import type { ReportPiece } from './parse';

/** How many unit types an effect applies to, and so which family it is. */
const FAMILY: Record<number, string> = {
  135: 'guardsmen',
  61: 'specialist',
  260: 'melee',
  176: 'ranged',
  171: 'mounted',
  124: 'flying',
};

/** The double damage chance key of the families that have one. */
const CRIT: Record<string, string> = {
  guardsmen: 'guardsmenDoubleDamageChance',
  specialist: 'specialistsDoubleDamageChance',
};

type Flat = Record<string, number>;

/** A piece as the data tables would write it, or null when a stat of it has no home there. */
export function signatureOf(piece: ReportPiece): Flat | null {
  const flat: Flat = {};
  for (const { stat, percent, total } of piece.stats) {
    const family = total === null ? undefined : FAMILY[total];
    if (family === undefined) return null;
    if (stat === 'UNIT_POWER') flat[`strength.${family}`] = percent;
    else if (stat === 'UNIT_HEALTH') flat[`health.${family}`] = percent;
    else if (stat === 'UNIT_CRIT' && CRIT[family] !== undefined) flat[`special.${CRIT[family]}`] = percent;
    else return null;
  }
  return Object.keys(flat).length === 0 ? null : flat;
}

function recordFlat(contribution: EquipmentRecord['byQuality'][Quality]): Flat {
  const flat: Flat = {};
  for (const group of ['health', 'strength', 'special'] as const) {
    for (const [key, value] of Object.entries(contribution?.[group] ?? {})) flat[`${group}.${key}`] = value;
  }
  return flat;
}

const same = (a: Flat, b: Flat): boolean => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};

/** The (set, quality) pairs a piece can be, by value. */
function candidates(piece: ReportPiece): { equipmentId: string; quality: string }[] {
  const wanted = signatureOf(piece);
  if (wanted === null) return [];
  return equipmentTable.flatMap((record) =>
    (Object.entries(record.byQuality) as [Quality, EquipmentRecord['byQuality'][Quality]][])
      .filter(([, contribution]) => same(recordFlat(contribution), wanted))
      .map(([quality]) => ({ equipmentId: record.id, quality })),
  );
}

export interface EquipmentMatch {
  /** Entry ids to switch on, one per piece matched. */
  entryIds: string[];
  /** Pieces worn in the report. */
  worn: number;
  /** Pieces with no entry in the account. */
  missing: number;
}

/** Prefer an entry already switched on, then one in a set the choice already uses. */
export function matchEquipment(
  pieces: readonly ReportPiece[],
  roster: ProfileSources['equipment'],
  switchedOn: readonly string[],
): EquipmentMatch {
  const taken = new Set<string>();
  const sets = new Set<string>();
  for (const piece of pieces) {
    const wanted = candidates(piece);
    const free = roster.filter(
      (entry) =>
        !taken.has(entry.id) &&
        wanted.some((w) => w.equipmentId === entry.equipmentId && w.quality === entry.quality),
    );
    const rank = (entry: (typeof roster)[number]): number =>
      (switchedOn.includes(entry.id) ? 2 : 0) + (entry.setId !== undefined && sets.has(entry.setId) ? 1 : 0);
    const best = [...free].sort((a, b) => rank(b) - rank(a))[0];
    if (best === undefined) continue;
    taken.add(best.id);
    if (best.setId !== undefined) sets.add(best.setId);
  }
  return { entryIds: [...taken], worn: pieces.length, missing: pieces.length - taken.size };
}
