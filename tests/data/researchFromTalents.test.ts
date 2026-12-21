/**
 * Research rebuilt from the hosted `talents` dataset (B-95). The tests read INVENTED datasets shaped like the
 * server's answer; nothing here calls the server. The one table-driven test rebuilds every research row we
 * already had from a dataset made out of that row, and the result must equal the row to the unit.
 * When a local copy of the hosted dataset is named by `HOSTED_TALENTS`, the committed tables are rebuilt from it.
 */
import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { SCOPES } from '../../scripts/data-fetch.ts';
import { SCOPE_UNITS } from '../../scripts/game-unit-lists.ts';
import { convertTalents, type TalentsDataset } from '../../scripts/research-from-talents.ts';
import { itemsKnown, research, researchKnown } from '../../src/data/index.ts';
import { validateTable } from '../../src/data/schema.ts';
import type { BonusKey, ResearchGroup, ResearchRecord } from '../../src/data/types.ts';
import { STAT_WORDS } from '../../src/gameImport/statWords.ts';

const unitsOf = (key: BonusKey): number[] => [...SCOPE_UNITS[key as keyof typeof SCOPE_UNITS]];
const range = (first: number, length: number) => Array.from({ length }, (_, i) => first + i);
const SCOUTS = range(26, 14);

interface Coeff {
  typeName: string | null;
  type?: number;
  affectedIds: number[];
  condition: string;
  A: number;
  B: number;
  C: number;
}
const coeff = (
  typeName: string,
  affectedIds: number[],
  B: number,
  C = 0,
  condition = 'Enabled()',
): Coeff => ({
  typeName,
  affectedIds,
  condition,
  A: 0,
  B,
  C,
});
const tech = (id: number, name: string, ...levels: Coeff[][]) => techWith(id, name, levels, []);
const techWith = (id: number, name: string | null, levels: Coeff[][], effectIds: number[]) => ({
  id,
  name,
  maxLevel: levels.length,
  levels: levels.map((coeffs, i) => {
    const effectId = effectIds[i] ?? id * 100 + i;
    return { level: i + 1, effectId, effect: { id: effectId, coeffs } };
  }),
});
const branch = (
  id: number,
  techs: ReturnType<typeof tech>[],
  type: string | null = 'tech',
  conditionDisabled: string | null = null,
) => ({
  id,
  type,
  conditionDisabled,
  techs,
});
const dataset = (...branches: ReturnType<typeof branch>[]): TalentsDataset => ({
  dataset: 'talents',
  schema_version: 2,
  game_data: 'f'.repeat(64),
  data: { branches },
});

const build = (...branches: ReturnType<typeof branch>[]) => convertTalents(dataset(...branches), SCOPES);

// ---- Every existing research row, rebuilt from a dataset made out of it ----------------------------
const BRANCH_OF: Record<ResearchGroup, number> = {
  armyModernization: 6,
  hallOfFame: 10,
  clan: 13,
  monstersBoost: 16,
};
const TWO_SQUAD_SCOPE: Record<string, BonusKey> = {
  beastsStrikeTwoSquadsChance: 'beast',
  elementalsStrikeTwoSquadsChance: 'elemental',
  dragonsStrikeTwoSquadsChance: 'dragon',
  giantsStrikeTwoSquadsChance: 'giant',
};

/** The dataset's tech for a row: B is 10000 plus one ten-thousandth per percent point. */
function techOf(row: ResearchRecord) {
  return techWith(
    row.id,
    row.name,
    row.levels.map((level) => [
      ...Object.entries(level.strength ?? {}).map(([key, pct]) =>
        coeff('UNIT_POWER', unitsOf(key as BonusKey), Math.round(10000 + pct * 100)),
      ),
      ...Object.entries(level.health ?? {}).map(([key, pct]) =>
        coeff('UNIT_HEALTH', unitsOf(key as BonusKey), Math.round(10000 + pct * 100)),
      ),
      ...Object.entries(level.againstPlayers?.strength ?? {}).map(([key, pct]) =>
        coeff('UNIT_POWER_PVP', unitsOf(key as BonusKey), Math.round(10000 + pct * 100)),
      ),
      ...Object.entries(level.againstPlayers?.health ?? {}).map(([key, pct]) =>
        coeff('UNIT_HEALTH_PVP', unitsOf(key as BonusKey), Math.round(10000 + pct * 100)),
      ),
      ...Object.entries(level.special ?? {}).map(([key, pct]) =>
        coeff(
          'UNIT_DOUBLE_TURN_PROBABILITY',
          unitsOf(TWO_SQUAD_SCOPE[key] as BonusKey),
          0,
          Math.round(pct * 10),
        ),
      ),
    ]),
    row.levels.map((level) => level.effectId),
  );
}

describe('the rows we already had', () => {
  it('covers every group, so the table-driven test leaves nothing out', () => {
    expect(new Set(research.map((row) => row.group))).toEqual(new Set(Object.keys(BRANCH_OF)));
  });

  it.each(research.map((row) => [`${row.id} ${row.name}`, row] as const))(
    '%s: the per-level bonus equals the old one to the unit',
    (_, row) => {
      const { rows } = build(branch(BRANCH_OF[row.group], [techOf(row)]));
      expect(rows).toEqual([row]);
    },
  );

  it('rebuilds the whole committed table from the whole fixture, and nothing else is a row', () => {
    const branches = Object.entries(BRANCH_OF).map(([group, id]) =>
      branch(id, research.filter((row) => row.group === group).map(techOf)),
    );
    expect(build(...branches).rows).toEqual(research);
  });
});

describe('matching by effect, never by name', () => {
  const hall = (id: number, name: string, ...stats: [string, number[], number][]) =>
    tech(
      id,
      name,
      stats.map(([stat, units, B]) => coeff(stat, units, B)),
    );

  it('keeps 800 strength and 801 health, and gives 802 (building speed, tech speed, leadership) no army bonus', () => {
    const army = unitsOf('army');
    const result = build(
      branch(
        10,
        [
          hall(800, "Ranged units' strength I", ['UNIT_POWER', army, 10050], ['HERO_MASTERY', [], 10010]),
          hall(801, "Mounted units' strength I", ['UNIT_HEALTH', army, 10050], ['HERO_DOMINANCE', [], 10010]),
          hall(
            802,
            "Melee units' strength I",
            ['BUILDING_UPGRADE_SPEED', [], 10010],
            ['FACTORY_TECH_SPEED', [], 10010],
            ['HERO_LEADERSHIP', [], 10010],
          ),
        ],
        null,
      ),
    );
    expect(result.rows.map((row) => row.id)).toEqual([800, 801]);
    expect(result.rows[0]?.levels).toEqual([{ effectId: 80000, strength: { army: 0.5 } }]);
    // (No against-players coefficient in this invented set, so no against-players figure.)
    expect(result.rows[1]?.levels).toEqual([{ effectId: 80100, health: { army: 0.5 } }]);
    expect(result.known.quiet).toContain(802);
  });

  it('keeps what a tech gives against other players apart, at its own value (Hall of Fame 800, 801)', () => {
    const army = unitsOf('army');
    const { rows, dropped } = build(
      branch(10, [
        hall(800, 'S', ['UNIT_POWER', army, 19000], ['UNIT_POWER_PVP', army, 19300]),
        hall(801, 'H', ['UNIT_HEALTH', army, 19000], ['UNIT_HEALTH_PVP', army, 19300]),
      ]),
    );
    expect(rows.map((row) => row.levels)).toEqual([
      [{ effectId: 80000, strength: { army: 90 }, againstPlayers: { strength: { army: 93 } } }],
      [{ effectId: 80100, health: { army: 90 }, againstPlayers: { health: { army: 93 } } }],
    ]);
    expect(dropped).toEqual({});
  });

  it('reads B as one ten-thousandth per level: 10050 is +0.5 %, 10033 is +0.33 %', () => {
    const { rows } = build(
      branch(6, [
        tech(
          1,
          'Melee',
          [coeff('UNIT_POWER', unitsOf('melee'), 10050)],
          [coeff('UNIT_POWER', unitsOf('melee'), 10083)],
        ),
        tech(2, 'Melee 2', [coeff('UNIT_POWER', unitsOf('melee'), 10033)]),
      ]),
    );
    expect(rows[0]?.levels.map((level) => level.strength)).toEqual([{ melee: 0.5 }, { melee: 0.83 }]);
    expect(rows[1]?.levels[0]?.strength).toEqual({ melee: 0.33 });
  });
});

describe('what the game knows besides the rows', () => {
  it('knows a tech whose effect is empty and carries nothing: Monsters III and IV', () => {
    const { rows, known } = build(
      branch(15, [tech(6000, 'Monsters III', []), tech(5000, 'Monsters IV', [])]),
    );
    expect(rows).toEqual([]);
    expect(known.quiet).toEqual([5000, 6000]);
  });

  it('knows a tech with only economy stats as quiet, and counts the stats it left out by name', () => {
    const { known, dropped } = build(
      branch(3, [
        tech(10, 'Farms', [coeff('MINE_PRODUCTION_SPEED', [2], 10100), coeff('STORAGE_BOOST', [], 10100)]),
        tech(11, 'More farms', [coeff('MINE_PRODUCTION_SPEED', [2], 10200)]),
      ]),
    );
    expect(known.quiet).toEqual([10, 11]);
    expect(dropped).toEqual({ MINE_PRODUCTION_SPEED: 2, STORAGE_BOOST: 1 });
  });

  it('knows a tech whose effect has a type id and no name (hosted type 122) as quiet, and counts it by id', () => {
    const nameless = { ...coeff('', [9291010, 9301010], 10500), typeName: null, type: 122 };
    const { known, dropped, rows } = build(branch(27, [tech(27000, 'Odd', [nameless], [nameless])]));
    expect(rows).toEqual([]);
    expect(known.quiet).toEqual([27000]);
    expect(dropped).toEqual({ 'type 122': 2 });
  });

  it('counts a nameless effect beside an army figure without losing the figure', () => {
    const nameless = { ...coeff('', [9291010], 10500), typeName: null, type: 122 };
    const { rows, dropped } = build(
      branch(6, [tech(40, 'Mixed', [nameless, coeff('UNIT_POWER', unitsOf('melee'), 10100)])]),
    );
    expect(rows.map((r) => r.id)).toEqual([40]);
    expect(dropped).toEqual({ 'type 122': 1 });
  });

  it('refuses a nameless effect of a type id nobody has seen, naming the tech', () => {
    const nameless = { ...coeff('', unitsOf('melee'), 10100), typeName: null, type: 999 };
    expect(() => build(branch(6, [tech(99, 'Odd', [nameless])]))).toThrow(/99 \(Odd\).*type 999/);
  });

  it('counts the figures of a branch shut outside one realm group (Clan Duel, branch 28) as elsewhere', () => {
    const { known, rows } = build(
      branch(
        28,
        [tech(30000, "Ranged units' strength I", [coeff('UNIT_POWER', unitsOf('ranged'), 10100)])],
        'tech',
        '!IsCurrentRealmInGroup("duel_battler_group")',
      ),
    );
    expect(rows).toEqual([]);
    expect(known.elsewhere).toEqual([30000]);
  });

  it('still refuses an Enabled() army bonus in a branch with no group and no realm condition', () => {
    expect(() =>
      build(branch(28, [tech(30000, 'Odd', [coeff('UNIT_POWER', unitsOf('ranged'), 10100)])], 'tech', null)),
    ).toThrow(/Odd.*branch 28/);
  });

  it('counts a unit list with no scope key, with its member count, and does not drop it silently', () => {
    const result = build(
      branch(6, [
        tech(1706, "Scouts' strength I", [coeff('UNIT_POWER', SCOUTS, 10100)]),
        tech(1711, "Scouts' health I", [coeff('UNIT_HEALTH', SCOUTS, 10100)]),
      ]),
    );
    expect(result.rows).toEqual([]);
    expect(result.known.noScope).toEqual([
      { id: 1706, units: [14] },
      { id: 1711, units: [14] },
    ]);
    expect(result.unplaced).toEqual([
      { id: 1706, name: "Scouts' strength I", stat: 'UNIT_POWER', units: 14 },
      { id: 1711, name: "Scouts' health I", stat: 'UNIT_HEALTH', units: 14 },
    ]);
  });

  it('reports a figure on no-scope units even when the tech also has a row figure', () => {
    const { rows, known, unplaced } = build(
      branch(6, [
        tech(7, 'Mixed', [coeff('UNIT_POWER', unitsOf('melee'), 10100), coeff('UNIT_POWER', SCOUTS, 10100)]),
      ]),
    );
    expect(rows.map((row) => row.id)).toEqual([7]);
    expect(rows[0]?.levels[0]).toEqual({ effectId: 700, strength: { melee: 1 } });
    expect(known.noScope).toEqual([]);
    expect(unplaced).toEqual([{ id: 7, name: 'Mixed', stat: 'UNIT_POWER', units: 14 }]);
  });

  it('never confuses two lists with the same size and ends: one swapped member is no scope', () => {
    const ranged = unitsOf('ranged');
    const lookalike = [...ranged.slice(0, 10), 99999, ...ranged.slice(11)];
    expect(lookalike).toHaveLength(ranged.length);
    expect([lookalike[0], lookalike.at(-1)]).toEqual([ranged[0], ranged.at(-1)]);
    const result = build(
      branch(6, [
        tech(1, 'Real ranged', [coeff('UNIT_POWER', ranged, 10100)]),
        tech(2, 'Lookalike', [coeff('UNIT_POWER', lookalike, 10100)]),
      ]),
    );
    expect(result.rows.map((row) => row.id)).toEqual([1]);
    expect(result.known.noScope).toEqual([{ id: 2, units: [ranged.length] }]);
  });

  it('knows VIP, and another realm only, as counted elsewhere', () => {
    const { rows, known } = build(
      branch(0, [tech(1000, 'VIP', [coeff('UNIT_POWER', unitsOf('army'), 10100)])], null),
      branch(9, [
        tech(9000, 'Skylands', [coeff('UNIT_POWER', unitsOf('ranged'), 10100, 0, 'IsCurrentRealm(85)')]),
      ]),
    );
    expect(rows).toEqual([]);
    expect(known.elsewhere).toEqual([1000, 9000]);
  });

  it('shows the Clan Fort techs with their level, in the order of their ids', () => {
    const { known, rows } = build(
      branch(22, [
        tech(44, 'Ballistae %level%', []),
        tech(30, 'Ballistae %level%', []),
        tech(47, 'Strength of reinforcements %level%', [coeff('UNIT_POWER', unitsOf('army'), 10100)]),
        tech(33, 'Strength of reinforcements %level%', [coeff('UNIT_POWER', unitsOf('army'), 10100)]),
        tech(37, 'Ballistae %level%', []),
      ]),
    );
    expect(rows).toEqual([]);
    expect(known.clanFort).toEqual([
      { id: 30, level: 3 },
      { id: 33, level: 3 },
      { id: 37, level: 4 },
      { id: 44, level: 5 },
      { id: 47, level: 4 },
    ]);
    expect(known.quiet).toEqual([]);
  });

  it('leaves the hero-ability trees to talents.json', () => {
    const { rows, known } = build(
      branch(18, [tech(25000, 'Hero', [coeff('UNIT_POWER', unitsOf('army'), 10100)])], 'heroAbility'),
    );
    expect(rows).toEqual([]);
    expect(Object.values(known).flat()).toEqual([]);
  });
});

describe('a changed game stops the build', () => {
  it('refuses an unknown unit stat, naming the tech', () => {
    expect(() => build(branch(6, [tech(99, 'Odd', [coeff('UNIT_LUCK', unitsOf('melee'), 10100)])]))).toThrow(
      /99 \(Odd\).*UNIT_LUCK/,
    );
  });

  it('refuses an army bonus in a branch that has no group', () => {
    expect(() => build(branch(3, [tech(99, 'Odd', [coeff('UNIT_POWER', unitsOf('melee'), 10100)])]))).toThrow(
      /Odd.*branch 3/,
    );
  });

  it('refuses a figure with an offset, a scale or a condition in a table branch', () => {
    const melee = unitsOf('melee');
    const bad = (extra: Coeff) => () => build(branch(6, [tech(99, 'Odd', [extra])]));
    expect(bad({ ...coeff('UNIT_POWER', melee, 10100), A: 5 })).toThrow(/Odd.*offset/);
    expect(bad(coeff('UNIT_POWER', melee, 10100, 3))).toThrow(/Odd.*scale/);
    expect(bad(coeff('UNIT_POWER', melee, 10100, 0, 'IsCurrentRealm(85)'))).toThrow(/Odd.*condition/);
  });

  it('refuses levels that change different stats', () => {
    expect(() =>
      build(
        branch(6, [
          tech(
            99,
            'Odd',
            [coeff('UNIT_POWER', unitsOf('melee'), 10100)],
            [coeff('UNIT_HEALTH', unitsOf('melee'), 10100)],
          ),
        ]),
      ),
    ).toThrow(/Odd.*different stats/);
  });
});

describe('what a tech with no row is, said by tree and by stat', () => {
  it('names the tree and what the tech gives, and leaves the army stats out', () => {
    const economy = {
      ...branch(3, [
        tech(1, 'Invented speed', [
          coeff('BUILDING_UPGRADE_SPEED', [], 10100),
          coeff('HERO_LEADERSHIP', [], 10010),
        ]),
        tech(2, 'Invented twin', [
          coeff('HERO_LEADERSHIP', [], 10010),
          coeff('BUILDING_UPGRADE_SPEED', [], 10100),
        ]),
        tech(3, 'Invented leftover', []),
      ]),
      name: 'Economy',
    };
    const hall = branch(10, [tech(802, 'Invented strength', [coeff('FACTORY_TECH_SPEED', [], 10125)])]);
    expect(build(economy, hall).known.labels).toEqual([
      { tree: 'Economy', ids: [3] },
      { tree: 'Economy', gives: ['BUILDING_UPGRADE_SPEED', 'HERO_LEADERSHIP'], ids: [1, 2] },
      { tree: 'Hall of Fame', gives: ['FACTORY_TECH_SPEED'], ids: [802] },
    ]);
  });
});

describe('the committed tables', () => {
  it('pass their schemas', () => {
    expect(validateTable('research.json', research)).toEqual([]);
    expect(validateTable('researchKnown.json', researchKnown)).toEqual([]);
  });

  it('has a short word for every stat a tech with no row carries', () => {
    const stats = [researchKnown.labels, itemsKnown.artifacts, itemsKnown.equipment].flatMap((groups) =>
      groups.flatMap((group) => group.gives ?? []),
    );
    expect(stats.filter((stat) => STAT_WORDS[stat] === undefined)).toEqual([]);
  });

  it('know the ids the ticket names: Monsters III and IV quiet, Hall of Fame 802 quiet, scouts with their count', () => {
    expect(researchKnown.quiet).toEqual(expect.arrayContaining([5000, 6000, 802]));
    expect(researchKnown.noScope).toEqual(
      expect.arrayContaining([
        { id: 1706, units: [14] },
        { id: 1711, units: [14] },
        { id: 10105, units: [14] },
      ]),
    );
  });

  it('keep Hall of Fame 800 (strength) and 801 (health) rows, and no row for 802', () => {
    const hall = research.filter((row) => row.group === 'hallOfFame').map((row) => row.id);
    expect(hall).toEqual([800, 801]);
  });

  it('give every Hall of Fame level its against-players figure, and no army total names two levels', () => {
    for (const row of research.filter((r) => r.group === 'hallOfFame')) {
      const stat = row.id === 800 ? 'strength' : 'health';
      const army = row.levels.map((level) => level[stat]?.army ?? 0);
      expect(army.every((value, i) => value > (army[i - 1] ?? 0))).toBe(true);
      expect(row.levels.every((level) => level.againstPlayers?.[stat]?.army !== undefined)).toBe(true);
    }
    // The two figures differ at the top, so one is never read for the other.
    const top = research.find((r) => r.id === 800)!.levels.at(-1)!;
    expect([top.strength?.army, top.againstPlayers?.strength?.army]).toEqual([250, 360]);
  });

  it('list no tech twice: a row is not also a known id', () => {
    const ids = [
      ...research.map((row) => row.id),
      ...researchKnown.quiet,
      ...researchKnown.noScope.map((row) => row.id),
      ...researchKnown.elsewhere,
      ...researchKnown.clanFort.map((row) => row.id),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });
});

const HOSTED = process.env['HOSTED_TALENTS'];
describe.skipIf(HOSTED === undefined || !existsSync(HOSTED))(
  'against a local copy of the hosted dataset',
  () => {
    it('rebuilds the committed research table and known ids exactly', () => {
      const rebuilt = convertTalents(JSON.parse(readFileSync(HOSTED!, 'utf8')) as TalentsDataset, SCOPES);
      expect(rebuilt.rows).toEqual(research);
      expect(rebuilt.known).toEqual(researchKnown);
    });
  },
);

describe('schema 2: nameless and leftover techs', () => {
  const nameless = (id: number, texts: string[]) => ({
    ...tech(id, 'unused', [coeff('UNIT_POWER', unitsOf('melee'), 10050)]),
    name: null,
    description: null,
    nameUnshown: true,
    levels: [
      {
        level: 1,
        effectId: id * 100,
        props: texts.map((text) => ({ text, value: '+0,5%' })),
        effect: { id: id * 100, coeffs: [coeff('UNIT_POWER', unitsOf('melee'), 10050)] },
      },
    ],
  });

  it('names a tech the game leaves nameless by the first line it shows, and keeps the figure', () => {
    const { rows } = build(branch(10, [nameless(800, ['Army strength', 'Authority'])], null));
    expect(rows).toEqual([
      {
        id: 800,
        name: 'Army strength',
        tree: 'Hall of Fame',
        group: 'hallOfFame',
        levels: [{ effectId: 80000, strength: { melee: 0.5 } }],
      },
    ]);
  });

  it('stops on a nameless tech that shows no line to name it by', () => {
    expect(() => build(branch(10, [nameless(800, [])], null))).toThrow(/800.*no name/);
  });

  it('files a leftover tech with no effect among the quiet ones, and still reads one that has a figure', () => {
    const left = (id: number, coeffs: Coeff[]) => ({
      ...tech(id, 'Old', coeffs),
      description: '(!!!)Irrelevant(!!!)',
      leftover: true,
    });
    const { rows, known } = build(
      branch(6, [left(704, []), left(705, [coeff('UNIT_POWER', unitsOf('melee'), 10050)])]),
    );
    expect(known.quiet).toEqual([704]);
    expect(rows.map((row) => row.id)).toEqual([705]);
  });
});
