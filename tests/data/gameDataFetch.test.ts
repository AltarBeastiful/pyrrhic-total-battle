/**
 * `pnpm data:fetch` (B-76): the crypts server's equipment and customizations datasets become two tables.
 * The tests read a small INVENTED copy of the server's answer from `fixtures/gamedata/`; nothing here calls the
 * server, and neither does CI.
 */
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  convertCustomizations,
  convertEquipment,
  fetchGameData,
  memberKey,
  type GameDataset,
  type ScopeTable,
  SCOPES as REAL_SCOPES,
} from '../../scripts/data-fetch.ts';
import { validateTable } from '../../src/data/schema.ts';

const FIXTURES = path.join(import.meta.dirname, 'fixtures', 'gamedata');
const read = async (name: string): Promise<unknown> =>
  JSON.parse(await readFile(path.join(FIXTURES, `${name}.json`), 'utf8'));

/** The fixture's unit lists, known the way the real ones are: by their exact member ids. */
const SCOPES: ScopeTable = {
  [memberKey([1, 2, 9])]: 'guardsmen',
  [memberKey([21, 30])]: 'specialist',
  [memberKey([71, 72, 73])]: 'monster',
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
const requested: string[] = [];
const get = async (url: string): Promise<unknown> => {
  requested.push(url);
  const name = served[url];
  if (name === undefined) throw new Error(`unexpected request ${url}`);
  return read(name);
};

describe('equipment', () => {
  it('reads the uncommon hammer 4002 as strength 5 and health 5 on every scope the data names', async () => {
    const { rows } = convertEquipment((await read('equipment')) as GameDataset, SCOPES);
    const hammer = rows.find((piece) => piece.id === 4002);
    expect(hammer).toEqual({
      id: 4002,
      name: 'Invented Hammer',
      slot: 'weapon',
      quality: 'uncommon',
      setId: 1,
      setName: 'Invented Set',
      health: { guardsmen: 5, monster: 5 },
      strength: { guardsmen: 5, monster: 5 },
      special: { guardsmenDoubleDamageChance: 0.3 },
    });
  });

  it('adds effects on the same scope, and reads no unit list as the whole army', async () => {
    const { rows } = convertEquipment((await read('equipment')) as GameDataset, SCOPES);
    expect(rows.find((piece) => piece.id === 4010)?.strength).toEqual({ specialist: 4.5 });
    expect(rows.find((piece) => piece.id === 4020)).toEqual({
      id: 4020,
      name: 'Invented Charm',
      slot: 'universal',
      quality: 'poor',
      health: { army: 2 },
      strength: { army: 2 },
      special: { doubleDamageChance: 0.1 },
    });
  });

  it('drops the stats the app does not total, and pieces left with nothing', async () => {
    const { rows } = convertEquipment((await read('equipment')) as GameDataset, SCOPES);
    expect(rows.map((piece) => piece.id)).toEqual([4001, 4002, 4010, 4020]);
  });

  it('reports a unit list that matches no scope instead of guessing, and a crit with no home', async () => {
    const { unmapped } = convertEquipment((await read('equipment')) as GameDataset, SCOPES);
    expect(unmapped).toEqual([
      { group: 'g9', units: '3:5:7', stat: 'UNIT_CRIT', pieces: 1 },
      { group: 'g9', units: '3:5:7', stat: 'UNIT_POWER', pieces: 1 },
    ]);
  });

  it('maps only the exact known list: same size and same ends with other members is dropped and counted', async () => {
    const dataset = (await read('equipment')) as GameDataset;
    dataset.data.unit_groups.g4 = [1, 5, 9]; // same size, first and last unit as g1 [1, 2, 9]
    dataset.data.unit_groups.g5 = [1, 2, 9, 21, 30]; // a union of two known lists
    const effect = (stat: string, group: string) => ({
      stat,
      unit_group: group,
      percent: 3,
      condition: null,
    });
    const piece = (id: number, group: string) => ({
      id,
      name: `Invented ${id}`,
      slot: 'weapon',
      quality_name: 'poor',
      set_id: null,
      effects: [effect('UNIT_POWER', group)],
    });
    dataset.data.items['4901'] = piece(4901, 'g1');
    dataset.data.items['4902'] = piece(4902, 'g4');
    dataset.data.items['4903'] = piece(4903, 'g5');
    const { rows, unmapped } = convertEquipment(dataset, SCOPES);
    expect(rows.find((row) => row.id === 4901)?.strength).toEqual({ guardsmen: 3 });
    expect(rows.find((row) => row.id === 4902)).toBeUndefined();
    expect(rows.find((row) => row.id === 4903)).toBeUndefined();
    expect(unmapped).toContainEqual({ group: 'g4', units: '3:1:9', stat: 'UNIT_POWER', pieces: 1 });
    expect(unmapped).toContainEqual({ group: 'g5', units: '5:1:30', stat: 'UNIT_POWER', pieces: 1 });
  });

  describe('trait bonus (the game\'s "strength of X units against Y units" on a piece)', () => {
    const MELEE = [41, 42];
    const FLYING = [43, 44];
    const scopes: ScopeTable = { ...SCOPES, [memberKey(MELEE)]: 'melee', [memberKey(FLYING)]: 'flying' };
    const trait = (c: number, shown: [string, string][], group = 'g41') => ({
      id: 5101,
      name: 'Invented Trait Helm',
      slot: 'helmet',
      quality_name: 'epic',
      set_id: null,
      shown,
      effects: [
        { stat: 'UNIT_POWER', unit_group: group, percent: 34, condition: null },
        { stat: 'TRAIT_BONUS', unit_group: group, percent: 0, c, condition: null },
      ],
    });
    const convert = async (item: ReturnType<typeof trait>) => {
      const dataset = (await read('equipment')) as GameDataset;
      dataset.data.unit_groups.g41 = MELEE;
      dataset.data.unit_groups.g42 = [41];
      dataset.data.unit_groups.g43 = FLYING;
      dataset.data.items['5101'] = item;
      return convertEquipment(dataset, scopes);
    };
    const AGAINST: [string, string][] = [['Strength of melee units against mounted units', '+17,0%']];

    it('reads the line as a matchup: the list is the attacker, the tooltip the target, C / 10 the value', async () => {
      const { rows } = await convert(trait(170, AGAINST));
      expect(rows.find((row) => row.id === 5101)).toMatchObject({
        strength: { melee: 34 },
        matchup: [{ attacker: 'melee', target: 'mounted', value: 17 }],
      });
    });

    it('keeps a piece that has only the trait line', async () => {
      const item = trait(170, AGAINST);
      item.effects.shift();
      const { rows } = await convert(item);
      expect(rows.find((row) => row.id === 5101)?.matchup).toEqual([
        { attacker: 'melee', target: 'mounted', value: 17 },
      ]);
    });

    it('never guesses: a tooltip that disagrees with the list or the figure, or a list with no category, is reported', async () => {
      for (const item of [
        trait(170, [['Strength of ranged units against mounted units', '+17,0%']]),
        trait(170, [['Strength of melee units against mounted units', '+12,0%']]),
        trait(170, [['Strength of Swordsmen against humans', '+17,0%']]),
        trait(170, []),
        trait(0, AGAINST),
        trait(170, AGAINST, 'g1'),
        trait(170, [['Strength of flying units against mounted units', '+17,0%']], 'g43'), // flying: seen not to apply
      ]) {
        const { rows, unmapped } = await convert(item);
        expect(rows.find((row) => row.id === 5101)?.matchup).toBeUndefined();
        expect(unmapped.some((line) => line.stat === 'TRAIT_BONUS')).toBe(true);
      }
    });
  });

  it('never maps the real union list 25202 (or any list that is a union) to a scope key', () => {
    const union = [...Array.from({ length: 135 }, (_, i) => i + 1), 5070, 888903];
    expect(Object.keys(SCOPES)).not.toContain(memberKey(union));
    expect(Object.keys(REAL_SCOPES)).not.toContain(memberKey(union));
  });

  it('knows the 12 real unit lists by members, each with its published size', () => {
    const sizes = Object.fromEntries(
      Object.entries(REAL_SCOPES).map(([key, scope]) => [scope, key.split(',').length]),
    );
    expect(sizes).toEqual({
      army: 780,
      guardsmen: 135,
      specialist: 61,
      engineers: 16,
      melee: 260,
      ranged: 176,
      mounted: 171,
      flying: 124,
      beast: 110,
      elemental: 69,
      giant: 30,
      dragon: 30,
    });
  });

  it('writes tables that pass the table schema', async () => {
    const { rows } = convertEquipment((await read('equipment')) as GameDataset, SCOPES);
    expect(validateTable('equipment.json', rows)).toEqual([]);
  });
});

describe('customizations', () => {
  it('keeps every frame and skin, with its additive bonus where it has one', async () => {
    const { rows, unmapped } = convertCustomizations((await read('customizations')) as GameDataset, SCOPES);
    expect(rows).toEqual([
      { id: 1, kind: 'frame', name: 'Plain' },
      { id: 7, kind: 'frame', name: 'Gilded', health: { army: 1 }, strength: { army: 1 } },
      { id: 8, kind: 'city', name: 'Guard Skin', strength: { guardsmen: 2 } },
    ]);
    expect(unmapped).toEqual([{ group: 'g9', units: '3:5:7', stat: 'UNIT_POWER', pieces: 1 }]);
    expect(validateTable('customizations.json', rows)).toEqual([]);
  });
});

describe('the fetch', () => {
  it('reads the index and the datasets with GET and nothing else', async () => {
    requested.length = 0;
    await fetchGameData({ base: BASE, get, scopes: SCOPES });
    expect(requested).toEqual([
      `${BASE}/latest.json`,
      `${BASE}/datasets/equipment/latest.json`,
      `${BASE}/datasets/customizations/latest.json`,
      `${BASE}/datasets/titles/latest.json`,
      `${BASE}/datasets/talents/latest.json`,
      `${BASE}/datasets/heroes_artifacts/latest.json`,
      `${BASE}/datasets/heroes/latest.json`,
    ]);
  });

  it('keeps what the data knows and no table holds: quiet with what it gives, a gap with its unit count', async () => {
    const { itemsKnown } = await fetchGameData({
      base: BASE,
      get,
      scopes: SCOPES,
      artifactNames: ['Invented Tabled'],
    });
    expect(itemsKnown.artifacts).toEqual([
      { name: 'Invented Pickaxe', gives: ['MAP_MINING_SPEED', 'UNIT_LOAD_CAPACITY'] },
      { name: 'Invented Scout Knife', units: [14] },
    ]);
    // Only the hero with every level empty: a captain with an effect is a row (or left out and named), not quiet.
    expect(itemsKnown.captains).toEqual([1]);
    expect(validateTable('itemsKnown.json', itemsKnown)).toEqual([]);
  });

  it('records the build, the hash and the schema versions it read', async () => {
    const { version } = await fetchGameData({ base: BASE, get, scopes: SCOPES });
    expect(version).toEqual({
      build: '2026-01-01-ffffffffffff',
      hash: 'f'.repeat(64),
      schemas: { customizations: 3, equipment: 2, heroes: 3, heroes_artifacts: 1, talents: 2, titles: 2 },
    });
  });

  it('refuses a schema version the converter does not know', async () => {
    const changed: typeof get = async (url) => {
      const answer = (await get(url)) as { schema_version?: number; datasets?: Record<string, unknown> };
      if (url.endsWith('/datasets/equipment/latest.json')) return { ...answer, schema_version: 1 };
      return answer;
    };
    await expect(fetchGameData({ base: BASE, get: changed, scopes: SCOPES })).rejects.toThrow(
      /equipment.*schema 1.*knows 2/s,
    );
  });

  it('builds research and the known ids from the talents dataset, matched by exact unit ids', async () => {
    const data = await fetchGameData({ base: BASE, get, scopes: SCOPES });
    expect(data.research).toEqual([
      {
        // A tech the game never names (schema 2) is named by the first line it shows.
        id: 800,
        name: 'Army strength',
        tree: 'Hall of Fame',
        group: 'hallOfFame',
        levels: [{ effectId: 8000, strength: { guardsmen: 0.5 } }],
      },
      {
        id: 1701,
        name: 'Invented guardsmen strength',
        tree: 'Army modernization',
        group: 'armyModernization',
        levels: [{ effectId: 17010, strength: { guardsmen: 0.5 } }],
      },
    ]);
    expect(data.researchKnown).toEqual({
      quiet: [802, 1710, 6000],
      noScope: [{ id: 1706, units: [3] }],
      elsewhere: [],
      clanFort: [],
      labels: [
        { tree: 'Army modernization', ids: [1706, 1710] },
        { tree: 'Hall of Fame', gives: ['BUILDING_UPGRADE_SPEED', 'HERO_LEADERSHIP'], ids: [802] },
        { tree: 'Monsters I', ids: [6000] },
      ],
    });
    expect(data.researchReport.dropped).toEqual({ BUILDING_UPGRADE_SPEED: 1, HERO_LEADERSHIP: 1 });
  });

  it('refuses the old heroes schema, and a hash that differs from the index', async () => {
    const changed =
      (change: (answer: Record<string, unknown>) => Record<string, unknown>): typeof get =>
      async (url) => {
        const answer = (await get(url)) as Record<string, unknown>;
        return url.endsWith('/datasets/heroes/latest.json') ? change(answer) : answer;
      };
    await expect(
      fetchGameData({
        base: BASE,
        get: changed((answer) => ({ ...answer, schema_version: 1 })),
        scopes: SCOPES,
      }),
    ).rejects.toThrow(/heroes.*schema 1.*knows 3/s);
    await expect(
      fetchGameData({
        base: BASE,
        get: changed((answer) => ({ ...answer, schema_version: 2 })),
        scopes: SCOPES,
      }),
    ).rejects.toThrow(/heroes.*schema 2.*knows 3/s);
    await expect(
      fetchGameData({
        base: BASE,
        get: changed((answer) => ({ ...answer, game_data: 'e'.repeat(64) })),
        scopes: SCOPES,
      }),
    ).rejects.toThrow(/heroes.*another game-data hash/);
  });

  it('adds the captains the table lacks to captains.json and to the picker order, and names the ones left out', async () => {
    const data = await fetchGameData({
      base: BASE,
      get,
      scopes: SCOPES,
      previousCaptains: [
        {
          id: 'known-captain',
          name: 'Known Captain',
          strength: { key: 'monster', perLevel: 1, stars: [0, 0, 0, 0, 0, 0, 0] },
        },
      ],
    });
    expect(data.captains.map((captain) => captain.id)).toEqual([
      'invented-captain',
      'invented-conditional-star',
      'invented-extra-scope',
      'invented-monster',
      'invented-newcomer',
      'invented-pvp',
      'invented-utility',
      'known-captain',
    ]);
    expect(data.captainReport.unplaced.map((one) => one.name)).toEqual([
      'Invented Odd',
      'Invented Bend',
      'Invented Epic',
    ]);
    expect(data.captainReport.unplacedStars.map((one) => one.name)).toEqual([
      'Invented Conditional Star',
      'Invented Extra Scope',
    ]);
    expect(data.captains.find((captain) => captain.id === 'invented-captain')?.strength?.stars).toEqual([
      0, 10, 20, 25, 30, 40, 50,
    ]);
    expect(validateTable('captains.json', data.captains)).toEqual([]);
  });

  it('refuses the old customizations schema', async () => {
    const changed: typeof get = async (url) => {
      const answer = (await get(url)) as Record<string, unknown>;
      return url.endsWith('/datasets/customizations/latest.json') ? { ...answer, schema_version: 2 } : answer;
    };
    await expect(fetchGameData({ base: BASE, get: changed, scopes: SCOPES })).rejects.toThrow(
      /customizations.*schema 2.*knows 3/s,
    );
  });

  it('reads no value from the effect line key c: every table is the same with any c', async () => {
    const withC =
      (c: number): typeof get =>
      async (url) => {
        const answer = (await get(url)) as {
          data?: { items?: Record<string, { effects?: Record<string, unknown>[] }> };
        };
        if (/\/datasets\/(equipment|customizations|titles)\//.test(url)) {
          for (const item of Object.values(answer.data?.items ?? {})) {
            for (const line of item.effects ?? []) line.c = c;
          }
        }
        return answer;
      };
    const zero = await fetchGameData({ base: BASE, get: withC(0), scopes: SCOPES });
    const big = await fetchGameData({ base: BASE, get: withC(123456), scopes: SCOPES });
    expect(big.equipment).toEqual(zero.equipment);
    expect(big.customizations).toEqual(zero.customizations);
    expect(big.titles).toEqual(zero.titles);
  });

  it('refuses a talents dataset from another origin, another schema or another hash', async () => {
    const changed =
      (change: (answer: Record<string, unknown>) => Record<string, unknown>): typeof get =>
      async (url) => {
        const answer = (await get(url)) as Record<string, unknown>;
        return url.endsWith('/datasets/talents/latest.json') ? change(answer) : answer;
      };
    await expect(
      fetchGameData({
        base: BASE,
        get: changed((answer) => ({ ...answer, schema_version: 1 })),
        scopes: SCOPES,
      }),
    ).rejects.toThrow(/talents.*schema 1.*knows 2/s);
    await expect(
      fetchGameData({
        base: BASE,
        get: changed((answer) => ({ ...answer, game_data: 'e'.repeat(64) })),
        scopes: SCOPES,
      }),
    ).rejects.toThrow(/talents.*another game-data hash/);
    const elsewhere: typeof get = async (url) => {
      const answer = (await get(url)) as { datasets?: Record<string, { url: string }> };
      if (!url.endsWith('/latest.json') || url.includes('/datasets/') || answer.datasets === undefined)
        return answer;
      return {
        ...answer,
        datasets: {
          ...answer.datasets,
          talents: { ...answer.datasets['talents'], url: 'https://other.invalid/talents.json' },
        },
      };
    };
    await expect(fetchGameData({ base: BASE, get: elsewhere, scopes: SCOPES })).rejects.toThrow(
      /talents.*other\.invalid/,
    );
  });

  it('writes the same bytes on a second run', async () => {
    const { writeGameData } = await import('../../scripts/data-fetch.ts');
    const run = async () => {
      const dir = await mkdtemp(path.join(os.tmpdir(), 'pyrrhic-fetch-'));
      await writeFile(
        path.join(dir, 'version.json'),
        await readFile(path.join(import.meta.dirname, '../../src/data/tables/version.json'), 'utf8'),
      );
      await writeFile(
        path.join(dir, 'orders.json'),
        await readFile(path.join(import.meta.dirname, '../../src/data/tables/orders.json'), 'utf8'),
      );
      await writeGameData(
        await fetchGameData({ base: BASE, get, scopes: SCOPES, previousCaptains: [] }),
        dir,
      );
      return Promise.all(
        [
          'equipment.json',
          'customizations.json',
          'research.json',
          'researchKnown.json',
          'version.json',
          'captains.json',
          'orders.json',
        ].map((file) => readFile(path.join(dir, file), 'utf8')),
      );
    };
    const first = await run();
    expect(first[0]).toContain('"id": 4002');
    expect(first[2]).toContain('"id": 1701');
    expect(first[3]).toContain('"quiet"');
    expect(first[4]).toContain('2026-01-01-ffffffffffff');
    expect(first[4]).toContain('"talents": 2');
    expect(first[5]).toContain('"id": "invented-pvp"');
    // The new captains stand last in the picker order, once each, and a second run adds none again.
    const order = (JSON.parse(first[6] ?? '{}') as { captains: string[] }).captains;
    expect(order.slice(-6)).toEqual([
      'invented-captain',
      'invented-conditional-star',
      'invented-extra-scope',
      'invented-monster',
      'invented-pvp',
      'invented-utility',
    ]);
    expect(await run()).toEqual(first);
  });
});
