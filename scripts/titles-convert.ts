/**
 * B-93: the crypts server's `titles` dataset (schema 1) becomes `titles.json`, keyed by the game's title id.
 * Army effects are mapped as equipment is (UNIT_POWER strength, UNIT_HEALTH health, UNIT_CRIT double-damage chance, by
 * exact unit list); UNIT_POWER_PVP and UNIT_HEALTH_PVP the same way into `againstPlayers` (Prime Arena only, as
 * artifacts); every other stat is dropped and counted by name. A title with no army stat stays a known row with
 * an empty bonus; the two nameless internal titles are not rows. The hand-entered titles keep their string ids as
 * aliases of the game id they match by name; one with no server match keeps its own row and is reported.
 */
import type { BonusContribution, TitleRecord } from '../src/data/types.ts';

import { figuresOf, SCOPES, type GameDataset, type ScopeTable, type Unmapped } from './data-fetch.ts';

const ARMY_STATS = new Set(['UNIT_POWER', 'UNIT_HEALTH', 'UNIT_CRIT']);
/** The stats against other players that are kept (Prime Arena only), and the army stat each reads as. */
const PVP_STATS: Record<string, string> = { UNIT_POWER_PVP: 'UNIT_POWER', UNIT_HEALTH_PVP: 'UNIT_HEALTH' };

/**
 * The chance to strike two squads is an effect with no figure of its own (its percent is 0): the game states it
 * only in the description, in a few fixed sentences. Anything else with that stat (a crypt explored twice, a chance
 * "when attacking") is not read.
 */
const STRIKE_TWO =
  /^\+(\d+(?:\.\d+)?)% chance (?:for (?:your whole army|the whole army|all troops) )?to (?:strike|attack) two squads\.?$/;

const strikeTwoSquads = (description: string | null | undefined): number | undefined => {
  let total: number | undefined;
  for (const line of (description ?? '').split(/\\n|\n/)) {
    const match = STRIKE_TWO.exec(line.trim());
    if (match?.[1] !== undefined) total = (total ?? 0) + Number(match[1]);
  }
  return total;
};

const sameName = (name: string): string => name.trim().toLowerCase().replace(/\s+/g, ' ');

const byGameId = (a: TitleRecord, b: TitleRecord): number => {
  const [x, y] = [Number(a.id), Number(b.id)];
  if (Number.isNaN(x) && Number.isNaN(y)) return a.id.localeCompare(b.id);
  if (Number.isNaN(x)) return 1;
  if (Number.isNaN(y)) return -1;
  return x - y;
};

export interface ConvertedTitles {
  rows: TitleRecord[];
  unmapped: Unmapped[];
  /** The stats dropped as not army stats, and how many titles carried each. */
  dropped: Record<string, number>;
  /** Hand-entered title ids with no server match: their rows are kept as they were. */
  unmatched: string[];
}

/** `previous` is the table as committed: it supplies the aliases and the rows the server no longer names. */
export function convertTitles(
  dataset: GameDataset,
  previous: readonly TitleRecord[] = [],
  scopes: ScopeTable = SCOPES,
): ConvertedTitles {
  const unmapped = new Map<string, Set<number>>();
  const unmappedPvp = new Map<string, Set<number>>();
  const droppedBy = new Map<string, Set<number>>();
  const rows: TitleRecord[] = [];
  const idByName = new Map<string, string>();
  for (const item of Object.values(dataset.data.items)) {
    if (item.name === null || item.name === undefined || item.name === '') continue;
    const bonus = figuresOf(item, dataset.data.unit_groups, scopes, unmapped) as BonusContribution;
    const strike = strikeTwoSquads(item.description);
    if (strike !== undefined && item.effects.some((e) => e.stat === 'UNIT_DOUBLE_TURN_PROBABILITY'))
      bonus.special = { ...bonus.special, strikeTwoSquadsChance: strike };
    const against = figuresOf(
      {
        ...item,
        effects: item.effects.flatMap((e) => {
          const stat = PVP_STATS[e.stat];
          return stat === undefined ? [] : [{ ...e, stat }];
        }),
      },
      dataset.data.unit_groups,
      scopes,
      unmappedPvp,
    ) as Pick<BonusContribution, 'health' | 'strength'>;
    for (const effect of item.effects) {
      if (ARMY_STATS.has(effect.stat) || effect.stat in PVP_STATS) continue;
      if (effect.stat === 'UNIT_DOUBLE_TURN_PROBABILITY' && strike !== undefined) continue;
      const seen = droppedBy.get(effect.stat) ?? new Set<number>();
      seen.add(item.id);
      droppedBy.set(effect.stat, seen);
    }
    const id = String(item.id);
    rows.push({
      id,
      name: item.name,
      bonus,
      ...(Object.keys(against).length === 0 ? {} : { againstPlayers: against }),
    });
    const key = sameName(item.name);
    const known = idByName.get(key);
    if (known === undefined || Number(id) < Number(known)) idByName.set(key, id);
  }

  const aliases = new Map<string, string[]>();
  const kept: TitleRecord[] = [];
  const unmatched: string[] = [];
  const hasRow = new Set(rows.map((row) => row.id));
  for (const old of previous) {
    const target = hasRow.has(old.id) ? old.id : idByName.get(sameName(old.name));
    if (target === undefined) {
      kept.push(old);
      unmatched.push(old.id);
      continue;
    }
    const list = aliases.get(target) ?? [];
    if (old.id !== target) list.push(old.id);
    list.push(...(old.aliases ?? []));
    aliases.set(target, list);
  }
  const withAliases = rows.map((row) => {
    const list = [...new Set(aliases.get(row.id) ?? [])].sort();
    if (list.length === 0) return row;
    const { id, name, ...rest } = row;
    return { id, name, aliases: list, ...rest };
  });

  // An unplaced unit list against players is reported under the stat the game names.
  for (const [key, ids] of unmappedPvp) unmapped.set(`${key}_PVP`, ids);
  const report: Unmapped[] = [...unmapped.entries()]
    .map(([key, ids]) => {
      const [group, units, stat] = key.split('\u0000') as [string, string, string];
      return { group, units, stat, pieces: ids.size };
    })
    .sort((a, b) => a.group.localeCompare(b.group) || a.stat.localeCompare(b.stat));
  const dropped = Object.fromEntries(
    [...droppedBy.entries()]
      .map(([stat, ids]) => [stat, ids.size] as const)
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  return {
    rows: [...withAliases, ...kept].sort(byGameId),
    unmapped: report,
    dropped,
    unmatched: unmatched.sort(),
  };
}
