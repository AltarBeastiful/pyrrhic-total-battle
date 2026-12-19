/**
 * `pnpm data:census` (B-97): a read-only census of the unit lists the equipment converter drops. For each list it says
 * how many units it has, which known scopes it equals, is a union of, or is the intersection of (a "class with no
 * scope", for example ranged guardsmen), how many pieces carry it and which stats. Given an equipment export it also
 * lists the dropped pieces the account holds, by id and name only. The only thing written is one table under
 * `docs/research/`: never an app table, and never the export.
 *
 * It informs one decision: whether the engine should learn intersections such as ranged guardsmen.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { convertEquipment, memberKey, type GameDataset, type ScopeTable } from './data-fetch.ts';
import { SCOPE_UNITS } from './game-unit-lists.ts';
import type { BonusKey } from '../src/data/types.ts';

export type Scopes = Readonly<Record<string, readonly number[]>>;

const STATS = ['UNIT_POWER', 'UNIT_HEALTH', 'UNIT_CRIT'];
/** The scopes that name who fights; the others name what kind of unit it is. Used to word a class. */
const ROLES = ['guardsmen', 'specialist', 'engineers', 'monster'];

export interface CensusList {
  /** Sorted member ids. */
  members: number[];
  size: number;
  /** `union`: made of known scopes; `class`: the intersection of known scopes; `none`: neither. */
  kind: 'union' | 'class' | 'none';
  /** The scopes it is made of (union), or the intersection (class). For `none`, the scopes that contain it whole. */
  scopes: string[];
  /** The dataset's own ids for this list. */
  groups: string[];
  pieces: number;
  stats: string[];
}
export interface CensusConditioned {
  scope: string;
  condition: string;
  pieces: number;
}
export interface Census {
  lists: CensusList[];
  conditioned: CensusConditioned[];
  /** Every piece with at least one dropped effect. */
  affected: { id: number; name: string }[];
  /** Of those, the pieces with no figure left in the table. */
  absent: number;
  /** The dropped pieces an export holds, when one was given. */
  held?: { id: number; name: string }[];
}

const classify = (members: number[], scopes: Scopes): Pick<CensusList, 'kind' | 'scopes'> => {
  const named = Object.entries(scopes).filter(([name]) => name !== 'army');
  const own = new Set(members);
  const inside = named.filter(([, units]) => units.every((u) => own.has(u)));
  const covered = new Set<number>();
  const parts: string[] = [];
  for (const [name, units] of [...inside].sort((a, b) => b[1].length - a[1].length)) {
    if (units.every((u) => covered.has(u))) continue;
    units.forEach((u) => covered.add(u));
    parts.push(name);
  }
  if (parts.length >= 2 && covered.size === own.size) return { kind: 'union', scopes: parts };
  const around = named.filter(([, units]) => members.every((m) => units.includes(m)));
  if (around.length >= 2) {
    const meet = [...own].filter((m) => around.every(([, units]) => units.includes(m)));
    if (meet.length === own.size) return { kind: 'class', scopes: around.map(([name]) => name) };
  }
  return { kind: 'none', scopes: around.map(([name]) => name) };
};

/** Reads the dataset (and an optional equipment export) into the census. Pure: no file, no network. */
export function censusEquipment(
  dataset: GameDataset,
  scopes: Scopes = SCOPE_UNITS,
  exportRows?: readonly { equipmentId: number | string }[],
): Census {
  const table: ScopeTable = Object.fromEntries(
    Object.entries(scopes).map(([name, units]) => [memberKey(units), name as BonusKey]),
  );
  const nameOf = new Map(Object.entries(scopes).map(([name, units]) => [memberKey(units), name]));
  const byList = new Map<string, { groups: Set<string>; pieces: Set<number>; stats: Set<string> }>();
  const cond = new Map<string, { scope: string; condition: string; pieces: Set<number> }>();
  const affected = new Map<number, string>();
  const groupsOf = dataset.data.unit_groups;
  for (const item of Object.values(dataset.data.items)) {
    for (const effect of item.effects) {
      if (!STATS.includes(effect.stat) || effect.unit_group === null) continue;
      const members = groupsOf[effect.unit_group];
      if (members === undefined)
        throw new Error(`${item.name} (${item.id}): unit list ${effect.unit_group} is not in the dataset`);
      const key = memberKey(members);
      const known = key in table;
      if (!known) {
        const entry = byList.get(key) ?? { groups: new Set(), pieces: new Set(), stats: new Set() };
        entry.groups.add(effect.unit_group);
        entry.pieces.add(item.id);
        entry.stats.add(effect.stat);
        byList.set(key, entry);
      } else if (effect.condition !== null) {
        const id = `${key}\u0000${effect.condition}`;
        const entry = cond.get(id) ?? {
          scope: nameOf.get(key) as string,
          condition: effect.condition,
          pieces: new Set(),
        };
        entry.pieces.add(item.id);
        cond.set(id, entry);
      } else continue;
      affected.set(item.id, item.name);
    }
  }
  const lists: CensusList[] = [...byList.entries()].map(([key, entry]) => {
    const members = key.split(',').map(Number);
    return {
      members,
      size: members.length,
      ...classify(members, scopes),
      groups: [...entry.groups].sort(),
      pieces: entry.pieces.size,
      stats: [...entry.stats].sort(),
    };
  });
  lists.sort((a, b) => b.pieces - a.pieces || a.members[0]! - b.members[0]! || a.size - b.size);
  const present = new Set(convertEquipment(dataset, table).rows.map((row) => row.id));
  const list = [...affected.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.id - b.id);
  const census: Census = {
    lists,
    conditioned: [...cond.values()]
      .map((c) => ({ scope: c.scope, condition: c.condition, pieces: c.pieces.size }))
      .sort((a, b) => a.scope.localeCompare(b.scope) || a.condition.localeCompare(b.condition)),
    affected: list,
    absent: list.filter((p) => !present.has(p.id)).length,
  };
  if (exportRows !== undefined) {
    const owned = new Set(exportRows.map((row) => Number(row.equipmentId)));
    census.held = list.filter((p) => owned.has(p.id));
  }
  return census;
}

/** Words a class: unit types first, then the role (`ranged guardsmen`). */
const reading = (scopes: string[]): string =>
  [...scopes.filter((s) => !ROLES.includes(s)), ...scopes.filter((s) => ROLES.includes(s))].join(' ');

/** The census as a Markdown table, the decision it informs first. */
export function renderCensus(census: Census, meta: { build: string }): string {
  const rows = census.lists.map((l) => {
    const made =
      l.kind === 'union'
        ? l.scopes.join(' + ')
        : l.kind === 'class'
          ? l.scopes.join(' ∩ ')
          : l.scopes.length === 0
            ? '-'
            : `inside ${l.scopes.join(', ')}`;
    const read = l.kind === 'class' ? reading(l.scopes) : l.kind === 'union' ? reading(l.scopes) : '-';
    return `| ${l.size} | ${l.kind} | ${made} | ${l.pieces} | ${l.stats.join(', ')} | ${l.groups.join(', ')} | ${read} |`;
  });
  const total = (kind: CensusList['kind']) => census.lists.filter((l) => l.kind === kind).length;
  const out = [
    '---',
    'type: research',
    `title: "Equipment scope census (build ${meta.build})"`,
    'tags: [research, game-data, equipment, B-97]',
    '---',
    '',
    `# Equipment scope census, build ${meta.build}`,
    '',
    '## The decision this informs',
    '',
    'Whether the engine should learn intersections such as ranged guardsmen. A `class` row below is a unit list that is exactly the intersection of known scopes; a `union` row is already expressible as the sum of known scopes; a `none` row is neither and would need a new list. Read the pieces column: the more pieces a `class` row carries, the more an intersection scope would recover. Nothing here changes the engine or the tables.',
    '',
    `${census.lists.length} dropped unit lists (${total('union')} union, ${total('class')} class, ${total('none')} none). ${census.affected.length} pieces carry a dropped effect; ${census.absent} of them have no figure left in the table.`,
    '',
    '| size | kind | made of | pieces | stats | list ids | reading |',
    '| ---: | --- | --- | ---: | --- | --- | --- |',
    ...rows,
    '',
    '## Conditioned effects on known lists (also dropped)',
    '',
    ...(census.conditioned.length === 0
      ? ['None.']
      : [
          '| scope | condition | pieces |',
          '| --- | --- | ---: |',
          ...census.conditioned.map((c) => `| ${c.scope} | ${c.condition} | ${c.pieces} |`),
        ]),
  ];
  if (census.held !== undefined)
    out.push(
      '',
      '## Dropped pieces the export holds',
      '',
      ...(census.held.length === 0 ? ['None.'] : census.held.map((p) => `- ${p.id} ${p.name}`)),
    );
  return `${out.join('\n')}\n`;
}

/** Writes the one table. Refuses a path inside the app tables. */
export async function runCensus(options: {
  dataset: GameDataset;
  scopes?: Scopes;
  out: string;
  exportRows?: readonly { equipmentId: number | string }[];
}): Promise<Census> {
  const target = path.resolve(options.out);
  if (target.split(path.sep).join('/').includes('/src/data/'))
    throw new Error(`${target} is inside the app tables: the census only writes under docs/research/`);
  const census = censusEquipment(options.dataset, options.scopes, options.exportRows);
  await writeFile(target, renderCensus(census, { build: options.dataset.game_data.slice(0, 12) }));
  return census;
}

async function main() {
  const [datasetPath, exportPath] = process.argv.slice(2);
  if (datasetPath === undefined)
    throw new Error('usage: node scripts/equipment-census.ts <equipment.json> [export.json] ');
  const dataset = JSON.parse(await readFile(datasetPath, 'utf8')) as GameDataset;
  let exportRows: { equipmentId: number | string }[] | undefined;
  if (exportPath !== undefined) {
    const parsed = JSON.parse(await readFile(exportPath, 'utf8')) as unknown;
    const rows = Array.isArray(parsed) ? parsed : (parsed as { equipment?: unknown }).equipment;
    if (!Array.isArray(rows)) throw new Error('the export has no equipment list');
    exportRows = rows as { equipmentId: number | string }[];
  }
  const out = path.join('docs', 'research', `equipment-scope-census-${dataset.game_data.slice(0, 12)}.md`);
  const census = await runCensus({ dataset, out, ...(exportRows === undefined ? {} : { exportRows }) });
  console.warn(`${out}: ${census.lists.length} lists, ${census.affected.length} pieces`);
}

if (process.argv[1]?.endsWith('equipment-census.ts')) await main();
