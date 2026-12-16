/**
 * Reshapes the dragon dataset of the game-data service (`/api/gamedata/datasets/dragons/latest.json`, schema
 * version 2) into `src/data/tables/dragons.json`: what each level and each grade of each dragon gives, in the
 * game's own percentages. Anything the decoder does not know throws, naming the record.
 *
 * Run it with `pnpm data:dragons <dragons.json>`. The bonus lines are read from the `shown` lists, the figures
 * the game's own dragon screen prints; the numeric `effect` of a level is only its carrying capacity.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { canonicalText, TABLES_DIR } from './data-tables.ts';
import type { DragonGrade, DragonLevel, DragonRecord, DragonRow } from '../src/data/types.ts';

export interface DumpDragon {
  id: number;
  name: string;
  levels: Record<string, { experience: number; shown: { text: string; value: number }[] }>;
  grades: Record<
    string,
    {
      required_level: number;
      cost: { id: number; name: string; amount: number }[];
      shown: { text: string; value: number }[];
    }
  >;
}
export interface DragonDump {
  game_data?: string;
  dataset: string;
  schema_version: number;
  data: Record<string, DumpDragon>;
}

const SCHEMA_VERSION = 2;
const LEVELS = 300;
const GRADES = 8;
const ORB = 'Dragon Orb';

/** Lines the table carries. A line whose value is zero is left out. */
const LINES: Record<string, (row: DragonRow, value: number) => void> = {
  'Army strength': (row, value) => (row.strength = { army: value }),
  'Army health': (row, value) => (row.health = { army: value }),
  'Strength against players': (row, value) => ((row.againstPlayers ??= {}).strength = { army: value }),
  'Health against players': (row, value) => ((row.againstPlayers ??= {}).health = { army: value }),
  Leadership: (row, value) => ((row.capacity ??= {}).leadership = value),
  Authority: (row, value) => ((row.capacity ??= {}).authority = value),
  Dominance: (row, value) => ((row.capacity ??= {}).dominance = value),
};
/** Reward bonuses the table does not carry. */
const IGNORED = new Set(['Experience points', 'Valor points', 'Conquest points']);

function fail(record: string, why: string): never {
  throw new Error(`dragon ${record}: ${why}`);
}

function rowOf(shown: { text: string; value: number }[], record: string): DragonRow {
  const row: DragonRow = {};
  for (const { text, value } of shown) {
    if (IGNORED.has(text)) continue;
    const put = LINES[text] ?? fail(record, `unknown line "${text}"`);
    if (value !== 0) put(row, value);
  }
  return row;
}

const rungs = (record: string, keys: string[], count: number, what: string): string[] => {
  const wanted = Array.from({ length: count }, (_, index) => String(index + 1));
  if (keys.length !== count || wanted.some((key) => !keys.includes(key))) {
    fail(record, `${String(keys.length)} ${what}s where 1 to ${String(count)} are expected`);
  }
  return wanted;
};

function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function convertDragons(dump: DragonDump): DragonRecord[] {
  if (dump.dataset !== 'dragons' || dump.schema_version !== SCHEMA_VERSION) {
    fail(
      'dump',
      `expected dragons schema ${String(SCHEMA_VERSION)}, got ${dump.dataset} ${String(dump.schema_version)}`,
    );
  }
  return Object.values(dump.data)
    .sort((a, b) => a.id - b.id)
    .map((dragon) => {
      const name = dragon.name;
      const levels: Record<string, DragonLevel> = {};
      for (const key of rungs(name, Object.keys(dragon.levels), LEVELS, 'level')) {
        const level = dragon.levels[key]!;
        levels[key] = { experience: level.experience, ...rowOf(level.shown, `${name}, level ${key}`) };
      }
      const grades: Record<string, DragonGrade> = {};
      for (const key of rungs(name, Object.keys(dragon.grades), GRADES, 'grade')) {
        const grade = dragon.grades[key]!;
        const record = `${name}, grade ${key}`;
        const orbs = grade.cost.reduce((sum, cost) => {
          if (cost.name !== ORB) fail(record, `costs ${cost.name}, not ${ORB}s`);
          return sum + cost.amount;
        }, 0);
        grades[key] = { requiredLevel: grade.required_level, orbs, ...rowOf(grade.shown, record) };
      }
      return { id: slug(name), name, levels, grades };
    });
}

async function main() {
  const source = process.argv[2];
  if (source === undefined) throw new Error('Give the dataset file: pnpm data:dragons <dragons.json>');
  const dump = JSON.parse(await readFile(source, 'utf8')) as DragonDump;
  const rows = convertDragons(dump);
  await writeFile(path.join(TABLES_DIR, 'dragons.json'), await canonicalText('dragons.json', rows as never));
  console.warn(`dragons.json: ${String(rows.length)} dragon(s) from ${source}`);
}

if (process.argv[1]?.endsWith('dragons-convert.ts')) await main();
