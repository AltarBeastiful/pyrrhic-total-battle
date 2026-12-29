/**
 * Typed access to the game tables.
 *
 * The JSON under `tables/` is validated by `pnpm data:check` and by `data.test.ts`, so the app trusts
 * it at runtime and simply types the import: no parsing cost on startup (ADR-0007). Everything the
 * engine needs about a unit is flattened into `UnitDef` by `getUnits()`.
 */
import artifactsJson from './tables/artifacts.json';
import battleSelectionJson from './tables/battleSelection.json';
import capacitiesJson from './tables/capacities.json';
import dragonsJson from './tables/dragons.json';
import captainsJson from './tables/captains.json';
import citadelsJson from './tables/citadels.json';
import customizationsJson from './tables/customizations.json';
import equipmentJson from './tables/equipment.json';
import equipmentAliasesJson from './tables/equipmentAliases.json';
import eventsJson from './tables/events.json';
import heroesJson from './tables/heroes.json';
import mercenariesJson from './tables/mercenaries.json';
import monstersJson from './tables/monsters.json';
import ordersJson from './tables/orders.json';
import otherPillsJson from './tables/otherPills.json';
import talentsJson from './tables/talents.json';
import researchJson from './tables/research.json';
import itemsKnownJson from './tables/itemsKnown.json';
import researchKnownJson from './tables/researchKnown.json';
import templeJson from './tables/temple.json';
import titlesJson from './tables/titles.json';
import troopsJson from './tables/troops.json';
import versionJson from './tables/version.json';
import vipJson from './tables/vip.json';
import { CATEGORIES, GROUPS, QUALITIES, RACES } from './types.ts';
import type {
  ArtifactRecord,
  DragonRecord,
  BattleSelectionOrder,
  BonusKey,
  CapacityTable,
  CaptainRecord,
  CitadelTable,
  Category,
  DataVersion,
  CustomizationRecord,
  EquipmentPiece,
  EquipmentRecord,
  EquipmentSlot,
  EventRecord,
  Group,
  HeroRecord,
  MercenaryRecord,
  MonsterRecord,
  OrderTables,
  OtherPillRecord,
  Pool,
  Quality,
  Race,
  StrengthAgainstMap,
  ResearchKnown,
  ItemsKnown,
  ResearchRecord,
  TalentRecord,
  TempleTable,
  TitleRecord,
  TroopRecord,
  UnitDef,
  VipRecord,
} from './types.ts';

export * from './types.ts';

/**
 * JSON imports widen `"melee"` to `string`, so the table type is asserted here rather than inferred.
 * That assertion is the one place the contract is taken on trust, and it is exactly what
 * `data.test.ts` re-checks with the zod schemas.
 */
const table = <T>(rows: unknown): T => rows as T;

export const troops = table<TroopRecord[]>(troopsJson);
export const monsters = table<MonsterRecord[]>(monstersJson);
export const mercenaries = table<MercenaryRecord[]>(mercenariesJson);
export const captains = table<CaptainRecord[]>(captainsJson);
/**
 * Pyrrhic's equipment sets at each quality (`equipmentAliases.json`): what saved profiles name, what the calculator
 * totals, and the game piece each quality stands for (`gameIds`).
 */
export const equipment = table<EquipmentRecord[]>(equipmentAliasesJson);
/** The game's own equipment pieces by game id, built by `pnpm data:fetch` (B-76). */
export const equipmentPieces = table<EquipmentPiece[]>(equipmentJson);
/** The game's frames, skins and clan appearances, built by `pnpm data:fetch` (B-76). */
export const customizations = table<CustomizationRecord[]>(customizationsJson);

const pieceById = new Map(equipmentPieces.map((piece) => [piece.id, piece]));
const setById = new Map(equipment.map((set) => [set.id, set]));

/** The game piece with this id, if the snapshot has it. */
export const equipmentPieceById = (gameId: number): EquipmentPiece | undefined => pieceById.get(gameId);

/**
 * The game id a saved equipment entry stands for. An old Pyrrhic set id (`guardsmens-courage`) resolves, at the same
 * quality, to the game piece its alias names; a game id (`'4002'`) resolves to itself when that piece exists at that
 * quality. Anything else, or a quality the game has no equal piece for, is `undefined`: it is never guessed.
 */
export function resolveEquipmentId(equipmentId: string, quality: Quality): number | undefined {
  const set = setById.get(equipmentId);
  if (set !== undefined) return set.gameIds?.[quality];
  const piece = /^\d+$/.test(equipmentId) ? pieceById.get(Number(equipmentId)) : undefined;
  return piece?.quality === quality ? piece.id : undefined;
}

/** The game lists one piece per quality; the eight of one item have consecutive ids. */
const familyKey = (piece: EquipmentPiece): string =>
  `${String(piece.id - QUALITIES.indexOf(piece.quality))}|${piece.name}`;
const families = new Map<string, EquipmentPiece[]>();
for (const piece of equipmentPieces) {
  const family = families.get(familyKey(piece));
  if (family === undefined) families.set(familyKey(piece), [piece]);
  else family.push(piece);
}

/** The matchup lines the game data does not carry, by the game piece a set quality stands for. */
const matchupById = new Map(
  equipment.flatMap((set) =>
    QUALITIES.flatMap((quality) => {
      const id = set.gameIds?.[quality];
      const matchup = set.byQuality[quality]?.matchup;
      return id === undefined || matchup === undefined ? [] : [[id, matchup] as const];
    }),
  ),
);

/**
 * What a saved equipment entry is, whichever id it holds: the set of that name, or for a game id (`'4002'`, what the
 * import writes) the game's item at every quality it has. **Every screen and total reads an entry through this.**
 */
export function equipmentRecordOf(equipmentId: string): EquipmentRecord | undefined {
  const set = setById.get(equipmentId);
  if (set !== undefined) return set;
  const piece = /^\d+$/.test(equipmentId) ? pieceById.get(Number(equipmentId)) : undefined;
  if (piece === undefined) return undefined;
  const byQuality: EquipmentRecord['byQuality'] = {};
  const gameIds: NonNullable<EquipmentRecord['gameIds']> = {};
  for (const { id, quality, health, strength, special, matchup: own } of families.get(familyKey(piece)) ??
    []) {
    const matchup = own ?? matchupById.get(id);
    gameIds[quality] = id;
    byQuality[quality] = {
      ...(health === undefined ? {} : { health }),
      ...(strength === undefined ? {} : { strength }),
      ...(special === undefined ? {} : { special }),
      ...(matchup === undefined ? {} : { matchup }),
    };
  }
  // Players know a piece by its set ("Guardsmen's Courage"), not by its item name; one without a set has only that.
  return { id: equipmentId, name: piece.setName ?? piece.name, slot: piece.slot, byQuality, gameIds };
}

const SLOT_LABELS: Record<EquipmentSlot, string> = {
  weapon: 'Weapon',
  helmet: 'Helmet',
  body: 'Cuirass',
  foot: 'Boots',
  universal: 'Accessory',
};

/** The word for a slot, if the game's slot is one the app knows. */
export const slotKind = (slot: string | undefined): string | undefined =>
  slot !== undefined && Object.hasOwn(SLOT_LABELS, slot) ? SLOT_LABELS[slot as EquipmentSlot] : undefined;

/** The kind of piece, for the details: a set's pieces share its name. */
export function equipmentKind(record: EquipmentRecord | undefined): string | undefined {
  const gameId = Object.values(record?.gameIds ?? {})[0];
  const slot = record?.slot ?? (gameId === undefined ? undefined : pieceById.get(gameId)?.slot);
  return slotKind(slot);
}

/** The id an entry holds once its quality changes: a game id names one quality, a set id names them all. */
export function equipmentIdAt(equipmentId: string, quality: Quality): string {
  if (setById.has(equipmentId)) return equipmentId;
  const id = equipmentRecordOf(equipmentId)?.gameIds?.[quality];
  return id === undefined ? equipmentId : String(id);
}
export const artifacts = table<ArtifactRecord[]>(artifactsJson);
/** The citadels and what stands in them (B-99). Hand-kept from a capture: `data:fetch` never writes it. */
export const citadels = table<CitadelTable>(citadelsJson);
export const dragons = table<DragonRecord[]>(dragonsJson);
export const capacities = table<CapacityTable>(capacitiesJson);
export const titles = table<TitleRecord[]>(titlesJson);

/** The title a saved id names: its game id, or one of the hand-entered string ids it keeps as aliases (B-93). */
export const findTitle = (rows: readonly TitleRecord[], id: string): TitleRecord | undefined =>
  rows.find((row) => row.id === id) ?? rows.find((row) => row.aliases?.includes(id));

/** Every id a saved profile may hold for this title: the game id first, then its aliases. */
export const titleIds = (title: TitleRecord): string[] => [title.id, ...(title.aliases ?? [])];
export const heroes = table<HeroRecord[]>(heroesJson);
export const otherPills = table<OtherPillRecord[]>(otherPillsJson);
export const events = table<EventRecord[]>(eventsJson);
export const vip = table<VipRecord[]>(vipJson);
export const talents = table<TalentRecord[]>(talentsJson);
export const research = table<ResearchRecord[]>(researchJson);
export const researchKnown = table<ResearchKnown>(researchKnownJson);
export const itemsKnown = table<ItemsKnown>(itemsKnownJson);
export const temple = table<TempleTable>(templeJson);
export const orders = table<OrderTables>(ordersJson);
export const battleSelection = table<BattleSelectionOrder>(battleSelectionJson);
export const version = table<DataVersion>(versionJson);

// ---- Unified units --------------------------------------------------------------------------------
const isGroup = (tag: BonusKey): tag is Group => (GROUPS as readonly string[]).includes(tag);
const isCategory = (tag: BonusKey): tag is Category => (CATEGORIES as readonly string[]).includes(tag);
const isRace = (tag: BonusKey): tag is Race => (RACES as readonly string[]).includes(tag);

function troopUnit(troop: TroopRecord): UnitDef {
  return {
    id: troop.id,
    name: troop.name,
    label: troop.label,
    kind: 'troop',
    pool: 'leadership',
    tier: troop.tier,
    group: troop.group,
    ...(troop.category ? { category: troop.category } : {}),
    ...(troop.race ? { race: troop.race } : {}),
    keys: [
      troop.group,
      ...(troop.category ? [troop.category] : []),
      ...(troop.race ? [troop.race] : []),
      'army',
    ],
    cost: troop.cost,
    health: troop.health,
    strength: troop.strength,
    strengthAgainst: troop.strengthAgainst ?? {},
    doubleDamageChance: troop.doubleDamageChance ?? 0,
    revival: troop.revival,
    training: troop.training,
  };
}

function monsterUnit(monster: MonsterRecord): UnitDef {
  return {
    id: monster.id,
    name: monster.name,
    label: monster.label,
    kind: 'monster',
    pool: 'dominance',
    tier: monster.tier,
    group: 'monster',
    category: monster.category,
    race: monster.race,
    keys: ['monster', monster.category, monster.race, 'army'],
    cost: monster.cost,
    health: monster.health,
    strength: monster.strength,
    strengthAgainst: monster.strengthAgainst ?? {},
    doubleDamageChance: monster.doubleDamageChance ?? 0,
    revival: monster.revival,
    training: monster.training,
  };
}

function mercenaryUnit(mercenary: MercenaryRecord): UnitDef {
  const group = mercenary.tags.find(isGroup);
  const category = mercenary.tags.find(isCategory);
  const race = mercenary.tags.find(isRace);
  return {
    id: mercenary.id,
    name: mercenary.name,
    label: mercenary.label,
    kind: 'mercenary',
    pool: 'authority',
    tier: mercenary.tier,
    ...(group ? { group } : {}),
    ...(category ? { category } : {}),
    ...(race ? { race } : {}),
    keys: [...mercenary.tags, 'army'],
    cost: mercenary.cost,
    health: mercenary.health,
    strength: mercenary.strength,
    strengthAgainst: mercenary.strengthAgainst ?? {},
    doubleDamageChance: mercenary.doubleDamageChance ?? 0,
    revival: mercenary.revival,
    ...(mercenary.event ? { event: mercenary.event } : {}),
  };
}

let unitCache: UnitDef[] | undefined;
let unitIndexCache: Map<string, UnitDef> | undefined;

/** Every unit of the three tables, as the engine sees them: troops, then monsters, then mercenaries. */
export function getUnits(): UnitDef[] {
  unitCache ??= [...troops.map(troopUnit), ...monsters.map(monsterUnit), ...mercenaries.map(mercenaryUnit)];
  return unitCache;
}

/** One unit by id, or `undefined` when a saved profile references a unit the tables no longer have. */
export function unitById(id: string): UnitDef | undefined {
  unitIndexCache ??= new Map(getUnits().map((unit) => [unit.id, unit]));
  return unitIndexCache.get(id);
}

/** The same units grouped by the housing pool they are paid from. */
export function unitsByPool(): Record<Pool, UnitDef[]> {
  const pools: Record<Pool, UnitDef[]> = { leadership: [], authority: [], dominance: [] };
  for (const unit of getUnits()) pools[unit.pool].push(unit);
  return pools;
}

/**
 * A mercenary the player describes by hand, for a unit the tables do not carry yet (PLAN §4.3).
 * Every value is read off the mercenary's own unit sheet in game.
 */
export interface CustomMercenaryInput {
  /** Optional stable id; one is derived from the name when absent. */
  id?: string;
  name: string;
  /** Optional short pill label; initials are used when absent. */
  label?: string;
  /** Tier as shown on the sheet; 0 when the player does not know it (it only affects kill order). */
  tier?: number;
  health: number;
  strength: number;
  /** Authority per unit. */
  cost: number;
  /** Revival cost in gold, per unit. */
  revivalGold: number;
  doubleDamageChance?: number;
  /** Guardsmen / specialist / monster, as the sheet labels it. */
  role?: Group;
  category?: Category;
  race?: Race;
  strengthAgainst?: StrengthAgainstMap;
  /** Event id when the mercenary's bonuses only count while that event runs, e.g. `arachnes`. */
  event?: string;
}

const slug = (value: string): string =>
  value
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .toLowerCase();

const initials = (value: string): string =>
  value
    .split(/[\s-]+/)
    .map((word) => word[0] ?? '')
    .join('')
    .toUpperCase()
    .slice(0, 4) || 'CUS';

/** Turns the custom-mercenary form into the same `UnitDef` the tables produce. */
export function customMercenaryToUnit(input: CustomMercenaryInput): UnitDef {
  const keys: BonusKey[] = [
    ...(input.role ? [input.role] : []),
    ...(input.category ? [input.category] : []),
    ...(input.race ? [input.race] : []),
    'army',
  ];
  return {
    id: input.id ?? `custom-${slug(input.name)}`,
    name: input.name,
    label: input.label ?? initials(input.name),
    kind: 'mercenary',
    pool: 'authority',
    tier: input.tier ?? 0,
    ...(input.role ? { group: input.role } : {}),
    ...(input.category ? { category: input.category } : {}),
    ...(input.race ? { race: input.race } : {}),
    keys,
    cost: input.cost,
    health: input.health,
    strength: input.strength,
    strengthAgainst: input.strengthAgainst ?? {},
    doubleDamageChance: input.doubleDamageChance ?? 0,
    revival: { gold: input.revivalGold },
    ...(input.event ? { event: input.event } : {}),
  };
}
