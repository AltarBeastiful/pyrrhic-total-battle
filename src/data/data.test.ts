/**
 * The guard rail for every data pull request (ADR-0007).
 *
 * Three layers:
 *  1. schema — every table parses against its zod schema;
 *  2. integrity — ids are unique, kill orders and the captain picker reference units that exist, and the
 *     tier/category rules the game itself follows still hold;
 *  3. parity — the tables carry exactly the numbers of the research capture they were reshaped from
 *     (`docs/research/totalstack-data`), so the reshaping is provably lossless. When a value is corrected
 *     against the game, this is the test that has to be updated together with `CHANGELOG.md`.
 */
import { describe, expect, it } from 'vitest';

import researchArtifactBase from '../../docs/research/totalstack-data/artifact-base-strength-by-level.json';
import researchArtifactStar from '../../docs/research/totalstack-data/artifact-star-strength-by-level.json';
import researchCaptainOrder from '../../docs/research/totalstack-data/captain-order.json';
import researchCaptainsJson from '../../docs/research/totalstack-data/captains.json';
import researchMonsterOrder from '../../docs/research/totalstack-data/default-monster-order.json';
import researchTroopOrder from '../../docs/research/totalstack-data/default-troop-order.json';
import researchEquipmentJson from '../../docs/research/totalstack-data/equipment.json';
import researchHeroesJson from '../../docs/research/totalstack-data/heroes.json';
import researchMercenariesJson from '../../docs/research/totalstack-data/mercenaries.json';
import researchMonstersJson from '../../docs/research/totalstack-data/monsters.json';
import researchTempleJson from '../../docs/research/totalstack-data/temple-revival-cost-multiplier.json';
import researchTitlesJson from '../../docs/research/totalstack-data/titles.json';
import researchTroopsJson from '../../docs/research/totalstack-data/troops.json';
import {
  artifacts,
  battleSelection,
  capacities,
  dragons,
  captains,
  citadels,
  customMercenaryToUnit,
  customizations,
  equipment,
  equipmentPieces,
  equipmentIdAt,
  equipmentRecordOf,
  resolveEquipmentId,
  events,
  getUnits,
  heroes,
  mercenaries,
  monsters,
  orders,
  otherPills,
  research as researchNodes,
  itemsKnown,
  researchKnown,
  talents,
  temple,
  titles,
  troops,
  unitById,
  unitsByPool,
  version,
  vip,
} from './index.ts';
import { TABLE_FILES, validateTable, type TableFile } from './schema.ts';
import { QUALITIES, type Quality } from './types.ts';

const TABLES: Record<TableFile, unknown> = {
  'artifacts.json': artifacts,
  'battleSelection.json': battleSelection,
  'capacities.json': capacities,
  'captains.json': captains,
  'citadels.json': citadels,
  'dragons.json': dragons,
  'customizations.json': customizations,
  'equipment.json': equipmentPieces,
  'equipmentAliases.json': equipment,
  'events.json': events,
  'heroes.json': heroes,
  'mercenaries.json': mercenaries,
  'monsters.json': monsters,
  'orders.json': orders,
  'otherPills.json': otherPills,
  'research.json': researchNodes,
  'itemsKnown.json': itemsKnown,
  'researchKnown.json': researchKnown,
  'talents.json': talents,
  'temple.json': temple,
  'titles.json': titles,
  'troops.json': troops,
  'version.json': version,
  'vip.json': vip,
};

/** The research capture the tables were reshaped from: test-only input, never imported by the app. */
const research = <T>(rows: unknown): T => rows as T;

interface ResearchUnit {
  id: string;
  name: string;
  pillLabel: string;
  tier: number;
  tags?: string[];
  health: number;
  strength: number;
  leadershipCost?: number;
  dominanceCost?: number;
  authorityCost?: number;
  strengthAgainst?: Record<string, number>;
  doubleDamageChance?: number;
  revivalCost: { gold: number };
  trainingTime?: { seconds: number };
  trainingCost?: { silver: number; dragonCoins?: number };
}

interface ResearchProgression {
  bonusKey: string;
  baseMultiplier: number;
  starBonuses: number[];
}
type ResearchCaptain = ResearchProgression & {
  strength?: ResearchProgression;
  specialStrength?: ResearchProgression;
  note?: string;
};

interface ResearchBonuses {
  healthBonuses?: Record<string, number>;
  strengthBonuses?: Record<string, number>;
  specialStrengthBonuses?: Record<string, number>;
  matchupStrengthBonuses?: { attackerCategory: string; defenderTarget: string; value: number }[];
}

const byId = <T extends { id: string }>(rows: T[]): Map<string, T> =>
  new Map(rows.map((row) => [row.id, row]));
const byName = <T extends { name: string }>(rows: T[]): Map<string, T> =>
  new Map(rows.map((row) => [row.name, row]));

// ---- 1. Schemas ------------------------------------------------------------------------------------
describe('schemas', () => {
  it.each(TABLE_FILES)('%s matches its schema', (file) => {
    expect(validateTable(file, TABLES[file])).toEqual([]);
  });

  it('exports one loader per table file', () => {
    expect(Object.keys(TABLES).sort()).toEqual([...TABLE_FILES].sort());
  });

  it('declares a data version and a verification date', () => {
    expect(version.dataVersion).toBeGreaterThan(0);
    expect(version.verifiedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

// ---- 1b. Game data (B-76) --------------------------------------------------------------------------------
/** The captains `pnpm data:fetch` adds from the hosted `heroes` dataset: the TotalStack capture does not have them. */
const HOSTED_CAPTAINS = ['artemisia', 'attila', 'boudica', 'hannibal-barca', 'joan-of-arc', 'montezuma'];

describe('game data snapshot (B-76)', () => {
  it('records the build and hash the snapshot was read at, with the schema versions', () => {
    expect(version.gameData?.build).toMatch(/^\d{4}-\d{2}-\d{2}-[0-9a-f]{12}$/);
    expect(version.gameData?.schemas).toEqual({
      customizations: 3,
      equipment: 2,
      heroes: 3,
      heroes_artifacts: 1,
      talents: 2,
      titles: 2,
    });
  });

  it('keeps unique game ids, and every piece of a set names the same set', () => {
    expect(new Set(equipmentPieces.map((piece) => piece.id)).size).toBe(equipmentPieces.length);
    const names = new Map<number, string | undefined>();
    for (const piece of equipmentPieces) {
      if (piece.setId === undefined) continue;
      expect(names.get(piece.setId) ?? piece.setName).toBe(piece.setName);
      names.set(piece.setId, piece.setName);
    }
    expect(new Set(customizations.map((item) => item.id)).size).toBe(customizations.length);
  });

  it('reads the uncommon hammer 4002 as strength 5, health 5 and 0.3 double damage on the guardsmen', () => {
    const hammer = equipmentPieces.find((piece) => piece.id === 4002);
    expect(hammer?.quality).toBe('uncommon');
    expect(hammer?.health).toEqual({ guardsmen: 5 });
    expect(hammer?.strength).toEqual({ guardsmen: 5 });
    expect(hammer?.special).toEqual({ guardsmenDoubleDamageChance: 0.3 });
  });

  it('carries the trait line of an Emerald piece (game report of 2026-12-27: melee +17 against mounted at tier 3)', () => {
    const epic = equipmentPieces.find(
      (piece) =>
        piece.name === 'Emerald Crown of Absolute Power' &&
        piece.quality === 'epic' &&
        piece.matchup !== undefined,
    );
    expect(epic).toBeDefined();
    const record = equipmentRecordOf(String(epic!.id));
    expect(record?.byQuality.epic?.matchup).toEqual(epic!.matchup);
    expect(record?.byQuality.poor?.matchup).toEqual([{ attacker: 'melee', target: 'mounted', value: 8 }]);
    // Every piece with a trait line names a category on both sides, and nothing else is guessed.
    for (const piece of equipmentPieces.filter((p) => p.matchup !== undefined)) {
      expect(piece.matchup).toHaveLength(1);
      expect(piece.matchup![0]!.value).toBeGreaterThan(0);
    }
  });

  describe('old equipment ids resolve to game ids', () => {
    it('resolves a Pyrrhic set at a quality to a game piece of that quality', () => {
      expect(resolveEquipmentId('guardsmens-courage', 'uncommon')).toBe(4002);
      for (const set of equipment) {
        for (const [quality, gameId] of Object.entries(set.gameIds ?? {})) {
          const piece = equipmentPieces.find((candidate) => candidate.id === gameId);
          expect(piece?.quality, `${set.id} ${quality}`).toBe(quality);
        }
      }
    });

    it('gives the figures the set had, quality by quality, wherever an alias exists', () => {
      for (const set of equipment) {
        for (const [quality, gameId] of Object.entries(set.gameIds ?? {})) {
          const ours = set.byQuality[quality as Quality];
          const piece = equipmentPieces.find((candidate) => candidate.id === gameId);
          expect(piece?.health ?? {}, `${set.id} ${quality}`).toEqual(ours?.health ?? {});
          expect(piece?.strength ?? {}, `${set.id} ${quality}`).toEqual(ours?.strength ?? {});
          expect(piece?.special ?? {}, `${set.id} ${quality}`).toEqual(ours?.special ?? {});
        }
      }
    });

    it('resolves a game id to itself at its own quality, and never guesses', () => {
      expect(resolveEquipmentId('4002', 'uncommon')).toBe(4002);
      expect(resolveEquipmentId('4002', 'rare')).toBeUndefined();
      expect(resolveEquipmentId('not-a-piece', 'rare')).toBeUndefined();
      expect(resolveEquipmentId('skillful-engineer', 'rare')).toBeUndefined();
    });
  });
});

// ---- 2. Cross-table integrity ------------------------------------------------------------------------
describe('integrity', () => {
  it('has unique ids inside each table', () => {
    for (const [label, rows] of [
      ['troops', troops],
      ['monsters', monsters],
      ['mercenaries', mercenaries],
      ['captains', captains],
      ['equipment', equipment],
      ['artifacts', artifacts],
      ['titles', titles],
      ['heroes', heroes],
      ['otherPills', otherPills],
      ['events', events],
    ] as const) {
      const ids = rows.map((row) => row.id);
      expect(`${label}: ${[...new Set(ids)].length}`).toBe(`${label}: ${ids.length}`);
    }
  });

  it('has unique ids across every unit table (units share one id space)', () => {
    const ids = getUnits().map((unit) => unit.id);
    expect([...new Set(ids)]).toHaveLength(ids.length);
  });

  it('has one vip record per level, from 0 upwards', () => {
    expect(vip.map((row) => row.level)).toEqual(vip.map((_row, index) => index));
  });

  it('has the owner VIP bonuses from level 0 to 25, health and strength alike', () => {
    const at = (level: number) => vip[level]?.bonus.health?.army;
    expect(vip).toHaveLength(26);
    expect([at(0), at(1), at(8), at(9), at(24), at(25)]).toEqual([0, 0.5, 4, 5, 20, 25]);
    for (const row of vip) expect(row.bonus.strength?.army).toBe(row.bonus.health?.army);
  });

  describe('talents (B-21)', () => {
    const inTree = (tree: string) => talents.filter((node) => node.tree === tree);
    const sum = (rows: number[]) => rows.reduce((a, b) => a + b, 0);

    it('holds only the four hero trees, with the nodes the game draws', () => {
      expect([...new Set(talents.map((node) => node.tree))].sort()).toEqual([
        'archeology',
        'battle',
        'economy',
        'expert',
      ]);
      // 63 / 71 / 59 / 60 in the game; 10 Economy and 6 Archeology nodes have no place in the tree and no effect.
      expect(['battle', 'expert', 'economy', 'archeology'].map((tree) => inTree(tree).length)).toEqual([
        63, 71, 49, 54,
      ]);
      expect(
        ['battle', 'expert', 'economy', 'archeology'].map((tree) => sum(inTree(tree).map((n) => n.maxRank))),
      ).toEqual([1032, 1550, 980, 757]);
    });

    it('has one value and one cost per rank, ids unique, parents inside the table', () => {
      const ids = new Set(talents.map((node) => node.id));
      expect(ids.size).toBe(talents.length);
      for (const node of talents) {
        expect(node.values).toHaveLength(node.maxRank);
        expect(node.costs).toHaveLength(node.maxRank);
        for (const parent of node.parents) expect(ids.has(parent)).toBe(true);
        expect(node.parents).not.toContain(node.id);
      }
    });

    it('has exactly one root per tree and the hero-level gates the game shows', () => {
      for (const tree of ['battle', 'expert', 'economy', 'archeology']) {
        expect(inTree(tree).filter((node) => node.parents.length === 0)).toHaveLength(1);
      }
      const gates = new Set(
        talents.flatMap((node) => (node.levelGate === undefined ? [] : [node.levelGate])),
      );
      expect([...gates].sort((a, b) => a - b)).toEqual([25, 65, 105, 145, 350]);
    });

    it('keeps the game tables: Army strength is 150 ranks of 10 points for +1 % each', () => {
      const node = talents.find((n) => n.id === 26071);
      expect(node?.maxRank).toBe(150);
      expect(node?.costs.every((cost) => cost === 10)).toBe(true);
      expect(node?.values.slice(0, 3)).toEqual([1, 2, 3]);
      expect(node?.values[149]).toBe(150);
      expect(node?.levelGate).toBe(350);
      expect(node?.parents).toEqual([26068]);
      expect(node?.stats).toEqual(['UNIT_POWER']);
    });

    it('keeps a rising non-linear table and a negative price cut', () => {
      const first = talents.find((n) => n.id === 25001);
      expect(first?.values.slice(0, 4)).toEqual([0.2, 0.4, 0.6, 0.8]);
      expect(first?.values[19]).toBe(10);
      expect(first?.costs.every((cost) => cost === 1)).toBe(true);
      expect(talents.find((n) => n.id === 29007)?.values[0]).toBe(-2);
      expect(talents.find((n) => n.id === 28003)?.stats).toEqual([
        'CARAVAN_CAPACITY',
        'CLAN_CARAVAN_CAPACITY',
      ]);
    });

    it('never drops a rank: values move in one direction and every cost is a positive whole number', () => {
      for (const node of talents) {
        const direction = Math.sign(node.values[0] ?? 0);
        for (let i = 1; i < node.values.length; i += 1) {
          expect(Math.sign((node.values[i] ?? 0) - (node.values[i - 1] ?? 0))).toBe(direction);
        }
        for (const cost of node.costs) expect(Number.isInteger(cost) && cost > 0).toBe(true);
      }
    });
  });

  it('lists every troop exactly once in the default kill order', () => {
    expect([...orders.troops].sort()).toEqual(troops.map((troop) => troop.id).sort());
  });

  it('lists every monster exactly once in the default kill order', () => {
    expect([...orders.monsters].sort()).toEqual(monsters.map((monster) => monster.id).sort());
  });

  it('lists only known units, each once, in the battle selection order', () => {
    for (const [label, listed, known] of [
      ['troops', battleSelection.troops, troops],
      ['monsters', battleSelection.monsters, monsters],
    ] as const) {
      const ids = new Set(known.map((unit) => unit.id));
      expect(
        listed.filter((unitId) => !ids.has(unitId)),
        label,
      ).toEqual([]);
      expect(new Set(listed).size, label).toBe(listed.length);
    }
  });

  it('lists every captain exactly once in the picker order', () => {
    expect([...orders.captains].sort()).toEqual(captains.map((captain) => captain.id).sort());
  });

  it('only stands known units in the citadels, walls first among them', () => {
    const known = new Set(citadels.units.map((unit) => unit.id));
    for (const citadel of citadels.citadels) {
      for (const squad of [citadel.walls, ...citadel.squads]) {
        expect(known.has(squad.unit), `${citadel.id}: ${squad.unit}`).toBe(true);
      }
    }
    for (const id of Object.keys(citadels.siege.fortifications)) {
      expect(
        troops.some((unit) => unit.id === id),
        id,
      ).toBe(true);
    }
  });

  it('only references known mercenary events', () => {
    const known = new Set(events.map((event) => event.id));
    for (const mercenary of mercenaries) {
      if (mercenary.event)
        expect(known.has(mercenary.event), `${mercenary.id}: ${mercenary.event}`).toBe(true);
    }
  });

  it('gives every guardsman and specialist a category, and no engineer one', () => {
    for (const troop of troops) {
      if (troop.group === 'engineers') expect(troop.category, troop.id).toBeUndefined();
      else expect(troop.category, troop.id).toBeDefined();
    }
  });

  it('keeps specialists melee-only below tier 5', () => {
    for (const troop of troops) {
      if (troop.group !== 'specialist') continue;
      if (troop.tier < 5) expect(troop.category, troop.id).toBe('melee');
    }
  });

  it('has four monsters on every tier from 3 up', () => {
    const tiers = [...new Set(monsters.map((monster) => monster.tier))].sort((a, b) => a - b);
    expect(tiers[0]).toBe(3);
    expect(tiers).toEqual(tiers.map((_tier, index) => 3 + index));
    for (const tier of tiers) {
      expect(
        monsters.filter((monster) => monster.tier === tier),
        `tier ${tier}`,
      ).toHaveLength(4);
    }
  });

  it('gives every captain progression seven star steps', () => {
    for (const captain of captains) {
      for (const progression of [captain.health, captain.strength, captain.special]) {
        if (progression) expect(progression.stars, captain.id).toHaveLength(7);
      }
    }
  });

  it('gives every one of the twenty artifacts 60 levels and 25 star steps, 0.1 to 5.0', () => {
    const levels = Array.from({ length: 60 }, (_, index) => String(index + 1));
    const steps = [
      ...['0.1', '0.2', '0.3', '0.4'],
      ...[1, 2, 3, 4].flatMap((star) => [0, 1, 2, 3, 4].map((part) => `${String(star)}.${String(part)}`)),
      '5.0',
    ];
    expect(artifacts).toHaveLength(20);
    for (const artifact of artifacts) {
      expect(Object.keys(artifact.levels), artifact.id).toEqual(levels);
      expect(Object.keys(artifact.stars), artifact.id).toEqual(steps);
    }
  });

  it('gives every artifact random option three values, one per rarity', () => {
    for (const artifact of artifacts) {
      const ids = artifact.randomOptions.map((option) => option.id);
      expect(ids.length, artifact.id).toBeGreaterThan(0);
      expect(new Set(ids).size, artifact.id).toBe(ids.length);
      for (const option of artifact.randomOptions) {
        expect(Object.keys(option.values), `${artifact.id} ${option.id}`).toEqual([
          'rare',
          'epic',
          'legendary',
        ]);
        for (const value of Object.values(option.values)) {
          expect(Object.keys(value), `${artifact.id} ${option.id}`).not.toEqual([]);
        }
      }
    }
    const zeus = byId(artifacts).get('zeus-lightning');
    expect(zeus?.randomOptions.map((option) => option.id)).toEqual([
      'authority',
      'dominance',
      'doubleDamageChance',
      'leadership',
    ]);
  });

  it('covers temple levels 1 to 45 with a growing multiplier', () => {
    const levels = Object.keys(temple.multiplier).map(Number);
    expect([Math.min(...levels), Math.max(...levels)]).toEqual([1, 45]);
    const values = levels.map((level) => temple.multiplier[String(level)] ?? 0);
    expect(values.every((value, index) => index === 0 || value > (values[index - 1] ?? 0))).toBe(true);
  });

  it('describes the two events the engine knows about', () => {
    const arachnes = events.find((event) => event.id === 'arachnes');
    expect(arachnes?.enemyFormation).toEqual({ melee: 2, ranged: 2, mounted: 2, flying: 2 });
    expect(arachnes?.activatesStrengthAgainst).toBe('swarmUnits');
    expect(events.find((event) => event.id === 'ragnarok-fenrir')?.strength).toBe(130);
    // Every swarm mercenary is gated behind Arachne's, and nothing else is.
    const swarm = mercenaries.filter((mercenary) => mercenary.strengthAgainst?.swarmUnits !== undefined);
    expect(swarm.length).toBeGreaterThan(0);
    expect(swarm.every((mercenary) => mercenary.event === 'arachnes')).toBe(true);
    expect(mercenaries.filter((mercenary) => mercenary.event).length).toBe(swarm.length);
  });

  it('marks Svyatogor as the hero that only counts when marching alone', () => {
    expect(byId(heroes).get('svyatogor')?.aloneOnly).toBe(true);
    expect(heroes.filter((hero) => hero.aloneOnly)).toHaveLength(1);
  });
});

// ---- 3. Units as the engine sees them ------------------------------------------------------------
describe('units', () => {
  it('flattens every table row into one unit', () => {
    expect(getUnits()).toHaveLength(troops.length + monsters.length + mercenaries.length);
  });

  it('gives a troop its group, category, race and army keys', () => {
    const griffin = unitById('battle-griffin-5');
    expect(griffin?.keys).toEqual(['guardsmen', 'flying', 'beast', 'army']);
    expect(griffin?.pool).toBe('leadership');
    expect(unitById('catapult-1')?.keys).toEqual(['engineers', 'army']);
  });

  it('gives a monster the monster group and its race', () => {
    const gargoyle = unitById('stone-gargoyle');
    expect(gargoyle?.group).toBe('monster');
    expect(gargoyle?.keys).toEqual(['monster', 'flying', 'giant', 'army']);
    expect(gargoyle?.pool).toBe('dominance');
  });

  it('gives a mercenary its tags plus army, and its group when it has one', () => {
    const sphynx = unitById('sphynx-7');
    expect(sphynx?.keys).toEqual(['guardsmen', 'flying', 'beast', 'army']);
    expect(sphynx?.group).toBe('guardsmen');
    expect(sphynx?.pool).toBe('authority');
    expect(unitById('wyvern-2')?.keys).toEqual(['monster', 'flying', 'army']);
  });

  it('defaults the missing double-damage chance and strength-against to nothing', () => {
    const spearman = unitById('spearman-1');
    expect(spearman?.doubleDamageChance).toBe(0);
    expect(unitById('ettin')?.strengthAgainst).toEqual({ mounted: 334 });
  });

  it('gives mercenaries no training cost (they cannot be retrained)', () => {
    for (const unit of getUnits()) {
      if (unit.kind === 'mercenary') expect(unit.training, unit.id).toBeUndefined();
      else expect(unit.training, unit.id).toBeDefined();
    }
  });

  it('groups units by housing pool', () => {
    const pools = unitsByPool();
    expect(pools.leadership).toHaveLength(troops.length);
    expect(pools.authority).toHaveLength(mercenaries.length);
    expect(pools.dominance).toHaveLength(monsters.length);
  });

  it('turns the custom-mercenary form into a unit', () => {
    const unit = customMercenaryToUnit({
      name: 'Swamp Hydra',
      health: 1_000_000,
      strength: 300_000,
      cost: 40,
      revivalGold: 250,
      doubleDamageChance: 5,
      role: 'monster',
      category: 'melee',
      race: 'beast',
      event: 'arachnes',
      strengthAgainst: { mounted: 70 },
    });
    expect(unit).toMatchObject({
      id: 'custom-swamp-hydra',
      label: 'SH',
      kind: 'mercenary',
      pool: 'authority',
      group: 'monster',
      keys: ['monster', 'melee', 'beast', 'army'],
      revival: { gold: 250 },
      event: 'arachnes',
    });
    expect(unit.training).toBeUndefined();
  });

  it('accepts a bare custom mercenary', () => {
    const unit = customMercenaryToUnit({
      name: 'Test Unit',
      health: 10,
      strength: 5,
      cost: 1,
      revivalGold: 2,
    });
    expect(unit.keys).toEqual(['army']);
    expect(unit.doubleDamageChance).toBe(0);
    expect(unit.strengthAgainst).toEqual({});
    expect(unit.tier).toBe(0);
  });
});

// ---- 4. Parity with the research capture -----------------------------------------------------------
describe('parity with docs/research/totalstack-data', () => {
  const researchTroops = byId(research<ResearchUnit[]>(researchTroopsJson));
  const researchMonsters = byId(research<ResearchUnit[]>(researchMonstersJson));
  const researchMercenaries = byId(research<ResearchUnit[]>(researchMercenariesJson));

  const training = (source: ResearchUnit) => ({
    seconds: source.trainingTime?.seconds,
    silver: source.trainingCost?.silver,
    ...(source.trainingCost?.dragonCoins === undefined
      ? {}
      : { dragonCoins: source.trainingCost.dragonCoins }),
  });

  it('keeps every troop number', () => {
    expect(troops).toHaveLength(researchTroops.size);
    for (const troop of troops) {
      const source = researchTroops.get(troop.id);
      expect(source, troop.id).toBeDefined();
      if (!source) continue;
      expect(
        {
          cost: troop.cost,
          health: troop.health,
          strength: troop.strength,
          revival: troop.revival,
          training: troop.training,
        },
        troop.id,
      ).toEqual({
        cost: source.leadershipCost,
        health: source.health,
        strength: source.strength,
        revival: { gold: source.revivalCost.gold },
        training: training(source),
      });
      expect(troop.strengthAgainst ?? {}, troop.id).toEqual(source.strengthAgainst ?? {});
      expect(troop.doubleDamageChance ?? 0, troop.id).toBe(source.doubleDamageChance ?? 0);
      expect([troop.tier, troop.label], troop.id).toEqual([source.tier, source.pillLabel.replace(/ /g, '')]);
    }
  });

  it('keeps every monster number', () => {
    expect(monsters).toHaveLength(researchMonsters.size);
    for (const monster of monsters) {
      const source = researchMonsters.get(monster.id);
      expect(source, monster.id).toBeDefined();
      if (!source) continue;
      expect(
        {
          cost: monster.cost,
          health: monster.health,
          strength: monster.strength,
          revival: monster.revival,
          training: monster.training,
        },
        monster.id,
      ).toEqual({
        cost: source.dominanceCost,
        health: source.health,
        strength: source.strength,
        revival: { gold: source.revivalCost.gold },
        training: training(source),
      });
      expect(monster.strengthAgainst ?? {}, monster.id).toEqual(source.strengthAgainst ?? {});
      expect([monster.tier, monster.label], monster.id).toEqual([
        source.tier,
        source.pillLabel.replace(/ /g, ''),
      ]);
    }
  });

  it('keeps every mercenary number', () => {
    expect(mercenaries).toHaveLength(researchMercenaries.size);
    for (const mercenary of mercenaries) {
      const source = researchMercenaries.get(mercenary.id);
      expect(source, mercenary.id).toBeDefined();
      if (!source) continue;
      expect(
        { cost: mercenary.cost, health: mercenary.health, strength: mercenary.strength },
        mercenary.id,
      ).toEqual({ cost: source.authorityCost, health: source.health, strength: source.strength });
      expect(mercenary.revival.gold, mercenary.id).toBe(source.revivalCost.gold);
      expect(mercenary.strengthAgainst ?? {}, mercenary.id).toEqual(source.strengthAgainst ?? {});
      expect(mercenary.doubleDamageChance ?? 0, mercenary.id).toBe(source.doubleDamageChance ?? 0);
      expect([mercenary.tier, mercenary.label], mercenary.id).toEqual([
        source.tier,
        source.pillLabel.replace(/ /g, ''),
      ]);
      expect([...mercenary.tags].sort(), mercenary.id).toEqual([...(source.tags ?? [])].sort());
    }
  });

  it('keeps every captain progression', () => {
    const source = research<Record<string, ResearchCaptain>>(researchCaptainsJson);
    const captainById = byId(captains);
    const same = (
      progression: { key: string; perLevel: number; stars: number[] } | undefined,
      raw: ResearchProgression | undefined,
    ) => {
      // A progression that is zero everywhere is left out of our tables: it is not a bonus.
      if (!raw || (raw.baseMultiplier === 0 && raw.starBonuses.every((value) => value === 0))) {
        return progression === undefined;
      }
      return (
        progression?.key === raw.bonusKey &&
        progression.perLevel === raw.baseMultiplier &&
        JSON.stringify(progression.stars) === JSON.stringify(raw.starBonuses)
      );
    };
    for (const [name, raw] of Object.entries(source)) {
      const captain = [...captainById.values()].find((row) => row.name === name);
      expect(captain, name).toBeDefined();
      if (!captain) continue;
      expect(same(captain.health, raw), `${name} health`).toBe(true);
      expect(same(captain.strength, raw.strength), `${name} strength`).toBe(true);
      expect(same(captain.special, raw.specialStrength), `${name} special`).toBe(true);
      expect(captain.note, `${name} note`).toBe(raw.note);
    }
  });

  it('gives the two captains the game limits to one kind of march their condition (W17 C5-0)', () => {
    const conditional = captains.filter((captain) => captain.onlyOn !== undefined);
    expect(conditional.map((captain) => [captain.id, captain.onlyOn])).toEqual([
      ['amanitore', 'group'],
      ['hercules', 'epic'],
    ]);
    // Every note is one of those restrictions, so no captain states a condition the derivation misses; the six
    // captains the hosted data adds carry the note that their star bonus is not known.
    expect(
      captains.filter((captain) => captain.note !== undefined && !HOSTED_CAPTAINS.includes(captain.id)),
    ).toEqual(conditional);
  });

  it('adds the six captains the hosted data names, with the hosted star ladders, the Arena-only ones against players', () => {
    const added = captains.filter((captain) => HOSTED_CAPTAINS.includes(captain.id));
    expect(added.map((captain) => captain.name)).toEqual([
      'Artemisia',
      'Attila',
      'Boudica',
      'Hannibal Barca',
      'Joan of Arc',
      'Montezuma',
    ]);
    for (const captain of added) {
      expect(captain.note, captain.id).toBeUndefined();
      expect(captain.onlyOn, captain.id).toBeUndefined();
      for (const line of [
        captain.health,
        captain.strength,
        captain.againstPlayers?.health,
        captain.againstPlayers?.strength,
      ])
        if (line) expect(line.stars[0], captain.id).toBe(0); // star 1 gives nothing; the ladder only climbs
    }
    for (const captain of added) {
      for (const line of [
        captain.health,
        captain.strength,
        captain.againstPlayers?.health,
        captain.againstPlayers?.strength,
      ])
        if (line) expect(line.stars, captain.id).toEqual([...line.stars].sort((a, b) => a - b));
    }
    const rate = (id: string) => byId(captains).get(id);
    expect(rate('attila')?.strength).toMatchObject({ key: 'guardsmen', perLevel: 1.4 });
    expect(rate('artemisia')?.health).toBeUndefined();
    expect(rate('artemisia')?.againstPlayers?.strength).toMatchObject({ key: 'army', perLevel: 1 });
    expect(rate('joan-of-arc')?.againstPlayers).toEqual({
      health: { key: 'army', perLevel: 1.5, stars: [0, 22.5, 45, 90, 135, 225, 315] },
    });
    expect(rate('attila')?.strength?.stars).toEqual([0, 21, 42, 84, 126, 210, 294]);
    expect(rate('hannibal-barca')?.health?.stars).toEqual([0, 10.5, 21, 42, 63, 105, 147]);
  });

  it('lists the captains that have no progression yet', () => {
    const known = new Set(Object.keys(research<Record<string, ResearchCaptain>>(researchCaptainsJson)));
    const empty = captains.filter(
      (captain) =>
        !captain.health &&
        !captain.strength &&
        !captain.special &&
        !captain.againstPlayers &&
        !HOSTED_CAPTAINS.includes(captain.id),
    );
    expect(empty.map((captain) => captain.name).sort()).toEqual(
      orders.captains
        .filter((id) => !HOSTED_CAPTAINS.includes(id))
        .map((id) => byId(captains).get(id)?.name ?? id)
        .filter((name) => !known.has(name))
        .sort(),
    );
  });

  it('keeps every equipment bonus, quality by quality', () => {
    const source =
      research<({ name: string } & { bonusesByQuality: Record<string, ResearchBonuses> })[]>(
        researchEquipmentJson,
      );
    expect(equipment).toHaveLength(source.length);
    const pieces = byName(equipment);
    for (const raw of source) {
      const piece = pieces.get(raw.name);
      expect(piece, raw.name).toBeDefined();
      if (!piece) continue;
      expect(Object.keys(piece.byQuality), raw.name).toEqual(
        QUALITIES.filter((quality) => quality in raw.bonusesByQuality),
      );
      for (const [quality, bonuses] of Object.entries(raw.bonusesByQuality)) {
        const ours = piece.byQuality[quality as Quality];
        const where = `${raw.name} ${quality}`;
        expect(ours?.health ?? {}, where).toEqual(bonuses.healthBonuses ?? {});
        expect(ours?.strength ?? {}, where).toEqual(bonuses.strengthBonuses ?? {});
        expect(ours?.special ?? {}, where).toEqual(bonuses.specialStrengthBonuses ?? {});
        expect(ours?.matchup ?? [], where).toEqual(
          (bonuses.matchupStrengthBonuses ?? []).map((matchup) => ({
            attacker: matchup.attackerCategory,
            target: matchup.defenderTarget,
            value: matchup.value,
          })),
        );
      }
    }
  });

  it('keeps every title bonus the hand-entered table had, by game id (B-93), without the player-versus-player ones', () => {
    const source = research<({ name: string } & ResearchBonuses)[]>(researchTitlesJson);
    // The game's title list (246 named titles) now holds the 28 TotalStack titles, each under its game id.
    expect(titles.length).toBeGreaterThanOrEqual(source.length);
    const ours = new Map(
      titles.filter((title) => title.aliases !== undefined).map((title) => [title.name.toLowerCase(), title]),
    );
    // The server states the Dog and Punching Bag penalties as -1 % (their text says -10 %): the game data wins.
    const serverPenalty = new Set(['Dog', 'Punching Bag']);
    for (const raw of source) {
      const title = ours.get(raw.name.toLowerCase());
      expect(title, raw.name).toBeDefined();
      if (!title) continue;
      if (serverPenalty.has(raw.name)) continue;
      expect(title.bonus.health ?? {}, raw.name).toEqual(raw.healthBonuses ?? {});
      expect(title.bonus.strength ?? {}, raw.name).toEqual(raw.strengthBonuses ?? {});
      expect(title.bonus.special ?? {}, raw.name).toEqual(raw.specialStrengthBonuses ?? {});
    }
  });

  it('keeps the temple multipliers', () => {
    expect(temple.multiplier).toEqual(research<Record<string, number>>(researchTempleJson));
  });

  it('keeps the default kill orders and the captain order', () => {
    expect(orders.troops).toEqual(research<string[]>(researchTroopOrder));
    expect(orders.monsters).toEqual(research<string[]>(researchMonsterOrder));
    // The captains the hosted data adds stand last, after the capture's own order.
    expect(orders.captains.filter((id) => !HOSTED_CAPTAINS.includes(id))).toHaveLength(
      research<string[]>(researchCaptainOrder).length,
    );
    expect(orders.captains.slice(-HOSTED_CAPTAINS.length).sort()).toEqual([...HOSTED_CAPTAINS].sort());
  });

  it('keeps the artifact level tables that were captured', () => {
    const heart = byId(artifacts).get('heart-of-the-forest');
    const army = (rows: Record<string, { strength?: { army?: number } }> = {}) =>
      Object.fromEntries(Object.entries(rows).map(([key, row]) => [key, row.strength?.army]));
    expect(army(heart?.levels)).toEqual(research<Record<string, number>>(researchArtifactBase));
    expect(army(heart?.stars)).toEqual(research<Record<string, number>>(researchArtifactStar));
  });

  it('keeps the hero and pill bonuses', () => {
    const source =
      research<{ name: string; healthArmyBonus: number; strengthArmyBonus: number }[]>(researchHeroesJson);
    expect(heroes.length + otherPills.length).toBe(source.length);
    for (const raw of source) {
      const name = raw.name.replace(/^Hero - /, '');
      const row = byName([...heroes, ...otherPills]).get(name);
      expect(row, name).toBeDefined();
      expect(row?.bonus.health?.army ?? 0, name).toBe(raw.healthArmyBonus);
      expect(row?.bonus.strength?.army ?? 0, name).toBe(raw.strengthArmyBonus);
    }
  });
});

describe('a saved equipment entry is readable whatever id it holds', () => {
  it('gives every game piece a name, its own figures and itself at its quality', () => {
    for (const piece of equipmentPieces) {
      const record = equipmentRecordOf(String(piece.id));
      expect(record?.name, String(piece.id)).toBe(piece.setName ?? piece.name);
      expect(record?.gameIds?.[piece.quality], String(piece.id)).toBe(piece.id);
      expect(record?.byQuality[piece.quality]?.health, String(piece.id)).toEqual(piece.health);
    }
  });

  it('keeps the matchup line of a set once its piece is under the game id', () => {
    for (const set of equipment) {
      for (const [quality, gameId] of Object.entries(set.gameIds ?? {})) {
        const record = equipmentRecordOf(String(gameId));
        expect(record?.byQuality[quality as Quality]?.matchup).toEqual(
          set.byQuality[quality as Quality]?.matchup,
        );
      }
    }
  });

  it('moves a game id with its quality and leaves a set id alone', () => {
    expect(equipmentIdAt('4002', 'rare')).toBe('4003');
    expect(equipmentIdAt('guardsmens-courage', 'rare')).toBe('guardsmens-courage');
  });
});
