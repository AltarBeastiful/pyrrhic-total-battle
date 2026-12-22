/**
 * B-93: the crypts server's `titles` dataset becomes the titles table, keyed by the game's title id. The tests read a
 * small INVENTED copy of the server's answer from `fixtures/gamedata/`; nothing here calls the server.
 */
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { fetchGameData, memberKey, type GameDataset, type ScopeTable } from '../../scripts/data-fetch.ts';
import { convertTitles } from '../../scripts/titles-convert.ts';
import { validateTable } from '../../src/data/schema.ts';
import type { TitleRecord } from '../../src/data/types.ts';

const FIXTURES = path.join(import.meta.dirname, 'fixtures', 'gamedata');
const read = async (name: string): Promise<unknown> =>
  JSON.parse(await readFile(path.join(FIXTURES, `${name}.json`), 'utf8'));

const SCOPES: ScopeTable = {
  [memberKey([1, 2, 9])]: 'guardsmen',
  [memberKey([21, 30])]: 'specialist',
};

const BASE = 'https://server.invalid/api/gamedata';
const served: Record<string, string> = {
  [`${BASE}/latest.json`]: 'latest',
  [`${BASE}/datasets/equipment/latest.json`]: 'equipment',
  [`${BASE}/datasets/customizations/latest.json`]: 'customizations',
  [`${BASE}/datasets/titles/latest.json`]: 'titles',
  [`${BASE}/datasets/talents/latest.json`]: 'talents',
  [`${BASE}/datasets/heroes_artifacts/latest.json`]: 'heroes_artifacts',
  [`${BASE}/datasets/heroes/latest.json`]: 'heroes',
};
const get = async (url: string): Promise<unknown> => {
  const name = served[url];
  if (name === undefined) throw new Error(`unexpected request ${url}`);
  return read(name);
};

const titlesOf = async () => (await read('titles')) as GameDataset;

describe('titles', () => {
  it('reads army strength, health and double damage on the scope the unit list is', async () => {
    const { rows } = convertTitles(await titlesOf(), [], SCOPES);
    expect(rows.find((row) => row.id === '1')).toEqual({
      id: '1',
      name: 'Invented Warlord',
      bonus: {
        health: { guardsmen: 60 },
        strength: { guardsmen: 100 },
        special: { guardsmenDoubleDamageChance: 5 },
      },
      againstPlayers: { health: { guardsmen: 120 }, strength: { guardsmen: 200 } },
    });
  });

  it('reads no unit list as the whole army, and keeps a penalty negative', async () => {
    const { rows } = convertTitles(await titlesOf(), [], SCOPES);
    expect(rows.find((row) => row.id === '5')?.bonus).toEqual({
      health: { army: 25 },
      strength: { army: -1 },
    });
  });

  it('keeps a title with only crypt and leadership effects as a known row with an empty bonus', async () => {
    const { rows } = convertTitles(await titlesOf(), [], SCOPES);
    expect(rows.find((row) => row.id === '2')).toEqual({ id: '2', name: 'Invented Delver', bonus: {} });
  });

  it('leaves the nameless internal title out', async () => {
    const { rows } = convertTitles(await titlesOf(), [], SCOPES);
    expect(rows.map((row) => row.id)).toEqual(['1', '2', '4', '5', '6', '7', '8']);
  });

  it('never guesses a unit list: same size and ends with other members is reported, not mapped', async () => {
    const { rows, unmapped } = convertTitles(await titlesOf(), [], SCOPES);
    expect(rows.find((row) => row.id === '6')?.bonus).toEqual({ health: { guardsmen: 7 } });
    expect(rows.find((row) => row.id === '4')?.bonus).toEqual({});
    expect(unmapped).toEqual([
      { group: 'g4', units: '3:1:9', stat: 'UNIT_POWER', pieces: 1 },
      { group: 'g9', units: '3:5:7', stat: 'UNIT_POWER', pieces: 1 },
    ]);
  });

  it('keeps strength and health against other players apart, on the scope the unit list is', async () => {
    const { rows } = convertTitles(await titlesOf(), [], SCOPES);
    expect(rows.find((row) => row.id === '1')?.againstPlayers).toEqual({
      health: { guardsmen: 120 },
      strength: { guardsmen: 200 },
    });
    expect(rows.find((row) => row.id === '5')?.againstPlayers).toBeUndefined();
  });

  it('keeps a title with only against-players stats, and drops every other stat against players', async () => {
    const dataset = await titlesOf();
    const item = (id: number, stat: string) => ({
      id,
      name: `Invented ${stat}`,
      effects: [{ stat, unit_group: null, percent: 30, condition: null }],
    });
    dataset.data.items['90'] = item(90, 'UNIT_POWER_PVP');
    dataset.data.items['91'] = item(91, 'UNIT_BLOCK_PROBABILITY_PVP');
    const { rows, dropped } = convertTitles(dataset, [], SCOPES);
    expect(rows.find((row) => row.id === '90')).toEqual({
      id: '90',
      name: 'Invented UNIT_POWER_PVP',
      bonus: {},
      againstPlayers: { strength: { army: 30 } },
    });
    expect(rows.find((row) => row.id === '91')?.againstPlayers).toBeUndefined();
    expect(dropped['UNIT_BLOCK_PROBABILITY_PVP']).toBe(1);
  });

  it('counts the stats it drops by name', async () => {
    const { dropped } = convertTitles(await titlesOf(), [], SCOPES);
    expect(dropped).toEqual({
      HERO_LEADERSHIP: 2,
      MINE_PRODUCTION_SPEED: 2,
      REWARD_CURRENCY_BONUS: 1,
      REWARD_EXP_BONUS: 1,
      UNIT_DOUBLE_TURN_PROBABILITY: 1,
    });
  });

  it('reads the chance to strike two squads from the game sentence, since its effect carries no figure', async () => {
    const { rows } = convertTitles(await titlesOf(), [], SCOPES);
    expect(rows.find((row) => row.id === '7')?.bonus).toEqual({ special: { strikeTwoSquadsChance: 5 } });
    // "explore a Crypt twice" is not a strike chance: dropped and counted, never read as one.
    expect(rows.find((row) => row.id === '8')?.bonus).toEqual({});
  });

  it('keeps a hand-entered title string id as an alias of its game id, matched by name', async () => {
    const previous: TitleRecord[] = [
      { id: 'warlord', name: 'invented  warlord', bonus: { health: { army: 1 } } },
      { id: 'noble-governor', name: 'Noble Governor', bonus: { health: { army: 10 } } },
    ];
    const { rows, unmatched } = convertTitles(await titlesOf(), previous, SCOPES);
    expect(rows.find((row) => row.id === '1')?.aliases).toEqual(['warlord']);
    expect(rows.find((row) => row.id === '2')?.aliases).toBeUndefined();
    expect(unmatched).toEqual(['noble-governor']);
  });

  it('keeps a title with no server match as its own row, never deleting it silently', async () => {
    const previous: TitleRecord[] = [
      { id: 'noble-governor', name: 'Noble Governor', bonus: { health: { army: 10 } } },
    ];
    const { rows } = convertTitles(await titlesOf(), previous, SCOPES);
    expect(rows.find((row) => row.id === 'noble-governor')).toEqual(previous[0]);
  });

  it('keeps the aliases a previous run recorded', async () => {
    const previous: TitleRecord[] = [{ id: '1', name: 'Invented Warlord', aliases: ['warlord'], bonus: {} }];
    const { rows, unmatched } = convertTitles(await titlesOf(), previous, SCOPES);
    expect(rows.find((row) => row.id === '1')?.aliases).toEqual(['warlord']);
    expect(unmatched).toEqual([]);
  });

  it('writes rows that pass the table schema', async () => {
    const { rows } = convertTitles(await titlesOf(), [], SCOPES);
    expect(validateTable('titles.json', rows)).toEqual([]);
  });
});

describe('the fetch of titles', () => {
  it('reads the titles dataset with GET, and records its schema beside the others', async () => {
    const requested: string[] = [];
    const { titles, version } = await fetchGameData({
      base: BASE,
      get: async (url) => {
        requested.push(url);
        return get(url);
      },
      scopes: SCOPES,
    });
    expect(requested).toContain(`${BASE}/datasets/titles/latest.json`);
    expect(titles.map((row) => row.id)).toEqual(['1', '2', '4', '5', '6', '7', '8']);
    expect(version.schemas).toEqual({
      customizations: 3,
      equipment: 2,
      heroes: 3,
      heroes_artifacts: 1,
      talents: 2,
      titles: 2,
    });
  });

  const changed =
    (patch: (answer: Record<string, unknown>) => Record<string, unknown>): typeof get =>
    async (url) => {
      const answer = (await get(url)) as Record<string, unknown>;
      return url.endsWith('/datasets/titles/latest.json') ? patch(answer) : answer;
    };

  it('stops on a schema it does not know', async () => {
    await expect(
      fetchGameData({
        base: BASE,
        get: changed((a) => ({ ...a, schema_version: 1 })),
        scopes: SCOPES,
      }),
    ).rejects.toThrow(/titles.*schema 1.*knows 2/s);
  });

  it('stops on another game-data hash', async () => {
    await expect(
      fetchGameData({
        base: BASE,
        get: changed((a) => ({ ...a, game_data: 'e'.repeat(64) })),
        scopes: SCOPES,
      }),
    ).rejects.toThrow(/titles.*another game-data hash/s);
  });

  it('stops on another origin', async () => {
    const elsewhere: typeof get = async (url) => {
      const answer = (await get(url)) as { datasets?: Record<string, { url: string }> };
      if (url.endsWith('/latest.json') && answer.datasets?.titles)
        answer.datasets.titles.url = 'https://elsewhere.invalid/titles.json';
      return answer;
    };
    await expect(fetchGameData({ base: BASE, get: elsewhere, scopes: SCOPES })).rejects.toThrow(
      /titles.*elsewhere/s,
    );
  });

  it('writes the same bytes on a second run', async () => {
    const { writeGameData } = await import('../../scripts/data-fetch.ts');
    const tables = path.join(import.meta.dirname, '../../src/data/tables');
    const run = async () => {
      const dir = await mkdtemp(path.join(os.tmpdir(), 'pyrrhic-titles-'));
      await writeFile(
        path.join(dir, 'version.json'),
        await readFile(path.join(tables, 'version.json'), 'utf8'),
      );
      await writeFile(
        path.join(dir, 'titles.json'),
        await readFile(path.join(tables, 'titles.json'), 'utf8'),
      );
      await writeFile(
        path.join(dir, 'orders.json'),
        await readFile(path.join(tables, 'orders.json'), 'utf8'),
      );
      const previous = JSON.parse(await readFile(path.join(dir, 'titles.json'), 'utf8')) as TitleRecord[];
      await writeGameData(
        await fetchGameData({ base: BASE, get, scopes: SCOPES, previousTitles: previous }),
        dir,
      );
      return readFile(path.join(dir, 'titles.json'), 'utf8');
    };
    const first = await run();
    expect(first).toContain('"id": "1"');
    expect(await run()).toEqual(first);
  });
});
