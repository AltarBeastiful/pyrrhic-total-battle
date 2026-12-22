/**
 * `node scripts/captains-stars-compare.ts` prints, as Markdown, the star ladders `captains.json` holds against the stars
 * the hosted `heroes` dataset gives, one row per captain, stat and star where they differ and a count of the rest. It
 * only sends GET requests to the public game-data endpoints and writes nothing: the owner reads it and decides.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { compareStars, type HeroesV3 } from './captains-from-heroes.ts';
import { GAME_DATA_BASE, SCOPES } from './data-fetch.ts';
import { TABLES_DIR } from './data-tables.ts';
import type { CaptainRecord } from '../src/data/types.ts';

const get = async (url: string): Promise<unknown> => {
  const response = await fetch(url, { method: 'GET' });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
};

const index = (await get(`${GAME_DATA_BASE}/latest.json`)) as {
  build: string;
  datasets: { heroes: { url: string } };
};
const heroes = (await get(new URL(index.datasets.heroes.url, GAME_DATA_BASE).href)) as HeroesV3;
const captains = JSON.parse(
  await readFile(path.join(TABLES_DIR, 'captains.json'), 'utf8'),
) as CaptainRecord[];
const rows = compareStars(heroes, captains, SCOPES);
const out = (line: string): void => void process.stdout.write(`${line}\n`);
const list = (values: (number | null)[]): string => (values[0] === null ? '—' : values.join(' · '));
const ladders = new Map<
  string,
  { captain: string; stat: string; table: (number | null)[]; hosted: number[] }
>();
for (const row of rows) {
  const one = ladders.get(`${row.captain}|${row.stat}`) ?? {
    captain: row.captain,
    stat: row.stat,
    table: [],
    hosted: [],
  };
  one.table.push(row.table);
  one.hosted.push(row.hosted);
  ladders.set(`${row.captain}|${row.stat}`, one);
}
const all = [...ladders.values()];
const equal = (one: { table: (number | null)[]; hosted: number[] }): boolean =>
  one.table.every((value, index) => value === one.hosted[index]);
const matching = all.filter(equal);
out(`Build ${index.build}.`);
out(
  `${String(all.length)} ladders (captain × stat): ${String(matching.length)} match on all 7 stars, ${String(all.length - matching.length)} do not.\n`,
);
out(
  '| Captain | Stat | Table, stars 1 to 7 | Hosted, stars 1 to 7 | Same |\n| --- | --- | --- | --- | --- |',
);
for (const one of all)
  out(
    `| ${one.captain} | ${one.stat} | ${list(one.table)} | ${list(one.hosted)} | ${equal(one) ? 'yes' : '**no**'} |`,
  );
