/**
 * Reshapes the artifact export of the game (`artifacts.json` in the `tb-analyze` hero and artifact export)
 * into `src/data/tables/artifacts.json`: sixteen artifacts, each with what its 60 levels and its 25 star
 * steps give. Everything the decoder does not understand throws, naming the record, so a changed game cannot
 * slip through as a wrong table.
 *
 * Run it with `pnpm data:artifacts <export directory>`, or set `HEROES_ARTIFACTS_EXPORT` to the directory
 * (the test that rebuilds the whole table from the export reads the same variable, and is skipped without it).
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { convertCapacities, LEVELS_FILE } from './capacities-convert.ts';
import { canonicalText, TABLES_DIR } from './data-tables.ts';
import { ARTIFACT_RARITIES } from '../src/data/types.ts';
import type {
  ArtifactOptionValue,
  ArtifactRandomOption,
  ArtifactRarity,
  ArtifactRecord,
  ArtifactRow,
  BonusKey,
  SpecialKey,
} from '../src/data/types.ts';

/** The export directory named by the environment, or null. */
export const EXPORT_SOURCE: string | null = process.env['HEROES_ARTIFACTS_EXPORT'] ?? null;
/** The one file of the export the artifact table is built from. */
export const EXPORT_FILE = 'artifacts.json';

/** Our id (saved profiles use it: never change one) to the game's name for the artifact. */
const ARTIFACTS: Record<string, string> = {
  'fan-of-the-five-winds': 'Fan of the Five Winds',
  'forest-crown': 'Forest Crown',
  'ghostflame-lantern': 'Ghostflame Lantern',
  'griffinwing-mask': 'Griffinwing Mask',
  'heart-of-the-forest': 'Heart of the Forest',
  'ifrit-lords-belt': "Ifrit Lord's Belt",
  'knight-of-dalarna': 'Knight of Dalarna',
  'mars-twin-blades': "Mars' Twin Blades",
  'medallion-of-unity': 'Medallion of Unity',
  'philosophers-stone': "Philosopher's Stone",
  'ruby-brooch': 'Ruby Brooch',
  'source-flask': 'Source Flask',
  technobomb: 'Technobomb',
  'valkyrie-diadem': 'Valkyrie Diadem',
  'wardens-quiver': "Warden's Quiver",
  'zeus-lightning': "Zeus' Lightning",
  'horn-of-silence': 'Horn of Silence',
  'spectral-censer': 'Spectral Censer',
  'whispering-pearl': 'Whispering Pearl',
  'celestial-scales': 'Celestial Scales',
};

const LEVELS = 60;
const STAR_STEPS = 25;

/** One effect as the export writes it. `B` and `C` are the game's coefficients. */
export interface DumpEffect {
  typeName: string;
  /** The export names a unit set only by its size; 0 for an effect that names no set. */
  affected: number;
  condition: string;
  A: number;
  B: number;
  C: number;
}
export interface DumpArtifact {
  name: string;
  levels: { level: number; effects: DumpEffect[] }[];
  stars: { star: number; effects: DumpEffect[] }[];
  /** One entry per rarity of each option the artifact can roll. */
  randomEffects: { effectId: number; rarity: string; text: string; effects: DumpEffect[] }[];
}
export interface ArtifactDump {
  artifacts: DumpArtifact[];
}

/** What the app does with each effect kind of the sixteen artifacts. Any other kind stops the conversion. */
type Kind =
  /** A health or strength bonus for the unit set the effect names. */
  | { bucket: 'health' | 'strength'; againstPlayers?: true }
  /** A special figure: army-wide (the effect names the army's set) or naming no set at all. */
  | { special: SpecialKey; set: 'army' | 'none'; inScale?: true }
  /** A capacity bonus, or a kind the app does not use. Neither names a unit set. */
  | { capacity: 'leadership' | 'dominance' }
  | { unused: 'authority' | 'marchSpeed' | 'experienceBonus' | 'valorBonus' };

const KINDS: Record<string, Kind> = {
  UNIT_HEALTH: { bucket: 'health' },
  UNIT_POWER: { bucket: 'strength' },
  UNIT_HEALTH_PVP: { bucket: 'health', againstPlayers: true },
  UNIT_POWER_PVP: { bucket: 'strength', againstPlayers: true },
  UNIT_POWER_EPIC_MONSTERS: { special: 'armyStrengthAgainstEpicMonsters', set: 'army' },
  UNIT_CRIT: { special: 'doubleDamageChance', set: 'none' },
  UNIT_DOUBLE_TURN_PROBABILITY: { special: 'strikeTwoSquadsChance', set: 'army', inScale: true },
  HERO_LEADERSHIP: { capacity: 'leadership' },
  HERO_DOMINANCE: { capacity: 'dominance' },
  HERO_MASTERY: { unused: 'authority' },
  MARCH_SPEED_PVE: { unused: 'marchSpeed' },
  REWARD_EXP_BONUS: { unused: 'experienceBonus' },
  REWARD_CURRENCY_BONUS: { unused: 'valorBonus' },
};

/** Does an effect of this kind name a unit set the converter has to know? */
const namesUnitSet = (kind: Kind): boolean => 'bucket' in kind || ('special' in kind && kind.set === 'army');

/**
 * The words a random option text opens with when it speaks of a unit set. The export names a set only by its
 * size, and sizes differ between game snapshots, so the size of each set is read from these texts.
 */
const SUBJECTS: [string, BonusKey][] = [
  ['Army ', 'army'],
  ['Strength of your entire army ', 'army'],
  ["Guardsmen's ", 'guardsmen'],
  ["Specialists' ", 'specialist'],
  ["Engineer corps' ", 'engineers'],
  ["Monsters' ", 'monster'],
  ["Melee units' ", 'melee'],
  ["Ranged units' ", 'ranged'],
  ["Mounted units' ", 'mounted'],
  ["Flying units' ", 'flying'],
];

type UnitSets = ReadonlyMap<number, BonusKey>;

function fail(record: string, why: string): never {
  throw new Error(`artifact ${record}: ${why}`);
}

/** Unit-set size to bonus key, from every random option text of the export. */
function learnUnitSets(dump: ArtifactDump): UnitSets {
  const sets = new Map<number, BonusKey>();
  for (const artifact of dump.artifacts) {
    for (const option of artifact.randomEffects) {
      const key = SUBJECTS.find(([words]) => option.text.startsWith(words))?.[1];
      if (key === undefined) continue;
      for (const effect of option.effects) {
        const kind = KINDS[effect.typeName];
        if (kind === undefined || !namesUnitSet(kind)) continue;
        const claimed = sets.get(effect.affected);
        if (claimed !== undefined && claimed !== key) {
          fail(
            `${artifact.name}, random option ${String(option.effectId)}`,
            `unit set of size ${String(effect.affected)} is claimed by both ${claimed} and ${key}`,
          );
        }
        sets.set(effect.affected, key);
      }
    }
  }
  return sets;
}

/** One decoded effect: what it feeds and by how much. */
type Decoded =
  | { bucket: 'health' | 'strength'; key: BonusKey; value: number; againstPlayers: boolean }
  | { bucket: 'special'; key: SpecialKey; value: number }
  | { bucket: 'capacity'; key: 'leadership' | 'dominance'; value: number }
  | { bucket: 'unused'; key: 'authority' | 'marchSpeed' | 'experienceBonus' | 'valorBonus'; value: number };

function decode(effect: DumpEffect, sets: UnitSets, record: string): Decoded {
  const kind = KINDS[effect.typeName];
  if (kind === undefined) return fail(record, `unknown effect kind ${effect.typeName}`);
  if (effect.condition !== 'Enabled()') {
    fail(record, `${effect.typeName} has the condition ${effect.condition}`);
  }
  const inScale = 'inScale' in kind;
  if (effect.A !== 0 || (inScale ? effect.B !== 0 : effect.C !== 0)) {
    const coefficients = [effect.A, effect.B, effect.C].join('/');
    fail(record, `${effect.typeName} has coefficients ${coefficients}`);
  }
  let key: BonusKey | undefined;
  if (namesUnitSet(kind)) {
    key = sets.get(effect.affected);
    if (key === undefined) {
      fail(record, `no random option text names the unit set of size ${String(effect.affected)}`);
    }
  } else if ('special' in kind && effect.affected !== 0) {
    fail(record, `${effect.typeName} names a unit set`);
  }
  // A coefficient is 10 000 plus the percentage in hundredths (10 950 is +9.5 %); a scale one is tenths.
  const value = inScale ? effect.C / 10 : (effect.B - 10000) / 100;

  if ('bucket' in kind) {
    return { bucket: kind.bucket, key: key!, value, againstPlayers: kind.againstPlayers === true };
  }
  if ('special' in kind) {
    if (key !== undefined && key !== 'army') {
      fail(record, `${effect.typeName} is for the ${key} set, not the army`);
    }
    return { bucket: 'special', key: kind.special, value };
  }
  if ('capacity' in kind) return { bucket: 'capacity', key: kind.capacity, value };
  return { bucket: 'unused', key: kind.unused, value };
}

/** The decoded effects of one record, added up, those against other players apart. */
function sum(bonuses: Decoded[]): ArtifactOptionValue {
  const out: ArtifactOptionValue = {};
  for (const bonus of bonuses) {
    const against = 'againstPlayers' in bonus && bonus.againstPlayers;
    const into: ArtifactOptionValue = against ? (out.againstPlayers ??= {}) : out;
    const map: Partial<Record<string, number>> = (into[bonus.bucket] ??= {});
    map[bonus.key] = (map[bonus.key] ?? 0) + bonus.value;
  }
  return out;
}

/** What a level or star row gives. Authority and march speed are not carried on a row. */
function row(effects: DumpEffect[], sets: UnitSets, record: string): ArtifactRow {
  return sum(
    effects.map((effect) => decode(effect, sets, record)).filter((bonus) => bonus.bucket !== 'unused'),
  );
}

/** Where a random option id spells a unit set differently from its bonus key (`guardsmanStrength`). */
const OPTION_PREFIXES: Partial<Record<BonusKey, string>> = {
  guardsmen: 'guardsman',
  engineers: 'engineer',
};

/** The id of a random option as saved profiles name it. */
function optionId(bonuses: Decoded[], record: string): string {
  const [first, ...rest] = bonuses;
  if (first !== undefined) {
    if (!('againstPlayers' in first)) {
      if (rest.length === 0) return first.key;
    } else if (
      rest.every(
        (bonus) =>
          'againstPlayers' in bonus &&
          bonus.key === first.key &&
          bonus.againstPlayers === first.againstPlayers,
      )
    ) {
      const buckets = new Set(bonuses.map((bonus) => bonus.bucket));
      const suffix =
        buckets.size === 2 ? 'StrengthAndHealth' : first.bucket === 'health' ? 'Health' : 'Strength';
      const where = first.againstPlayers ? 'AgainstPlayers' : '';
      return `${OPTION_PREFIXES[first.key] ?? first.key}${suffix}${where}`;
    }
  }
  return fail(record, 'its effects cannot be named as one random option');
}

/** The rarities as the export writes them. */
const RARITIES = new Map<string, ArtifactRarity>(
  ARTIFACT_RARITIES.map((rarity) => [rarity.toUpperCase(), rarity]),
);

/** The random options of one artifact, in id order, each with its three values. */
function randomOptions(artifact: DumpArtifact, sets: UnitSets): ArtifactRandomOption[] {
  const { name, randomEffects } = artifact;
  if (randomEffects.length === 0) fail(name, 'no random options');
  const found = new Map<string, Partial<ArtifactRandomOption['values']>>();
  for (const entry of randomEffects) {
    const record = `${name}, random option ${String(entry.effectId)}`;
    const bonuses = entry.effects.map((effect) => decode(effect, sets, record));
    const id = optionId(bonuses, record);
    const rarity = RARITIES.get(entry.rarity) ?? fail(record, `unknown rarity ${entry.rarity}`);
    const values = found.get(id) ?? {};
    if (values[rarity] !== undefined) fail(record, `a second ${rarity} value for ${id}`);
    found.set(id, { ...values, [rarity]: sum(bonuses) });
  }
  return [...found.keys()].sort().map((id) => {
    const value = (rarity: ArtifactRarity): ArtifactOptionValue =>
      found.get(id)?.[rarity] ?? fail(name, `random option ${id} has no ${rarity} value`);
    return { id, values: { rare: value('rare'), epic: value('epic'), legendary: value('legendary') } };
  });
}

/** The steps of one ladder (levels or star steps), which must run 1, 2, 3 up to `count`. */
function ladder<T>(
  artifact: string,
  steps: T[],
  count: number,
  stepOf: (step: T) => number,
  what: 'level' | 'star step',
): [number, T][] {
  const out = Array.from({ length: count }, (_, index): [number, T] => {
    const step = steps[index];
    if (step === undefined || stepOf(step) !== index + 1) {
      return fail(artifact, `${what} ${String(index + 1)} is missing or out of order`);
    }
    return [index + 1, step];
  });
  if (steps.length !== count) {
    fail(artifact, `${String(steps.length)} ${what}s where ${String(count)} are expected`);
  }
  return out;
}

/** Step 1 to 25 in the game's notation: 0.1 ... 0.4, 1.0, 1.1 ... 5.0 (step 5k is k.0; there is no 0.0). */
const starKey = (step: number): string => `${String(Math.floor(step / 5))}.${String(step % 5)}`;

function convertArtifact(id: string, artifact: DumpArtifact, sets: UnitSets): ArtifactRecord {
  const { name } = artifact;
  const levels = ladder(name, artifact.levels, LEVELS, (step) => step.level, 'level').map(
    ([level, { effects }]) => [String(level), row(effects, sets, `${name}, level ${String(level)}`)] as const,
  );
  const stars = ladder(name, artifact.stars, STAR_STEPS, (step) => step.star, 'star step').map(
    ([step, { effects }]) =>
      [starKey(step), row(effects, sets, `${name}, star step ${String(step)}`)] as const,
  );
  return {
    id,
    name,
    levels: Object.fromEntries(levels),
    stars: Object.fromEntries(stars),
    randomOptions: randomOptions(artifact, sets),
  };
}

/** The sixteen artifacts of the app, in id order. */
export function convertArtifacts(dump: ArtifactDump): ArtifactRecord[] {
  const sets = learnUnitSets(dump);
  return Object.entries(ARTIFACTS).map(([id, name]) => {
    const [artifact, ...twins] = dump.artifacts.filter((candidate) => candidate.name === name);
    if (artifact === undefined) return fail(name, 'not in the export');
    if (twins.length > 0) fail(name, 'listed twice');
    return convertArtifact(id, artifact, sets);
  });
}

async function main() {
  const source = process.argv[2] ?? EXPORT_SOURCE;
  if (source === null) {
    throw new Error(
      'Give the export directory: pnpm data:artifacts <directory>, or set HEROES_ARTIFACTS_EXPORT.',
    );
  }
  const dump = JSON.parse(await readFile(path.join(source, EXPORT_FILE), 'utf8')) as ArtifactDump;
  const rows = convertArtifacts(dump);
  // Both tables come from the one export; both are converted before either is written.
  const capacities = convertCapacities(await readFile(path.join(source, LEVELS_FILE), 'utf8'));
  const text = await canonicalText('artifacts.json', rows as never);
  const capacityText = await canonicalText('capacities.json', capacities as never);
  await writeFile(path.join(TABLES_DIR, 'artifacts.json'), text);
  await writeFile(path.join(TABLES_DIR, 'capacities.json'), capacityText);
  console.warn(`artifacts.json: ${rows.length} artifacts from ${source}`);
  console.warn(`capacities.json: captains and the hero from ${source}`);
}

if (process.argv[1]?.endsWith('artifacts-convert.ts')) await main();
