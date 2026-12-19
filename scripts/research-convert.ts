/**
 * SUPERSEDED by `research-from-talents.ts` (B-95), which builds the same table from the hosted `talents` dataset
 * on `pnpm data:fetch`; rebuilt from the 2026-12-18 dataset it gives the committed `research.json` byte for byte
 * (`tests/data/researchFromTalents.test.ts`). Kept only to read a recon dump offline; do not extend it.
 *
 * Reshapes the research and clan branches of the recon dump of the game's talents (`talents.json`) into
 * `src/data/tables/research.json` (B-72). The hero-ability trees of the same dump are `talents-convert.ts`.
 *
 * Kept: every node that changes army strength, army health or a monster race's "strike two squads" chance.
 * A stat, a set of units or a branch the decoder does not know throws, naming the node, so a changed game
 * cannot slip through as a wrong table.
 *
 * Run it with `pnpm data:research <path to talents.json>`, or set `TALENTS_DUMP` to the path.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { canonicalText, TABLES_DIR } from './data-tables.ts';
import { DUMP_SOURCE } from './talents-convert.ts';
import type {
  BonusKey,
  ResearchGroup,
  ResearchLevel,
  ResearchRecord,
  SpecialKey,
} from '../src/data/types.ts';

/** The branches that fill the table. Branch 10 has no name in the dump: it is the captains' Hall of Fame. */
const BRANCHES: Record<number, { tree: string; group: ResearchGroup }> = {
  6: { tree: 'Army modernization', group: 'armyModernization' },
  10: { tree: 'Hall of Fame', group: 'hallOfFame' },
  13: { tree: 'Allies', group: 'clan' },
  16: { tree: 'Monsters boost', group: 'monstersBoost' },
};

/**
 * Branches whose army figures are left out on purpose: 0 is VIP (`vip.json`), 9 counts in the Skylands realm
 * only, 18 to 21 are the hero trees (`talents.json`), 22 counts for reinforcements and fortifications only.
 */
const LEFT_OUT = new Set([0, 9, 18, 19, 20, 21, 22]);

const COMBAT_STATS = new Set(['UNIT_POWER', 'UNIT_HEALTH', 'UNIT_DOUBLE_TURN_PROBABILITY', 'UNIT_CRIT']);

/** Stats that change no figure the app totals: economy, speed, capacity, against players, damage blocking. */
const IGNORED_STATS = new Set([
  'BUILDING_UPGRADE_SPEED',
  'CARAVAN_CAPACITY',
  'CARAVAN_SPEED',
  'CARAVAN_TAX',
  'CLAN_BUFF_TIME',
  'CLAN_BUILDING_PRICE',
  'CLAN_BUILDING_UPGRADE_SPEED',
  'CLAN_CARAVAN_CAPACITY',
  'CLAN_CARAVAN_SPEED',
  'CLAN_CARAVAN_TAX',
  'CLAN_FACTORY_INSTANT_PRICE_CUT',
  'CLAN_FACTORY_PRICE_CUT',
  'CLAN_FACTORY_TECH_SPEED',
  'CLAN_MAX_MEMBERS',
  'COMBINE_SAVE_CHANCE',
  'EATING_SPEED',
  'EQUIPMENT_REPAIR_PRICE',
  'FACTORY_CRAFT_PRICE',
  'FACTORY_CRAFT_SPEED',
  'FACTORY_PRICE_CUT',
  'FACTORY_PRODUCTION_SPEED',
  'FACTORY_QUEUE_LENGTH',
  'FACTORY_TECH_SPEED',
  'FORT_MAX_COUNT',
  'FREE_QUEST_SPEEDUP',
  'FREE_SPEEDUP',
  'HERO_DOMINANCE',
  'HERO_LEADERSHIP',
  'HERO_MARCH_SPEED',
  'HERO_MASTERY',
  'HERO_MAX_MARCH_TIME',
  'HERO_SHOP_SPEED',
  'MAP_MINING_SPEED',
  'MARCH_SPEED',
  'MINE_PRODUCTION_SPEED',
  'PORTAL_MAX_LIFE_TIME',
  'QUEST_PACK_SIZE',
  'REWARD_CURRENCY_BONUS',
  'REWARD_EQUIPMENT_DURABILITY_BONUS',
  'REWARD_EXP_BONUS',
  'SKLEP_CRIT_PROBABILITY',
  'SKLEP_PRICE_CUT',
  'SKLEP_STRIKE_DAMAGE',
  'STORAGE_BOOST',
  'UNIT_BLOCK_PROBABILITY',
  'UNIT_HEALTH_PVP',
  'UNIT_LOAD_CAPACITY',
  'UNIT_MAX_MARCH_TIME',
  'UNIT_POWER_PVP',
]);

/**
 * The game's unit lists, each known by `<number of units>:<first unit id>`. `null` is a list the app has no
 * bonus key for (scouts, fortifications).
 */
const TARGETS: Record<string, BonusKey | null> = {
  '780:1': 'army',
  '260:6': 'melee',
  '176:1': 'ranged',
  '171:11': 'mounted',
  '124:31': 'flying',
  '16:16': 'engineers',
  '14:26': null,
  '15:45': null,
  '110:31': 'beast',
  '69:119': 'elemental',
  '30:105': 'giant',
  '30:113': 'dragon',
};

const TWO_SQUADS: Partial<Record<BonusKey, SpecialKey>> = {
  beast: 'beastsStrikeTwoSquadsChance',
  elemental: 'elementalsStrikeTwoSquadsChance',
  dragon: 'dragonsStrikeTwoSquadsChance',
  giant: 'giantsStrikeTwoSquadsChance',
};

interface Coeff {
  typeName: string;
  affectedIds: number[] | null;
  condition: string | null;
  A: number;
  B: number;
  C: number;
}
interface Tech {
  id: number;
  name: string;
  levels: { level: number; effectId: number; effect: { coeffs: Coeff[] } }[];
}
export interface ResearchDump {
  branches: { id: number; techs: Tech[] }[];
}

function fail(tech: Tech, why: string): never {
  throw new Error(`research ${tech.id} (${tech.name}): ${why}`);
}

/** The figures of one level the app totals. */
function convertLevel(tech: Tech, coeffs: Coeff[]): Omit<ResearchLevel, 'effectId'> {
  const out: Omit<ResearchLevel, 'effectId'> = {};
  for (const { typeName, affectedIds, condition, A, B, C } of coeffs) {
    if (IGNORED_STATS.has(typeName)) continue;
    if (!COMBAT_STATS.has(typeName) || typeName === 'UNIT_CRIT') fail(tech, `unknown stat ${typeName}`);
    const ids = affectedIds ?? [];
    const key = TARGETS[`${ids.length}:${ids[0]}`];
    if (key === undefined) fail(tech, `unknown units (${ids.length} from ${ids[0]})`);
    if (condition !== 'Enabled()' || A !== 0) fail(tech, `${typeName} has a condition or an offset`);
    if (key === null) continue;
    if (typeName === 'UNIT_DOUBLE_TURN_PROBABILITY') {
      const special = TWO_SQUADS[key];
      if (special === undefined || B !== 0) fail(tech, 'strike two squads of an unknown shape');
      // C counts tenths of a percent: 5 is +0.5 %.
      out.special = { ...out.special, [special]: C / 10 };
    } else {
      if (C !== 0) fail(tech, `${typeName} has a scale`);
      const stat = typeName === 'UNIT_POWER' ? 'strength' : 'health';
      // B is 10000 plus basis points: 10050 is +0.5 %.
      out[stat] = { ...out[stat], [key]: (B - 10000) / 100 };
    }
  }
  return out;
}

const shape = (level: Omit<ResearchLevel, 'effectId'>): string =>
  JSON.stringify(level, (_, value: unknown) => (typeof value === 'number' ? 0 : value));

/** Every node with an army figure, by id. */
export function convertResearch(dump: ResearchDump): ResearchRecord[] {
  const rows: ResearchRecord[] = [];
  for (const branch of dump.branches) {
    if (LEFT_OUT.has(branch.id)) continue;
    const place = BRANCHES[branch.id];
    for (const tech of branch.techs) {
      const levels = tech.levels.map((level, index) => {
        if (level.level !== index + 1) fail(tech, `level ${level.level} out of place`);
        return { effectId: level.effectId, ...convertLevel(tech, level.effect.coeffs) };
      });
      const shapes = new Set(levels.map(({ effectId: _, ...figures }) => shape(figures)));
      if (shapes.size > 1) fail(tech, 'its levels change different stats');
      if (shapes.size === 0 || shapes.has('{}')) continue;
      if (place === undefined) fail(tech, `an army bonus in branch ${branch.id}, which has no group`);
      rows.push({ id: tech.id, name: tech.name, ...place, levels });
    }
  }
  return rows.sort((a, b) => a.id - b.id);
}

async function main() {
  const source = process.argv[2] ?? DUMP_SOURCE;
  if (source === null)
    throw new Error(
      'Give the path of the recon talents.json: pnpm data:research <path>, or set TALENTS_DUMP.',
    );
  const rows = convertResearch(JSON.parse(await readFile(source, 'utf8')) as ResearchDump);
  const text = await canonicalText('research.json', rows as never);
  await writeFile(path.join(TABLES_DIR, 'research.json'), text);
  console.warn(`research.json: ${rows.length} nodes from ${source}`);
}

if (process.argv[1]?.endsWith('research-convert.ts')) await main();
