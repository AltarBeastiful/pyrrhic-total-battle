/**
 * B-47: an artifact of the report as the account's own entry. The level is the report's; the star is the
 * segment-th rung of the artifact's star ladder; a random line is the option and rarity whose game values equal
 * the report's stats (the report names no option, only what the line gives).
 */
import { artifacts as artifactTable } from '@/data';
import type { ArtifactRecord } from '@/data';
import type { ArtifactLine } from '@/state/schema';

import type { ReportArtifact, ReportStat } from './parse';

/** The report's stat names in the key path the data tables use. */
const STAT_PATH: Record<string, string> = {
  UNIT_POWER: 'strength.army',
  UNIT_HEALTH: 'health.army',
  UNIT_POWER_PVP: 'againstPlayers.strength.army',
  UNIT_HEALTH_PVP: 'againstPlayers.health.army',
  UNIT_POWER_EPIC_MONSTERS: 'special.armyStrengthAgainstEpicMonsters',
  MARCH_SPEED_PVE: 'unused.marchSpeed',
};

const plain = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '');

function flatten(value: unknown, path = ''): Record<string, number> {
  if (typeof value === 'number') return { [path]: value };
  if (typeof value !== 'object' || value === null) return {};
  return Object.entries(value).reduce<Record<string, number>>(
    (flat, [key, inner]) => ({ ...flat, ...flatten(inner, path === '' ? key : `${path}.${key}`) }),
    {},
  );
}

const sameFlat = (a: Record<string, number>, b: Record<string, number>): boolean => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};

export const artifactRecordOf = (name: string): ArtifactRecord | undefined =>
  artifactTable.find((record) => plain(record.name) === plain(name));

/** The option and rarity a report line is, or null when this artifact has no such line. */
export function lineOf(record: ArtifactRecord, stats: readonly ReportStat[]): ArtifactLine {
  const wanted: Record<string, number> = {};
  for (const { stat, percent } of stats) {
    const path = STAT_PATH[stat];
    if (path === undefined) return null;
    wanted[path] = percent;
  }
  for (const option of record.randomOptions ?? []) {
    for (const [rarity, values] of Object.entries(option.values)) {
      if (sameFlat(flatten(values), wanted)) {
        return { option: option.id, rarity: rarity as 'rare' | 'epic' | 'legendary' };
      }
    }
  }
  return null;
}

/** The star key for an unlocked segment count: the ladder lists one rung per segment. */
export const starOf = (record: ArtifactRecord, segment: number): string | undefined =>
  Object.keys(record.stars)[Math.max(0, segment - 1)];

export function entryFields(report: ReportArtifact, record: ArtifactRecord): { level: number; star: string; lines?: ArtifactLine[] } {
  const star = starOf(record, report.segment) ?? '0.1';
  const lines: ArtifactLine[] = [];
  for (const { line, stats } of report.lines) lines[line - 1] = lineOf(record, stats);
  const filled = Array.from(lines, (roll) => roll ?? null);
  return filled.some((roll) => roll !== null) ? { level: report.level, star, lines: filled } : { level: report.level, star };
}
