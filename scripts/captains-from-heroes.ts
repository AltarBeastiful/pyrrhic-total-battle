/**
 * Captains built from the hosted `heroes` dataset (schema 3): each captain lists what every level gives, so the rate
 * per level is read from it, never typed, and what every star gives (the bonus AT that star, replacing the star
 * below it, which is how the app's ladder holds it: `stars[k - 1]` is the total at star k). The table's own rows
 * (hand-entered from TotalStack, with their star ladders) are kept untouched; a captain the table lacks is added.
 *
 * What the dataset does not say is not guessed: a captain with no star line, or one with a star line the ladder has no
 * place for (a stat or unit list its levels do not give, a condition, two lines for one stat), carries a ladder of
 * zeros and a note that says so, named in `unplacedStars`; a unit list no scope key matches (and no captain of the
 * table shares) and a stat the app has no place for leave the captain out, named in `unplaced`. A star's cost has
 * no place in the table and is not read.
 */
import type { BonusKey, CaptainProgression, CaptainRecord } from '../src/data/types.ts';

interface Effect {
  stat: string;
  unit_group: string | null;
  percent: number;
  condition: string | null;
}
/** The `heroes` dataset, schema 3, as far as it is read. */
export interface HeroesV3 {
  data: {
    items: Record<
      string,
      {
        id: number;
        name: string | null;
        levels: Record<string, Effect[]>;
        /** Star number "1".."7" to the bonus at that star; `{}` for a hero with none. The cost is not read. */
        stars: Record<string, { effects: Effect[] }>;
      }
    >;
    unit_groups: Record<string, number[]>;
  };
}

export interface UnplacedCaptain {
  id: number;
  name: string;
  why: string;
}

export interface StarComparison {
  captain: string;
  stat: string;
  /** In-game stars, 1 to 7: the ladder index plus one. */
  star: number;
  /** What the table holds, null when the table has no progression for the stat. */
  table: number | null;
  hosted: number;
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
function learnedScopes(heroes: HeroesV3, previous: readonly CaptainRecord[], scopes: ScopeTable): ScopeTable {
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

type Item = HeroesV3['data']['items'][string];
const STAR_COUNT = 7;

/** The members a line's unit list holds, `null` for the whole army; `undefined` when the dataset lacks the list. */
function scopeOf(heroes: HeroesV3, group: string | null): string | null | undefined {
  if (group === null) return null;
  const list = heroes.data.unit_groups[group];
  return list === undefined ? undefined : memberKey(list);
}

/**
 * What each star gives of one army stat on one unit list: the percent AT that star (the dataset's stars replace the
 * one below), 0 where the star names no such line. Lines are matched by stat and the list's member ids, never by
 * the list's id. A star line with no counterpart in the levels, a condition or a duplicate stops the whole captain.
 */
function starLadders(
  heroes: HeroesV3,
  item: Item,
  wanted: readonly Effect[],
): { ladders: Map<Effect, number[]>; any: boolean } | string {
  const ladders = new Map(wanted.map((effect) => [effect, Array.from({ length: STAR_COUNT }, () => 0)]));
  let any = false;
  for (const [number, star] of Object.entries(item.stars)) {
    const index = Number(number) - 1;
    const lines = star.effects.filter((line) => isArmyStat(line.stat));
    if (lines.length > 0 && !(Number.isInteger(index) && index >= 0 && index < STAR_COUNT))
      return `star ${number} is outside 1 to ${String(STAR_COUNT)}`;
    for (const line of lines) {
      const members = scopeOf(heroes, line.unit_group);
      if (line.condition !== null) return `star ${number}: ${line.stat} has a condition (${line.condition})`;
      if (members === undefined)
        return `star ${number}: ${line.stat} is on an unknown unit list ${String(line.unit_group)}`;
      const match = wanted.filter(
        (effect) => effect.stat === line.stat && scopeOf(heroes, effect.unit_group) === members,
      );
      const [target] = match;
      if (match.length !== 1 || target === undefined)
        return `star ${number}: ${line.stat} on unit list ${String(line.unit_group)} is not a stat and list its levels give`;
      const ladder = ladders.get(target);
      if (ladder === undefined || (ladder[index] ?? 0) !== 0)
        return `star ${number}: ${line.stat} is given twice`;
      ladder[index] = round(line.percent);
      any = true;
    }
  }
  return { ladders, any };
}

export function convertCaptains(
  heroes: HeroesV3,
  previous: readonly CaptainRecord[],
  scopes: ScopeTable,
): {
  rows: CaptainRecord[];
  added: string[];
  refreshed: string[];
  unplaced: UnplacedCaptain[];
  unplacedStars: UnplacedCaptain[];
} {
  const keyOf = { ...learnedScopes(heroes, previous, scopes), ...scopes };
  // A row this converter built before the dataset had stars (its note says so) is built again; any other is kept.
  const stale = (record: CaptainRecord): boolean => record.note === NO_STAR_NOTE;
  const kept = previous.filter((record) => !stale(record));
  const refreshing = new Set(previous.filter(stale).map((record) => record.id));
  const have = new Set(kept.map((record) => normal(record.name)));
  const added: CaptainRecord[] = [];
  const unplaced: UnplacedCaptain[] = [];
  const unplacedStars: UnplacedCaptain[] = [];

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
    const placedLines: { effect: Effect; progression: CaptainProgression }[] = [];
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
      placedLines.push({ effect, progression });
    }
    if (!placed) continue;
    if (armyStats.size > 0) {
      const found = starLadders(
        heroes,
        item,
        placedLines.map((line) => line.effect),
      );
      if (typeof found === 'string') {
        unplacedStars.push({ id: item.id, name: item.name, why: found });
        record.note = NO_STAR_NOTE;
      } else if (!found.any) record.note = NO_STAR_NOTE;
      else
        for (const { effect, progression } of placedLines)
          progression.stars = found.ladders.get(effect) ?? progression.stars;
    }
    added.push(record);
  }

  // A refreshed row that cannot be built again (the dataset dropped it) goes back as it was.
  const built = new Set(added.map((record) => record.id));
  const lost = previous.filter((record) => stale(record) && !built.has(record.id));
  const rows = [...kept, ...lost, ...added].sort((a, b) => a.id.localeCompare(b.id));
  unplacedStars.sort((a, b) => a.name.localeCompare(b.name));
  const ids = (list: readonly CaptainRecord[]): string[] => list.map((record) => record.id).sort();
  return {
    rows,
    added: ids(added.filter((record) => !refreshing.has(record.id))),
    refreshed: ids(added.filter((record) => refreshing.has(record.id))),
    unplaced,
    unplacedStars,
  };
}

const SPECIAL_STATS: Readonly<Record<string, string>> = {
  armyStrengthAgainstEpicMonsters: 'UNIT_POWER_EPIC_MONSTERS',
};
/** The hosted stats a table progression may be read from: Amanitore's group-march bonus is the `_IN_CLAN_MARCH` one. */
const READ_FROM: Readonly<Record<string, readonly string[]>> = {
  UNIT_POWER: ['UNIT_POWER', 'UNIT_POWER_IN_CLAN_MARCH'],
  UNIT_HEALTH: ['UNIT_HEALTH', 'UNIT_HEALTH_IN_CLAN_MARCH'],
};

/**
 * The star ladders the table holds against the hosted stars, one row per star of every stat either side has. The
 * table is only read: the owner decides which side the game agrees with.
 */
export function compareStars(
  heroes: HeroesV3,
  previous: readonly CaptainRecord[],
  scopes: ScopeTable,
): StarComparison[] {
  const keyOf = { ...learnedScopes(heroes, previous, scopes), ...scopes };
  const byName = new Map(previous.map((record) => [normal(record.name), record]));
  const out: StarComparison[] = [];
  for (const item of Object.values(heroes.data.items)) {
    const record = item.name === null ? undefined : byName.get(normal(item.name));
    if (record === undefined || item.name === null) continue;
    // Every army line the hosted stars name, by stat and list members, in the order they first appear.
    const hosted = new Map<
      string,
      { stat: string; key: BonusKey | undefined; units: number; stars: number[] }
    >();
    for (const [number, star] of Object.entries(item.stars)) {
      const index = Number(number) - 1;
      for (const line of star.effects) {
        if (
          !isArmyStat(line.stat) &&
          !/^UNIT_(POWER|HEALTH)/.test(line.stat) &&
          !Object.values(SPECIAL_STATS).includes(line.stat)
        )
          continue;
        const members = scopeOf(heroes, line.unit_group);
        const id = `${line.stat}|${String(members)}`;
        const one = hosted.get(id) ?? {
          stat: line.stat,
          key: members === null ? 'army' : members === undefined ? undefined : keyOf[members],
          units: line.unit_group === null ? 0 : (heroes.data.unit_groups[line.unit_group]?.length ?? 0),
          stars: Array.from({ length: STAR_COUNT }, () => 0),
        };
        one.stars[index] = round(line.percent);
        hosted.set(id, one);
      }
    }
    const tableRows: { label: string; stat: string; progression: { key: string; stars: number[] } }[] = [];
    if (record.strength)
      tableRows.push({ label: 'strength', stat: 'UNIT_POWER', progression: record.strength });
    if (record.health) tableRows.push({ label: 'health', stat: 'UNIT_HEALTH', progression: record.health });
    if (record.special)
      tableRows.push({
        label: record.special.key,
        stat: SPECIAL_STATS[record.special.key] ?? record.special.key,
        progression: record.special,
      });
    if (record.againstPlayers?.strength)
      tableRows.push({
        label: 'strength vs players',
        stat: 'UNIT_POWER_PVP',
        progression: record.againstPlayers.strength,
      });
    if (record.againstPlayers?.health)
      tableRows.push({
        label: 'health vs players',
        stat: 'UNIT_HEALTH_PVP',
        progression: record.againstPlayers.health,
      });
    const used = new Set<string>();
    const push = (label: string, table: number[] | null, stars: number[]): void => {
      for (let index = 0; index < STAR_COUNT; index++)
        out.push({
          captain: item.name ?? '',
          stat: label,
          star: index + 1,
          table: table === null ? null : (table[index] ?? 0),
          hosted: stars[index] ?? 0,
        });
    };
    for (const row of tableRows) {
      const reads = READ_FROM[row.stat] ?? [row.stat];
      const candidates = [...hosted.entries()].filter(([, one]) => reads.includes(one.stat));
      const [id, one] = candidates.find(([, c]) => c.key === row.progression.key) ?? candidates[0] ?? [];
      if (id !== undefined) used.add(id);
      push(row.label, row.progression.stars, one?.stars ?? Array.from({ length: STAR_COUNT }, () => 0));
    }
    for (const [id, one] of hosted)
      if (!used.has(id) && one.stars.some((value) => value !== 0))
        push(`${one.stat} (${one.key ?? `list of ${String(one.units)} units, no key`})`, null, one.stars);
  }
  return out;
}
