/**
 * The research table is built from the owner's recon dump by `scripts/research-convert.ts` (B-72).
 * A small hand-made dump checks the decoding rules; the two sample reports check the committed table;
 * when the real dump is on this machine the whole table is rebuilt from it and must equal what is committed.
 */
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

import { convertResearch, type ResearchDump } from '../../scripts/research-convert.ts';
import { DUMP_SOURCE } from '../../scripts/talents-convert.ts';
import { research, talents } from '../../src/data/index.ts';

const range = (first: number, length: number) => Array.from({ length }, (_, i) => first + i);
const MELEE = range(6, 260);
const BEASTS = range(31, 110);
const SCOUTS = range(26, 14);

const coeff = (typeName: string, affectedIds: number[], B: number, C = 0) => ({
  typeName,
  affectedIds,
  condition: 'Enabled()',
  A: 0,
  B,
  C,
});
type Coeff = ReturnType<typeof coeff>;
const tech = (id: number, name: string, ...levels: Coeff[][]) => ({
  id,
  name,
  levels: levels.map((coeffs, i) => ({ level: i + 1, effectId: id * 10 + i, effect: { coeffs } })),
});

const dump: ResearchDump = {
  branches: [
    {
      id: 6,
      techs: [
        tech(1, 'Melee', [coeff('UNIT_POWER', MELEE, 10300)], [coeff('UNIT_POWER', MELEE, 10600)]),
        tech(2, 'Scouts', [coeff('UNIT_POWER', SCOUTS, 10300)]),
      ],
    },
    {
      id: 16,
      techs: [
        tech(3, 'Beasts twice', [coeff('UNIT_DOUBLE_TURN_PROBABILITY', BEASTS, 0, 5)]),
        tech(4, 'Beasts block', [coeff('UNIT_BLOCK_PROBABILITY', BEASTS, 0, 5)]),
      ],
    },
    {
      id: 10,
      techs: [
        tech(5, 'Hall', [
          coeff('UNIT_HEALTH', range(1, 780), 10050),
          coeff('UNIT_HEALTH_PVP', range(1, 780), 10050),
          coeff('HERO_DOMINANCE', [], 10010),
        ]),
      ],
    },
    { id: 22, techs: [tech(6, 'Reinforcements', [coeff('UNIT_POWER', range(1, 780), 10300)])] },
  ],
};

const odd = (branch: number, extra: Coeff) => {
  const copy = structuredClone(dump);
  copy.branches.push({ id: branch, techs: [tech(99, 'Odd node', [extra])] });
  return copy;
};

describe('convertResearch', () => {
  it('keeps what changes an army figure, with effect ids and the total per level', () => {
    expect(convertResearch(dump)).toEqual([
      {
        id: 1,
        name: 'Melee',
        tree: 'Army modernization',
        group: 'armyModernization',
        levels: [
          { effectId: 10, strength: { melee: 3 } },
          { effectId: 11, strength: { melee: 6 } },
        ],
      },
      {
        id: 3,
        name: 'Beasts twice',
        tree: 'Monsters boost',
        group: 'monstersBoost',
        levels: [{ effectId: 30, special: { beastsStrikeTwoSquadsChance: 0.5 } }],
      },
      {
        id: 5,
        name: 'Hall',
        tree: 'Hall of Fame',
        group: 'hallOfFame',
        levels: [{ effectId: 50, health: { army: 0.5 } }],
      },
    ]);
  });

  it('refuses an unknown stat, naming the node', () => {
    expect(() => convertResearch(odd(6, coeff('UNIT_LUCK', MELEE, 10100)))).toThrow(
      /99 \(Odd node\).*UNIT_LUCK/,
    );
  });

  it('refuses an unknown set of units, naming the node', () => {
    expect(() => convertResearch(odd(6, coeff('UNIT_POWER', [7, 8], 10100)))).toThrow(/Odd node.*units/);
  });

  it('refuses an army bonus in a branch it has no group for', () => {
    expect(() => convertResearch(odd(3, coeff('UNIT_POWER', MELEE, 10100)))).toThrow(/Odd node.*branch 3/);
  });
});

interface Source {
  effect_id: number;
  name: string;
  stat: 'strength' | 'health' | 'crit';
  pct: number;
}
const reportLines = ['full', 'loss'].flatMap((which) => {
  const report = JSON.parse(readFileSync(`src/report/fixtures/pyrrhic-v1-arachne-${which}.json`, 'utf8')) as {
    bonuses_by_unit: Record<string, { sources: Source[] }>;
  };
  return Object.values(report.bonuses_by_unit)
    .flatMap((unit) => unit.sources)
    .filter((source) => source.name.includes(', research level '));
});

/**
 * Whether a report line is a level of a research node (by effect id) or a rank of a hero talent. A research
 * node of one stat covers one of health or strength; the value must be the one the report states.
 */
function matches({ effect_id, name, stat, pct }: Source): boolean {
  const [node, level] = name.split(', research level ');
  const rank = Number(level);
  const row = research.find((r) => r.levels.some((l) => l.effectId === effect_id));
  if (row !== undefined) {
    const entry = row.levels[rank - 1];
    if (row.name !== node || entry?.effectId !== effect_id || stat === 'crit') return false;
    return Object.values(entry[stat] ?? {}).includes(pct);
  }
  const statKind = { strength: 'UNIT_POWER', health: 'UNIT_HEALTH', crit: 'UNIT_CRIT' }[stat];
  return talents.some((t) => t.name === node && t.stats.includes(statKind) && t.values[rank - 1] === pct);
}

describe('the sample reports', () => {
  it('match every research line to a node and level', () => {
    expect(reportLines.length).toBeGreaterThan(0);
    expect(reportLines.filter((line) => !matches(line))).toEqual([]);
  });
});

describe.skipIf(!(DUMP_SOURCE !== null && existsSync(DUMP_SOURCE)))('against the recon dump', () => {
  it('rebuilds exactly the committed table', async () => {
    const rebuilt = convertResearch(JSON.parse(await readFile(DUMP_SOURCE!, 'utf8')) as ResearchDump);
    expect(rebuilt).toEqual(research);
  });
});
