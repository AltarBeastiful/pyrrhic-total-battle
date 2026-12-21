/**
 * Research built from the crypts server's hosted `talents` dataset (B-95, B-91 phase 2).
 * It replaces the hand-built `research-convert.ts` (deleted, B-95): the dataset is read the way the game writes it, tech by tech, and nothing
 * is typed by hand.
 *
 * Per level a tech carries an effect id and coefficients: the stat, the unit ids it acts on, and B, which is
 * 10000 plus one ten-thousandth per percent point (10050 is +0.5 %). A figure is matched by its effect (stat and
 * exact unit ids), never by the tech's name: the Hall of Fame row labelled "Melee units' strength I" (802) acts on
 * building speed, tech speed and hero leadership, so it carries no army bonus.
 *
 * Besides the rows (`research.json`) the build says what else the game knows (`researchKnown.json`), as ids:
 * quiet techs (no army effect, such as Monsters III and IV), techs with an army effect on a unit list the app has
 * no scope for (scouts, fortifications), techs whose army effect counts elsewhere or in another realm, and the
 * Clan Capital / Clan Fort techs with their level. The import uses it to tell a gap from a quiet line (B-96), and to
 * label such a line by its branch and by the stats it carries besides army strength and health.
 *
 * What a tech gives against other players (UNIT_POWER_PVP, UNIT_HEALTH_PVP: Hall of Fame 800 and 801) is kept
 * apart, as `againstPlayers`, at the game's own value: it parts from the army figure at the higher levels.
 *
 * A stat, a branch or an effect the converter does not know and that could change an army figure throws, naming
 * the tech, so a changed game cannot slip through as a wrong table.
 */
import type {
  BonusKey,
  ResearchGroup,
  ResearchKnown,
  ResearchLevel,
  ResearchRecord,
  SpecialKey,
} from '../src/data/types.ts';

/** The branches that fill the table. Branch 10 has no name in the dataset: it is the captains' Hall of Fame. */
const BRANCHES: Record<number, { tree: string; group: ResearchGroup }> = {
  6: { tree: 'Army modernization', group: 'armyModernization' },
  10: { tree: 'Hall of Fame', group: 'hallOfFame' },
  13: { tree: 'Allies', group: 'clan' },
  16: { tree: 'Monsters boost', group: 'monstersBoost' },
};

/** VIP: its army figures are `vip.json`. */
const VIP_BRANCH = 0;
/** The clan's Fortifications branch: its army figures count for reinforcements and fortifications only. */
const CLAN_FORT_BRANCH = 22;
/** The first Clan Capital level the Fortifications branch holds; each repeat of a name is the next level. */
const FIRST_FORT_LEVEL = 3;
/** The hero-ability trees are `talents.json`, not research. */
const HERO_TYPE = 'heroAbility';

const PVP_STATS: Record<string, 'strength' | 'health'> = {
  UNIT_POWER_PVP: 'strength',
  UNIT_HEALTH_PVP: 'health',
};
const ARMY_STATS = new Set([
  'UNIT_POWER',
  'UNIT_HEALTH',
  'UNIT_DOUBLE_TURN_PROBABILITY',
  'UNIT_CRIT',
  ...Object.keys(PVP_STATS),
]);
/** Effect type ids the hosted dataset gives no name, seen on no army stat (type 122: tech 27000, branch 27). A new nameless id stops the build. */
const NAMELESS_TYPES_SEEN = new Set([122]);
/** A branch shut unless the realm is one named realm or realm group (Modernization II, Clan Duel): its figures are for another realm. */
const OTHER_REALM_BRANCH = /^!IsCurrentRealm(InGroup)?\(/;
/** Unit stats that change no figure the app totals: damage blocking, load, march time. */
const IGNORED_UNIT_STATS = new Set(['UNIT_BLOCK_PROBABILITY', 'UNIT_LOAD_CAPACITY', 'UNIT_MAX_MARCH_TIME']);

const TWO_SQUADS: Partial<Record<BonusKey, SpecialKey>> = {
  beast: 'beastsStrikeTwoSquadsChance',
  elemental: 'elementalsStrikeTwoSquadsChance',
  dragon: 'dragonsStrikeTwoSquadsChance',
  giant: 'giantsStrikeTwoSquadsChance',
};

interface Coeff {
  /** The hosted dataset gives some effect types an id and no name (`null`). */
  type?: number;
  typeName: string | null;
  affectedIds: number[] | null;
  condition: string | null;
  A: number;
  B: number;
  C: number;
}
interface Tech {
  id: number;
  /** Null for a tech the game never shows by name (the Hall of Fame's, since schema 2). */
  name: string | null;
  /** Schema 2: the game's own note that a tech is a leftover of an older design; one with no effect is quiet. */
  leftover?: boolean;
  levels: {
    level: number;
    effectId: number;
    /** What the game shows for the level: the first line names a tech that has no name. */
    props?: { text: string }[];
    effect: { coeffs: Coeff[] };
  }[];
}
interface Branch {
  id: number;
  type?: string | null;
  name?: string | null;
  /** The game's condition that shuts the branch, e.g. `!IsCurrentRealm(85)`; absent or null when the branch is open. */
  conditionDisabled?: string | null;
  techs: Tech[];
}
/** The `talents` dataset as the server serves it: an envelope around the game's tech branches. */
export interface TalentsDataset {
  dataset: string;
  schema_version: number;
  game_data: string;
  data: { branches: Branch[] };
}

/** What a tech carried that the table has no place for. `units` is the member count of the unit list. */
export interface UnplacedFigure {
  id: number;
  name: string;
  stat: string;
  units: number;
}

export interface ResearchBuild {
  rows: ResearchRecord[];
  known: ResearchKnown;
  /** Army figures left out because their unit list is no scope the app knows, on techs that are rows too. */
  unplaced: UnplacedFigure[];
  /** Stats left out because they change no army figure, counted by name (coefficients). */
  dropped: Record<string, number>;
}

/** A unit list known by its exact member ids (as `data-fetch.ts` keys its scopes), and the scope key it is. */
export type ScopeTable = Record<string, BonusKey>;

/** The identity of a unit list: its member ids, sorted, without repeats. */
const memberKey = (units: readonly number[]): string => [...new Set(units)].sort((a, b) => a - b).join(',');

/** The tech's name, or the first line the game shows for its first level when it has none. */
const nameOf = (tech: Tech): string | undefined => tech.name ?? tech.levels[0]?.props?.[0]?.text;

function fail(tech: Tech, why: string): never {
  throw new Error(`research ${tech.id} (${nameOf(tech) ?? 'no name'}): ${why}`);
}

const unitsOf = (coeff: Coeff): number[] => coeff.affectedIds ?? [];

/** The figures of one level the app totals, and the figures on a unit list it has no scope for. */
function convertLevel(
  tech: Tech,
  coeffs: Coeff[],
  scopes: ScopeTable,
  unplaced: Map<string, UnplacedFigure>,
): Omit<ResearchLevel, 'effectId'> {
  const out: Omit<ResearchLevel, 'effectId'> = {};
  for (const coeff of coeffs) {
    const { typeName, condition, A, B, C } = coeff;
    if (typeName === null || !ARMY_STATS.has(typeName)) continue;
    if (typeName === 'UNIT_CRIT') fail(tech, `unknown stat ${typeName}`);
    const ids = unitsOf(coeff);
    if (ids.length === 0) fail(tech, `${typeName} names no units`);
    if (condition !== 'Enabled()' || A !== 0) fail(tech, `${typeName} has a condition or an offset`);
    const key = scopes[memberKey(ids)];
    if (key === undefined) {
      unplaced.set(`${typeName}:${ids.length}`, {
        id: tech.id,
        name: nameOf(tech) ?? '',
        stat: typeName,
        units: ids.length,
      });
      continue;
    }
    if (typeName === 'UNIT_DOUBLE_TURN_PROBABILITY') {
      const special = TWO_SQUADS[key];
      if (special === undefined || B !== 0) fail(tech, 'strike two squads of an unknown shape');
      // C counts tenths of a percent: 5 is +0.5 %.
      out.special = { ...out.special, [special]: C / 10 };
    } else {
      if (C !== 0) fail(tech, `${typeName} has a scale`);
      const against = PVP_STATS[typeName];
      const stat = against ?? (typeName === 'UNIT_POWER' ? 'strength' : 'health');
      const into = against === undefined ? out : (out.againstPlayers ??= {});
      // B is 10000 plus one ten-thousandth per percent point: 10050 is +0.5 %.
      into[stat] = { ...into[stat], [key]: (B - 10000) / 100 };
    }
  }
  return out;
}

const shape = (level: Omit<ResearchLevel, 'effectId'>): string =>
  JSON.stringify(level, (_, value: unknown) => (typeof value === 'number' ? 0 : value));

const byId = <T extends { id: number }>(a: T, b: T): number => a.id - b.id;

/** Reads the dataset into research rows, the ids the game knows, and a count of what was left out. */
export function convertTalents(dataset: TalentsDataset, scopes: ScopeTable): ResearchBuild {
  const rows: ResearchRecord[] = [];
  const known: ResearchKnown = { quiet: [], noScope: [], elsewhere: [], clanFort: [], labels: [] };
  const labels = new Map<string, ResearchKnown['labels'][number]>();
  /** Every id that is no row is labelled; a branch the game does not name (and no table tree) gives none. */
  const label = (branch: Branch, tech: Tech): void => {
    const tree = BRANCHES[branch.id]?.tree ?? (branch.id === VIP_BRANCH ? 'VIP' : branch.name);
    if (tree === undefined || tree === null || tree === '') return;
    const gives = [
      ...new Set(
        tech.levels.flatMap((level) =>
          level.effect.coeffs.flatMap(({ typeName }) =>
            typeof typeName === 'string' && !ARMY_STATS.has(typeName) ? [typeName] : [],
          ),
        ),
      ),
    ].sort();
    const key = JSON.stringify([tree, gives]);
    const group = labels.get(key) ?? { tree, ...(gives.length === 0 ? {} : { gives }), ids: [] };
    group.ids.push(tech.id);
    labels.set(key, group);
  };
  const unplacedAll: UnplacedFigure[] = [];
  const dropped: Record<string, number> = {};
  const seenIds = new Set<number>();

  for (const branch of dataset.data.branches) {
    if (branch.type === HERO_TYPE) continue;
    const place = BRANCHES[branch.id];
    const fortLevels = new Map<string, number>();
    for (const tech of [...branch.techs].sort(byId)) {
      if (seenIds.has(tech.id)) fail(tech, `appears in two branches`);
      seenIds.add(tech.id);
      tech.levels.forEach((level, index) => {
        if (level.level !== index + 1) fail(tech, `level ${level.level} out of place`);
      });

      for (const level of tech.levels) {
        for (const { typeName, type } of level.effect.coeffs) {
          if (typeName === null || typeName === undefined) {
            if (type === undefined || !NAMELESS_TYPES_SEEN.has(type))
              fail(tech, `has an effect with no name and type ${type}`);
            dropped[`type ${type}`] = (dropped[`type ${type}`] ?? 0) + 1;
            continue;
          }
          if (ARMY_STATS.has(typeName)) continue;
          if (typeName.startsWith('UNIT_') && !IGNORED_UNIT_STATS.has(typeName))
            fail(tech, `unknown stat ${typeName}`);
          dropped[typeName] = (dropped[typeName] ?? 0) + 1;
        }
      }
      const armyCoeffs = tech.levels.flatMap((level) =>
        level.effect.coeffs.filter(({ typeName }) => typeName !== null && ARMY_STATS.has(typeName)),
      );

      if (branch.id === CLAN_FORT_BRANCH && tech.name?.includes('%level%') === true) {
        const repeat = fortLevels.get(tech.name) ?? 0;
        fortLevels.set(tech.name, repeat + 1);
        known.clanFort.push({ id: tech.id, level: FIRST_FORT_LEVEL + repeat });
        label(branch, tech);
        continue;
      }
      if (armyCoeffs.length === 0) {
        known.quiet.push(tech.id);
        label(branch, tech);
        continue;
      }
      if (branch.id === VIP_BRANCH) {
        known.elsewhere.push(tech.id);
        label(branch, tech);
        continue;
      }
      if (place === undefined) {
        // Outside the branches that fill the table: an army figure counts only if it is for another realm.
        const otherRealm = OTHER_REALM_BRANCH.test(branch.conditionDisabled ?? '');
        if (otherRealm || armyCoeffs.every(({ condition }) => condition !== 'Enabled()')) {
          known.elsewhere.push(tech.id);
          label(branch, tech);
          continue;
        }
        fail(tech, `an army bonus in branch ${branch.id}, which has no group`);
      }

      const unplaced = new Map<string, UnplacedFigure>();
      const levels = tech.levels.map((level) => ({
        effectId: level.effectId,
        ...convertLevel(tech, level.effect.coeffs, scopes, unplaced),
      }));
      const shapes = new Set(levels.map(({ effectId: _, ...figures }) => shape(figures)));
      if (shapes.size > 1) fail(tech, 'its levels change different stats');
      const placed = !shapes.has('{}');
      unplacedAll.push(...unplaced.values());
      if (!placed) {
        known.noScope.push({
          id: tech.id,
          units: [...new Set([...unplaced.values()].map(({ units }) => units))].sort((a, b) => a - b),
        });
        label(branch, tech);
        continue;
      }
      const name = nameOf(tech);
      if (name === undefined) fail(tech, 'has no name and no line to name it by');
      rows.push({ id: tech.id, name, ...place, levels });
    }
  }

  known.quiet.sort((a, b) => a - b);
  known.elsewhere.sort((a, b) => a - b);
  known.noScope.sort(byId);
  known.clanFort.sort(byId);
  for (const group of labels.values()) group.ids.sort((a, b) => a - b);
  known.labels = [...labels.values()].sort(
    (a, b) => a.tree.localeCompare(b.tree) || String(a.gives ?? '').localeCompare(String(b.gives ?? '')),
  );
  return {
    rows: rows.sort(byId),
    known,
    unplaced: unplacedAll.sort((a, b) => a.id - b.id || a.stat.localeCompare(b.stat)),
    dropped: Object.fromEntries(Object.entries(dropped).sort(([a], [b]) => a.localeCompare(b))),
  };
}
