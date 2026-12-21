/**
 * Captains built from the hosted `heroes` dataset (schema 2): each captain lists what every level gives, so the rate
 * per level is read from it, never typed. The table's own rows (hand-entered from TotalStack, with their star ladders)
 * are kept untouched; a captain the table lacks is added.
 *
 * What the dataset does not say is not guessed: it holds no star bonus, so an added captain carries a ladder of
 * zeros and a note that says so; a unit list no scope key matches (and no captain of the table shares) and a stat
 * the app has no place for leave the captain out, named in `unplaced`.
 */
import type { BonusKey, CaptainProgression, CaptainRecord } from '../src/data/types.ts';

interface Effect {
  stat: string;
  unit_group: string | null;
  percent: number;
  condition: string | null;
}
/** The `heroes` dataset, schema 2, as far as it is read. */
export interface HeroesV2 {
  data: {
    items: Record<string, { id: number; name: string | null; levels: Record<string, Effect[]> }>;
    unit_groups: Record<string, number[]>;
  };
}

export interface UnplacedCaptain {
  id: number;
  name: string;
  why: string;
}

export const NO_STAR_NOTE = 'Star bonuses are not in the game data yet: only the level counts.';

const ZERO_STARS = [0, 0, 0, 0, 0, 0, 0];
const STATS = {
  UNIT_POWER: { stat: 'strength', against: false },
  UNIT_HEALTH: { stat: 'health', against: false },
  UNIT_POWER_PVP: { stat: 'strength', against: true },
  UNIT_HEALTH_PVP: { stat: 'health', against: true },
} as const;
/** Stats that do not touch the army: a captain with only these has no row but its name. */
const isArmyStat = (stat: string): boolean => /^UNIT_(POWER|HEALTH|CRIT|DOUBLE)/.test(stat);

/** A unit list scope table, as `data-fetch.ts` keys it: the member ids of a list, sorted, without repeats. */
type ScopeTable = Record<string, BonusKey>;
const memberKey = (units: readonly number[]): string => [...new Set(units)].sort((a, b) => a - b).join(',');

const round = (value: number): number => Math.round(value * 1e6) / 1e6;
const slug = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const normal = (name: string): string => name.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * The scope key of each unit list the table's own captains reach, so a list the scopes do not know (the monsters')
 * is read as the key the table already gives it. Only a captain whose stat has one line on one list teaches it.
 */
function learnedScopes(heroes: HeroesV2, previous: readonly CaptainRecord[], scopes: ScopeTable): ScopeTable {
  const learned: ScopeTable = {};
  const byName = new Map(previous.map((record) => [normal(record.name), record]));
  for (const item of Object.values(heroes.data.items)) {
    const record = item.name === null ? undefined : byName.get(normal(item.name));
    const first = item.levels['1'] ?? [];
    if (record === undefined) continue;
    for (const [hostedStat, table] of [
      ['UNIT_POWER', record.strength],
      ['UNIT_HEALTH', record.health],
    ] as const) {
      const lines = first.filter((effect) => effect.stat === hostedStat);
      const [only] = lines;
      if (table === undefined || lines.length !== 1 || only?.unit_group == null) continue;
      const list = heroes.data.unit_groups[only.unit_group];
      if (list === undefined) continue;
      const members = memberKey(list);
      const known = scopes[members] ?? learned[members];
      if (known !== undefined && known !== table.key)
        throw new Error(
          `${record.name}: the table reads unit list ${only.unit_group} as ${table.key}, the scopes as ${known}`,
        );
      learned[members] = table.key;
    }
  }
  return learned;
}

export function convertCaptains(
  heroes: HeroesV2,
  previous: readonly CaptainRecord[],
  scopes: ScopeTable,
): { rows: CaptainRecord[]; added: string[]; unplaced: UnplacedCaptain[] } {
  const keyOf = { ...learnedScopes(heroes, previous, scopes), ...scopes };
  const have = new Set(previous.map((record) => normal(record.name)));
  const added: CaptainRecord[] = [];
  const unplaced: UnplacedCaptain[] = [];

  for (const item of Object.values(heroes.data.items)) {
    if (item.name === null || have.has(normal(item.name))) continue;
    const levels = Object.keys(item.levels)
      .map(Number)
      .sort((a, b) => a - b);
    // A captain whose every level is empty has no effect: the import lists it as quiet, it is no row.
    if (levels.every((level) => (item.levels[String(level)] ?? []).length === 0)) continue;
    const id = slug(item.name);
    const stop = (why: string): void => {
      unplaced.push({ id: item.id, name: item.name ?? '', why });
    };
    const record: CaptainRecord = { id, name: item.name };
    let placed = true;
    const first = item.levels['1'] ?? [];
    const armyStats = new Set<string>();
    for (const effect of first) {
      if (!isArmyStat(effect.stat)) continue;
      armyStats.add(effect.stat);
      const stat = STATS[effect.stat as keyof typeof STATS];
      if (stat === undefined) {
        stop(`${effect.stat} is a stat the table has no place for`);
        placed = false;
        break;
      }
      if (effect.condition !== null) {
        stop(`${effect.stat} has a condition (${effect.condition})`);
        placed = false;
        break;
      }
      let key: BonusKey | undefined = 'army';
      if (effect.unit_group !== null) {
        const list = heroes.data.unit_groups[effect.unit_group];
        key = list === undefined ? undefined : keyOf[memberKey(list)];
        if (key === undefined) {
          stop(
            `${effect.stat} is on unit list ${effect.unit_group} (${String(list?.length ?? 0)} units), which has no scope key`,
          );
          placed = false;
          break;
        }
      }
      const perLevel = round(effect.percent);
      for (const level of levels) {
        const line = (item.levels[String(level)] ?? []).find(
          (one) => one.stat === effect.stat && one.unit_group === effect.unit_group,
        );
        if (line === undefined || Math.abs(line.percent - perLevel * level) > 1e-6) {
          stop(
            `${effect.stat} at level ${String(level)} is ${String(line?.percent)}, not level 1 × ${String(level)}: the table holds a rate per level`,
          );
          placed = false;
          break;
        }
      }
      if (!placed) break;
      const progression: CaptainProgression = { key, perLevel, stars: [...ZERO_STARS] };
      if (stat.against) record.againstPlayers = { ...record.againstPlayers, [stat.stat]: progression };
      else record[stat.stat] = progression;
    }
    if (!placed) continue;
    if (armyStats.size > 0) record.note = NO_STAR_NOTE;
    added.push(record);
  }

  const rows = [...previous, ...added].sort((a, b) => a.id.localeCompare(b.id));
  return { rows, added: added.map((record) => record.id).sort(), unplaced };
}
