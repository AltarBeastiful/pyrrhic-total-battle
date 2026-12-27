/**
 * `pnpm data:fetch` (B-76, ADR-0010): rebuilds `equipment.json`, `customizations.json`, `research.json` and
 * `researchKnown.json` (B-95, `research-from-talents.ts`) and the captains the app lacks (`captains-from-heroes.ts`) from the crypts server's game-data datasets, and records the build and hash it read in `version.json`. This is the only place the app's
 * tooling talks to the server, it only sends GET requests to the public game-data endpoints, and neither the tests
 * nor CI ever run it: the snapshot is committed.
 *
 * Stat mapping: UNIT_POWER is strength, UNIT_HEALTH health, UNIT_CRIT the double-damage chance. Every other stat
 * (speeds, storage, rewards...) is dropped, except TRAIT_BONUS, which becomes a matchup line (`traitMatchup`). An effect names a unit list (`unit_group`, a key of the dataset's
 * `unit_groups`; none means the whole army). A list is read as one of Pyrrhic's 13 scope keys only when it is exactly
 * a list the app knows (`SCOPES`, by its exact member ids). Any other list is never guessed: the script
 * prints it and what it would have carried.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { SCOPE_UNITS } from './game-unit-lists.ts';
import { canonicalText, TABLES_DIR } from './data-tables.ts';
import { convertTitles, type ConvertedTitles } from './titles-convert.ts';
import { convertCaptains, type UnplacedCaptain } from './captains-from-heroes.ts';
import { convertItemsKnown, type ArtifactsDataset, type HeroesDataset } from './items-known-convert.ts';
import { convertTalents, type ResearchBuild, type TalentsDataset } from './research-from-talents.ts';
import type {
  BonusKey,
  CaptainRecord,
  CustomizationRecord,
  CustomizationKind,
  DataVersion,
  EquipmentPiece,
  EquipmentSlot,
  GameDataVersion,
  ItemsKnown,
  MatchupBonus,
  ResearchKnown,
  ResearchRecord,
  Quality,
  SpecialKey,
  TitleRecord,
} from '../src/data/types.ts';
import { CUSTOMIZATION_KINDS, EQUIPMENT_SLOTS, QUALITIES } from '../src/data/types.ts';

/** The public endpoint the datasets are read from. */
export const GAME_DATA_BASE = 'https://crypts.92.5.91.253.sslip.io/api/gamedata';

/** The schema version of each dataset this converter reads. A dataset on another version stops the fetch. */
export const KNOWN_SCHEMAS: Readonly<Record<string, number>> = {
  customizations: 3,
  equipment: 2,
  heroes: 3,
  heroes_artifacts: 1,
  talents: 2,
  titles: 2,
};

/** A unit list, known by its exact members (see `memberKey`), and the scope key it is. */
export type ScopeTable = Record<string, BonusKey>;

/** The identity of a unit list: its member ids, sorted, without repeats. Size and ends alone never identify one. */
export const memberKey = (units: readonly number[]): string =>
  [...new Set(units)].sort((a, b) => a - b).join(',');

/** The game's unit lists the app has a scope key for, matched by member ids (`game-unit-lists.ts`). */
export const SCOPES: ScopeTable = Object.fromEntries(
  Object.entries(SCOPE_UNITS).map(([scope, units]) => [memberKey(units), scope as BonusKey]),
);

/** The double-damage key of each scope that has one. */
const CRIT_KEYS: Partial<Record<BonusKey, SpecialKey>> = {
  army: 'doubleDamageChance',
  guardsmen: 'guardsmenDoubleDamageChance',
  specialist: 'specialistsDoubleDamageChance',
  engineers: 'engineersDoubleDamageChance',
  monster: 'monstersDoubleDamageChance',
};

interface GameEffect {
  stat: string;
  unit_group: string | null;
  percent: number;
  /** The raw coefficient C (0 when none), added by the schemas of 2026-12-19. Read by nothing yet. */
  c?: number;
  condition: string | null;
}
interface GameItem {
  id: number;
  name: string;
  description?: string | null;
  slot?: string;
  quality_name?: string;
  kind?: string;
  set_id?: number | null;
  effects: GameEffect[];
  /** The tooltip lines as (label, value) pairs: the only place a trait bonus names its target. */
  shown?: [string, string][];
}
/** One dataset as the server serves it: an envelope around `data`. */
export interface GameDataset {
  dataset: string;
  schema_version: number;
  game_data: string;
  data: {
    items: Record<string, GameItem>;
    sets?: Record<string, { id: number; name: string }>;
    unit_groups: Record<string, number[]>;
  };
}

/** What a unit list or a stat carried that the tables have no place for. */
export interface Unmapped {
  group: string;
  /** `<count>:<first>:<last>` of the unit list. */
  units: string;
  stat: string;
  /** How many records carry it. */
  pieces: number;
}

interface Figures {
  health?: Partial<Record<BonusKey, number>>;
  strength?: Partial<Record<BonusKey, number>>;
  special?: Partial<Record<SpecialKey, number>>;
  matchup?: MatchupBonus[];
}

const signature = (units: number[]): string => `${units.length}:${units[0]}:${units[units.length - 1]}`;
const round = (value: number): number => Math.round(value * 1e6) / 1e6;

/**
 * The categories a trait bonus can name, as the tooltip words them ("Strength of melee units against mounted units").
 * Melee, ranged and mounted are read from Prime Arena reports (2026-12-27: every hit of every kind matched to the unit).
 * The Flying line ("flying units against mounted") is NOT: a Prime Arena hit of an Ice Phoenix on a Rider, with the
 * line on the piece, did 12 points less than the line would give, so it is reported and left out until the game shows it.
 */
const TRAIT_CATEGORIES = ['melee', 'ranged', 'mounted'] as const;
type TraitCategory = (typeof TRAIT_CATEGORIES)[number];
const isTraitCategory = (word: string): word is TraitCategory =>
  (TRAIT_CATEGORIES as readonly string[]).includes(word);

/**
 * A TRAIT_BONUS effect as a matchup line: its unit list is the attacking category, its target is read from the
 * tooltip's own words, and its value is the effect's C in tenths of a percent (C 170 shows "+17,0%"). The line is
 * given only when the list, the tooltip and the figure agree; otherwise it is `undefined` and never guessed.
 */
function traitMatchup(
  item: GameItem,
  effect: GameEffect,
  key: BonusKey | undefined,
): MatchupBonus | undefined {
  if (key === undefined || !isTraitCategory(key) || effect.condition !== null) return undefined;
  const c = effect.c ?? 0;
  if (!(c > 0)) return undefined;
  const lines = (item.shown ?? []).flatMap(([label, value]) => {
    const m = /^Strength of (\w+) units against (\w+) units$/.exec(label);
    return m === null ? [] : [{ attacker: m[1]!, target: m[2]!, value }];
  });
  const [line, ...more] = lines;
  if (line === undefined || more.length > 0 || line.attacker !== key || !isTraitCategory(line.target))
    return undefined;
  const value = round(c / 10);
  if (Number(line.value.replace(/^\+/, '').replace('%', '').replace(',', '.')) !== value) return undefined;
  return { attacker: key, target: line.target, value };
}

/** Reads the effects of one record into figures, and notes what it could not place. */
export function figuresOf(
  item: GameItem,
  unitGroups: GameDataset['data']['unit_groups'],
  scopes: ScopeTable,
  unmapped: Map<string, Set<number>>,
): Figures {
  const out: Figures = {};
  const note = (group: string, units: string, stat: string) => {
    const key = `${group}\u0000${units}\u0000${stat}`;
    const seen = unmapped.get(key) ?? new Set<number>();
    seen.add(item.id);
    unmapped.set(key, seen);
  };
  for (const effect of item.effects) {
    if (effect.stat === 'TRAIT_BONUS') {
      const group = effect.unit_group;
      const list = group === null ? undefined : unitGroups[group];
      const matchup = traitMatchup(item, effect, list === undefined ? undefined : scopes[memberKey(list)]);
      if (matchup !== undefined) out.matchup = [...(out.matchup ?? []), matchup];
      else note(group ?? 'army', list === undefined ? 'army' : signature(list), effect.stat);
      continue;
    }
    if (effect.stat !== 'UNIT_POWER' && effect.stat !== 'UNIT_HEALTH' && effect.stat !== 'UNIT_CRIT')
      continue;
    const group = effect.unit_group;
    let key: BonusKey | undefined = 'army';
    let units = 'army';
    if (group !== null) {
      const list = unitGroups[group];
      if (list === undefined)
        throw new Error(`${item.name} (${item.id}): unit list ${group} is not in the dataset`);
      units = signature(list);
      key = scopes[memberKey(list)];
    }
    if (key === undefined || effect.condition !== null) {
      note(
        group ?? 'army',
        effect.condition !== null ? `${units} when ${effect.condition}` : units,
        effect.stat,
      );
      continue;
    }
    if (effect.stat === 'UNIT_CRIT') {
      const special = CRIT_KEYS[key];
      if (special === undefined) {
        note(group ?? 'army', units, effect.stat);
        continue;
      }
      out.special = { ...out.special, [special]: round((out.special?.[special] ?? 0) + effect.percent) };
    } else {
      const stat = effect.stat === 'UNIT_POWER' ? 'strength' : 'health';
      out[stat] = { ...out[stat], [key]: round((out[stat]?.[key] ?? 0) + effect.percent) };
    }
  }
  return out;
}

const report = (unmapped: Map<string, Set<number>>): Unmapped[] =>
  [...unmapped.entries()]
    .map(([key, ids]) => {
      const [group, units, stat] = key.split('\u0000') as [string, string, string];
      return { group, units, stat, pieces: ids.size };
    })
    .sort((a, b) => a.group.localeCompare(b.group) || a.stat.localeCompare(b.stat));

const isEmpty = (figures: Figures): boolean =>
  figures.health === undefined &&
  figures.strength === undefined &&
  figures.special === undefined &&
  figures.matchup === undefined;

/** The game's pieces that give a health, strength or double-damage figure, by id. */
export function convertEquipment(
  dataset: GameDataset,
  scopes: ScopeTable = SCOPES,
): { rows: EquipmentPiece[]; unmapped: Unmapped[] } {
  const unmapped = new Map<string, Set<number>>();
  const rows: EquipmentPiece[] = [];
  for (const item of Object.values(dataset.data.items)) {
    const figures = figuresOf(item, dataset.data.unit_groups, scopes, unmapped);
    if (isEmpty(figures)) continue;
    const slot = item.slot as EquipmentSlot;
    const quality = item.quality_name as Quality;
    if (!EQUIPMENT_SLOTS.includes(slot))
      throw new Error(`${item.name} (${item.id}): unknown slot ${item.slot}`);
    if (!QUALITIES.includes(quality))
      throw new Error(`${item.name} (${item.id}): unknown quality ${item.quality_name}`);
    const setId = item.set_id ?? undefined;
    const setName = setId === undefined ? undefined : dataset.data.sets?.[String(setId)]?.name;
    if (setId !== undefined && setName === undefined)
      throw new Error(`${item.name} (${item.id}): unknown set ${setId}`);
    rows.push({
      id: item.id,
      name: item.name,
      slot,
      quality,
      ...(setId === undefined || setName === undefined ? {} : { setId, setName }),
      ...figures,
    });
  }
  return { rows: rows.sort((a, b) => a.id - b.id), unmapped: report(unmapped) };
}

/** Every frame, skin and clan appearance, with the bonus it gives where it gives one. */
export function convertCustomizations(
  dataset: GameDataset,
  scopes: ScopeTable = SCOPES,
): { rows: CustomizationRecord[]; unmapped: Unmapped[] } {
  const unmapped = new Map<string, Set<number>>();
  const rows: CustomizationRecord[] = [];
  for (const item of Object.values(dataset.data.items)) {
    const kind = item.kind as CustomizationKind;
    if (!CUSTOMIZATION_KINDS.includes(kind))
      throw new Error(`${item.name} (${item.id}): unknown kind ${item.kind}`);
    rows.push({
      id: item.id,
      kind,
      name: item.name,
      ...figuresOf(item, dataset.data.unit_groups, scopes, unmapped),
    });
  }
  return { rows: rows.sort((a, b) => a.id - b.id), unmapped: report(unmapped) };
}

export interface FetchedGameData {
  equipment: EquipmentPiece[];
  customizations: CustomizationRecord[];
  titles: TitleRecord[];
  /** Research and the ids the game knows besides it, built from the `talents` dataset (B-95). */
  research: ResearchRecord[];
  researchKnown: ResearchKnown;
  itemsKnown: ItemsKnown;
  /** Every captain of the table, those the hosted `heroes` dataset adds included (`captains-from-heroes.ts`). */
  captains: CaptainRecord[];
  captainReport: {
    added: string[];
    refreshed: string[];
    unplaced: UnplacedCaptain[];
    unplacedStars: UnplacedCaptain[];
  };
  researchReport: Pick<ResearchBuild, 'unplaced' | 'dropped'>;
  version: GameDataVersion;
  unmapped: { equipment: Unmapped[]; customizations: Unmapped[]; titles: Unmapped[] };
  /** What the titles conversion left out or could not match (B-93). */
  titleReport: Pick<ConvertedTitles, 'dropped' | 'unmatched'>;
}

interface IndexAnswer {
  build: string;
  game_data: string;
  datasets: Record<string, { url: string; schema_version: number }>;
}

/** Reads the index and the two datasets. `get` must issue a plain GET of the url it is given and nothing else. */
export async function fetchGameData(options: {
  base?: string;
  get: (url: string) => Promise<unknown>;
  scopes?: ScopeTable;
  /** The committed titles table: its hand-entered ids become aliases of the game ids. */
  previousTitles?: readonly TitleRecord[];
  /** The committed captains table: its rows are kept as they are, the hosted captains it lacks are added. */
  previousCaptains?: readonly CaptainRecord[];
  /** The artifact table's names: the artifacts the data knows besides them go to `itemsKnown.json`. */
  artifactNames?: readonly string[];
}): Promise<FetchedGameData> {
  const base = options.base ?? GAME_DATA_BASE;
  const index = (await options.get(`${base}/latest.json`)) as IndexAnswer;
  const read = async (name: string): Promise<GameDataset> => {
    const entry = index.datasets[name];
    if (entry === undefined) throw new Error(`the index lists no dataset ${name}`);
    const url = new URL(entry.url, base);
    if (url.origin !== new URL(base).origin)
      throw new Error(`dataset ${name} is served from ${url.origin}, not ${base}`);
    const dataset = (await options.get(url.href)) as GameDataset;
    const known = KNOWN_SCHEMAS[name];
    if (dataset.schema_version !== known || entry.schema_version !== known)
      throw new Error(
        `dataset ${name} is on schema ${dataset.schema_version}, the converter knows ${known}: update scripts/data-fetch.ts before refreshing`,
      );
    if (dataset.game_data !== index.game_data)
      throw new Error(`dataset ${name} is from another game-data hash than the index`);
    return dataset;
  };
  const equipmentData = await read('equipment');
  const equipment = convertEquipment(equipmentData, options.scopes);
  const customizations = convertCustomizations(await read('customizations'), options.scopes);
  const titles = convertTitles(await read('titles'), options.previousTitles, options.scopes);
  const talents = convertTalents(
    (await read('talents')) as unknown as TalentsDataset,
    options.scopes ?? SCOPES,
  );
  const artifacts = (await read('heroes_artifacts')) as unknown as ArtifactsDataset;
  const heroes = (await read('heroes')) as unknown as HeroesDataset;
  const captains = convertCaptains(heroes, options.previousCaptains ?? [], options.scopes ?? SCOPES);
  const itemsKnown = convertItemsKnown({
    artifacts,
    heroes,
    equipment: equipmentData,
    artifactNames: options.artifactNames ?? [],
    equipmentIds: new Set(equipment.rows.map((row) => row.id)),
  });
  return {
    itemsKnown,
    captains: captains.rows,
    captainReport: {
      added: captains.added,
      refreshed: captains.refreshed,
      unplaced: captains.unplaced,
      unplacedStars: captains.unplacedStars,
    },
    equipment: equipment.rows,
    customizations: customizations.rows,
    titles: titles.rows,
    titleReport: { dropped: titles.dropped, unmatched: titles.unmatched },
    research: talents.rows,
    researchKnown: talents.known,
    researchReport: { unplaced: talents.unplaced, dropped: talents.dropped },
    version: { build: index.build, hash: index.game_data, schemas: { ...KNOWN_SCHEMAS } },
    unmapped: {
      equipment: equipment.unmapped,
      customizations: customizations.unmapped,
      titles: titles.unmapped,
    },
  };
}

/** Writes the two tables and the build and hash into `version.json`, in canonical form. */
export async function writeGameData(data: FetchedGameData, dir: string = TABLES_DIR): Promise<void> {
  const versionPath = path.join(dir, 'version.json');
  const version = JSON.parse(await readFile(versionPath, 'utf8')) as DataVersion;
  await writeFile(
    path.join(dir, 'equipment.json'),
    await canonicalText('equipment.json', data.equipment as never),
  );
  await writeFile(
    path.join(dir, 'customizations.json'),
    await canonicalText('customizations.json', data.customizations as never),
  );
  await writeFile(path.join(dir, 'titles.json'), await canonicalText('titles.json', data.titles as never));
  await writeFile(
    path.join(dir, 'research.json'),
    await canonicalText('research.json', data.research as never),
  );
  await writeFile(
    path.join(dir, 'captains.json'),
    await canonicalText('captains.json', data.captains as never),
  );
  // A captain the table gains stands last in the picker order, once; the order of the others is the owner's.
  const ordersPath = path.join(dir, 'orders.json');
  const orders = JSON.parse(await readFile(ordersPath, 'utf8')) as { captains: string[] };
  const missing = data.captains.map((captain) => captain.id).filter((id) => !orders.captains.includes(id));
  await writeFile(
    ordersPath,
    await canonicalText('orders.json', { ...orders, captains: [...orders.captains, ...missing] } as never),
  );
  await writeFile(
    path.join(dir, 'itemsKnown.json'),
    await canonicalText('itemsKnown.json', data.itemsKnown as never),
  );
  await writeFile(
    path.join(dir, 'researchKnown.json'),
    await canonicalText('researchKnown.json', data.researchKnown as never),
  );
  await writeFile(
    versionPath,
    await canonicalText('version.json', { ...version, gameData: data.version } as never),
  );
}

async function main() {
  const previousTitles = JSON.parse(
    await readFile(path.join(TABLES_DIR, 'titles.json'), 'utf8'),
  ) as TitleRecord[];
  const artifacts = JSON.parse(await readFile(path.join(TABLES_DIR, 'artifacts.json'), 'utf8')) as {
    name: string;
  }[];
  const previousCaptains = JSON.parse(
    await readFile(path.join(TABLES_DIR, 'captains.json'), 'utf8'),
  ) as CaptainRecord[];
  const data = await fetchGameData({
    previousTitles,
    previousCaptains,
    artifactNames: artifacts.map((artifact) => artifact.name),
    get: async (url) => {
      const response = await fetch(url, { method: 'GET' });
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      return response.json();
    },
  });
  await writeGameData(data);
  console.warn(
    `equipment.json: ${data.equipment.length} pieces, customizations.json: ${data.customizations.length} items, titles.json: ${data.titles.length} titles, build ${data.version.build}`,
  );
  console.warn(
    `research.json: ${data.research.length} techs, researchKnown.json: ${data.researchKnown.quiet.length} quiet, ${data.researchKnown.noScope.length} with no scope, ${data.researchKnown.elsewhere.length} elsewhere, ${data.researchKnown.clanFort.length} clan fort`,
  );
  console.warn(
    `captains.json: ${data.captains.length} captains, ${data.captainReport.added.length} added${data.captainReport.added.length === 0 ? '' : ` (${data.captainReport.added.join(', ')})`}`,
  );
  if (data.captainReport.refreshed.length > 0)
    console.warn(`captains: star ladders read for ${data.captainReport.refreshed.join(', ')}`);
  for (const row of data.captainReport.unplaced)
    console.warn(`captains: ${row.name} (hero ${row.id}) left out: ${row.why}`);
  for (const row of data.captainReport.unplacedStars)
    console.warn(`captains: ${row.name} (hero ${row.id}) keeps no star ladder: ${row.why}`);
  for (const row of data.researchReport.unplaced)
    console.warn(
      `research: ${row.stat} of tech ${row.id} (${row.name}) is on a unit list of ${row.units} unit(s) with no scope key`,
    );
  const droppedStats = Object.entries(data.researchReport.dropped);
  if (droppedStats.length > 0)
    console.warn(`research: left out ${droppedStats.map(([stat, n]) => `${stat} ×${n}`).join(', ')}`);
  for (const [table, rows] of Object.entries(data.unmapped)) {
    for (const row of rows)
      console.warn(
        `${table}: dropped ${row.stat} on unit list ${row.group} (${row.units}), ${row.pieces} record(s): no scope key matches exactly`,
      );
  }
  for (const [stat, count] of Object.entries(data.titleReport.dropped))
    console.warn(`titles: dropped ${stat} (not an army stat), ${count} title(s)`);
  for (const id of data.titleReport.unmatched)
    console.warn(`titles: "${id}" has no match on the server: its hand-entered row is kept as it was`);
}

if (process.argv[1]?.endsWith('data-fetch.ts')) await main();
