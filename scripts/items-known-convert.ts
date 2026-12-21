/**
 * What the hosted data knows that no table holds, so that the import can tell a quiet line or a gap from an id the
 * data does not know (`itemsKnown.json`): artifacts and equipment pieces with no row, and captains with no effect.
 * With no army stat such a line is quiet and says what it gives; with one it is a gap, on a unit list the app has no
 * scope for, with the member count(s). A captain is listed only when the data shows every level empty; one with an
 * effect is a row of `captains.json` (`captains-from-heroes.ts`) or, when it could not be placed, stays unknown.
 */
import type { ItemsKnown } from '../src/data/types.ts';

import type { HeroesV2 } from './captains-from-heroes.ts';
import type { GameDataset } from './data-fetch.ts';

const ARMY_STATS = new Set(['UNIT_POWER', 'UNIT_HEALTH', 'UNIT_CRIT', 'UNIT_DOUBLE_TURN_PROBABILITY']);

/** The `heroes_artifacts` dataset, as far as it is read: an effect names its unit list by size only. */
export interface ArtifactsDataset {
  data: {
    artifacts: {
      name: string;
      levels: { effects: { typeName: string; affected: number }[] }[];
      stars?: { effects?: { typeName: string; affected: number }[] }[];
    }[];
  };
}
/** The `heroes` dataset, schema 2: each level's effect lines, empty when the level gives nothing. */
export type HeroesDataset = HeroesV2;

interface Effects {
  stats: string[];
  /** Member counts of the unit lists the army stats act on. */
  units: number[];
}

/** `gives` for a line with no army stat, `units` for one with; never both. */
function said({ stats, units }: Effects): { gives?: string[]; units?: number[] } {
  if (stats.some((stat) => ARMY_STATS.has(stat))) return { units: [...new Set(units)].sort((a, b) => a - b) };
  const gives = [...new Set(stats)].sort();
  return gives.length === 0 ? {} : { gives };
}

export function convertItemsKnown(input: {
  artifacts: ArtifactsDataset;
  equipment: GameDataset;
  heroes: HeroesDataset;
  /** The names of the artifact table and the ids of the equipment table: those are placed by the import. */
  artifactNames: readonly string[];
  equipmentIds: ReadonlySet<number>;
}): ItemsKnown {
  const key = (name: string) => name.trim().toLowerCase();
  const tabled = new Set(input.artifactNames.map(key));
  const artifacts = input.artifacts.data.artifacts
    .filter((artifact) => !tabled.has(key(artifact.name)))
    .map((artifact) => {
      const effects = [...artifact.levels, ...(artifact.stars ?? [])].flatMap((row) => row.effects ?? []);
      return {
        name: artifact.name,
        ...said({
          stats: effects.map((e) => e.typeName),
          units: effects.filter((e) => ARMY_STATS.has(e.typeName)).map((e) => e.affected),
        }),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const { items, unit_groups: groups } = input.equipment.data;
  const pieces = new Map<string, ItemsKnown['equipment'][number]>();
  for (const item of Object.values(items).sort((a, b) => a.id - b.id)) {
    if (input.equipmentIds.has(item.id)) continue;
    const army = item.effects.filter((e) => ARMY_STATS.has(e.stat));
    const what = said({
      stats: item.effects.map((e) => e.stat),
      // No unit list is the whole army, which the tables hold: such a piece is never here.
      units: army.flatMap((e) => (e.unit_group === null ? [] : [groups[e.unit_group]?.length ?? 0])),
    });
    const group = JSON.stringify(what);
    const entry = pieces.get(group) ?? { ...what, pieces: [] };
    entry.pieces.push({ id: item.id, name: item.name });
    pieces.set(group, entry);
  }

  const captains = Object.values(input.heroes.data.items)
    .filter((hero) => Object.values(hero.levels).every((effects) => effects.length === 0))
    .map((hero) => hero.id)
    .sort((a, b) => a - b);

  return {
    artifacts,
    equipment: [...pieces.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, entry]) => entry),
    captains,
  };
}
