/**
 * The Bonuses card as data (design plan §7.3): the groups the game puts its bonuses in, each a list
 * of source rows, and the three figures the header carries.
 *
 * Everything a row needs to draw itself and to act is decided here — its name, the one line saying
 * what it is worth, whether it is on, what switching it writes, and which editor its gear opens —
 * so `BonusesSection.tsx` is a list of rows and nothing else.
 *
 * Four of the groups draw themselves as **chips** rather than as rows (§7.3 as amended 2026-09-13,
 * D-34): captains and the hero, artifacts, permanent sources and titles. `chips.ts` builds those;
 * the rows they shadow stay here as the bookkeeping the TOTAL counts, so nothing had to learn about
 * a captain twice. The hero left the Other group for the head of the captain row.
 *
 * The order of the groups is the order the game shows them in, so a player reading Pyrrhic next to
 * the game walks the same screens: Captains, Equipment, Artifacts, Titles, Permanent, Other,
 * Events. Two groups the design plan does not name are kept because nothing else in the app holds
 * them: Titles (Kingdom → Titles) and Temple and training, which is a single always-on row.
 */
import {
  artifacts as artifactTable,
  captains as captainTable,
  equipment as equipmentTable,
  events as eventTable,
  heroes as heroTable,
  otherPills as otherPillTable,
  temple,
  titleIds,
  titles as titleTable,
} from '@/data';
import { QUALITIES } from '@/data/types';
import type {
  ArtifactRandomOption,
  ArtifactRecord,
  BonusKey,
  CaptainRecord,
  EquipmentRecord,
  Quality,
} from '@/data/types';
import { aggregateBonuses } from '@/engine/bonuses';
import type { ResolvedSource } from '@/engine/types';
import type { ActiveFlagKey, ActiveListKey } from '@/state/actions/bonuses';
import {
  artifactBonus,
  artifactCapacity,
  captainValue,
  dragonBonus,
  isArenaOnly,
  resolveSources,
  titleWorth,
  vipRow,
} from '@/state/derive';
import type { BattleSetup, Profile, ProfileSources, SetupMarchType } from '@/state/schema';

import { GLYPHS } from '@/ui/domain/glyphs';
import { describeContribution, isEmptyBonus, mergeBonus, rowLines, rowValue } from './labels';
import type { BonusLike } from './labels';
import { singleKey } from './values';

/** Three captains ride with one march, and three artifacts count, the same limits the game puts. */
export const MAX_ACTIVE_CAPTAINS = 3;
export const MAX_ACTIVE_ARTIFACTS = 3;
/** Three captains carry five pieces each, so a profile never holds more than fifteen. */
export const MAX_EQUIPMENT = 15;
/** The highest VIP level the game currently sells. */
export const MAX_VIP_LEVEL = 25;

type CaptainEntry = ProfileSources['captains'][number];
type EquipmentEntry = ProfileSources['equipment'][number];
type ArtifactEntry = ProfileSources['artifacts'][number];

/**
 * Which **sheet** a gear opens, and which entry it edits. Captains, artifacts and the hero are not
 * here any more: their editors are anchored popovers on the chip itself (D-34), and a title has
 * nothing to edit at all.
 */
export type EditorTarget =
  | { kind: 'equipment'; id: string }
  | { kind: 'permanent'; id: string }
  | { kind: 'custom'; id: string }
  | { kind: 'vip' }
  | { kind: 'dragon' }
  | { kind: 'recovery' };

/** What a row's switch writes: one id in a list of the active setup, or one of its four flags. */
export type ToggleTarget = { list: ActiveListKey; id: string } | { flag: ActiveFlagKey };

export interface SourceRow {
  /** React key, and the row's identity inside its group. */
  id: string;
  /** The switch's accessible name and the row's visible name: the source, never what it feeds. */
  name: string;
  /** One line: "+25 % health (guardsmen)". Empty when nothing has been typed yet. */
  value: string;
  /** Every line, for the chip's tooltip, where `value` stops at "and N more". */
  lines?: string[];
  on: boolean;
  /** A permanent source counts on every march: it wears the tack instead of a switch. */
  locked?: boolean;
  /** The group is full and this row is off, so it cannot be switched on until another goes off. */
  isDisabled?: boolean;
  toggle?: ToggleTarget;
  editor?: EditorTarget;
}

/**
 * What an "Add …" button at the end of a group creates. Only the three free-form families have one:
 * captains, artifacts and titles are every option at once, so there is nothing to add (rule 12).
 */
export type AddKind = 'equipment' | 'permanent' | 'custom';

export interface SourceGroup {
  id: string;
  title: string;
  /** How many of this group are on, and the cap when the game puts one: "2 of 3 captains on". */
  caption: string;
  rows: SourceRow[];
  /** What the group says instead of rows when it holds none. */
  empty: string;
  add?: { label: string; kind: AddKind; isDisabled: boolean };
}

export interface TotalsSummary {
  /** Whole-army health and strength, and the double-damage chance: the three figures of the header. */
  health: number;
  strength: number;
  special: number;
  /** Sources switched on for this march, permanent ones included. */
  on: number;
  /** Of those, the ones nothing has been typed into yet. */
  empty: number;
}

// ---- What each kind of source is worth --------------------------------------------------------
const captainRecord = (id: string): CaptainRecord | undefined =>
  captainTable.find((record) => record.id === id);
const equipmentRecord = (id: string): EquipmentRecord | undefined =>
  equipmentTable.find((record) => record.id === id);
const artifactRecord = (id: string): ArtifactRecord | undefined =>
  artifactTable.find((record) => record.id === id);

/** What a captain gives against other players at this level and star: the part only the Prime Arena counts. */
export function captainAgainstWorth(record: CaptainRecord | undefined, entry: CaptainEntry): BonusLike {
  const against = record?.againstPlayers;
  if (against === undefined) return {};
  return {
    ...(against.health
      ? { health: singleKey(against.health.key, captainValue(against.health, entry.level, entry.star)) }
      : {}),
    ...(against.strength
      ? { strength: singleKey(against.strength.key, captainValue(against.strength, entry.level, entry.star)) }
      : {}),
  };
}

/**
 * Level × the captain's own rate, plus what the stars add — the game's own formula. A march in the Prime Arena
 * adds what the captain gives against players.
 */
export function captainWorth(
  record: CaptainRecord | undefined,
  entry: CaptainEntry,
  marchType: SetupMarchType = 'unspecified',
): BonusLike {
  if (!record) return {};
  const against = marchType === 'arena' ? captainAgainstWorth(record, entry) : {};
  return mergeBonus(plainWorth(record, entry), against);
}

function plainWorth(record: CaptainRecord, entry: CaptainEntry): BonusLike {
  return {
    ...(record.health
      ? { health: singleKey(record.health.key, captainValue(record.health, entry.level, entry.star)) }
      : {}),
    ...(record.strength
      ? { strength: singleKey(record.strength.key, captainValue(record.strength, entry.level, entry.star)) }
      : {}),
    ...(record.special
      ? { special: singleKey(record.special.key, captainValue(record.special, entry.level, entry.star)) }
      : {}),
  };
}

/** The quality row of the piece plus whatever a gem or an enchantment adds on top of it. */
export function equipmentWorth(record: EquipmentRecord | undefined, entry: EquipmentEntry): BonusLike {
  return mergeBonus(record?.byQuality[entry.quality] ?? {}, entry.extra ?? {});
}

/**
 * What an artifact is worth as the player has it on this kind of march, from the game's table: its level, its
 * star and the random lines the star has opened. In the Prime Arena, what it adds to the capacity too (B-44).
 */
export function artifactWorth(
  record: ArtifactRecord | undefined,
  entry: ArtifactEntry,
  marchType: SetupMarchType,
): BonusLike {
  if (record === undefined) return {};
  const bonus = artifactBonus(record, entry, marchType);
  return marchType === 'arena' ? { ...bonus, capacity: artifactCapacity(record, entry) } : bonus;
}

/**
 * What an artifact's level and star give that nothing on this kind of march counts, one line each and marked, so
 * that a press of + is seen to move something: against other players and capacity outside the Prime Arena. The
 * random lines are left out; each says so for itself (`optionNote`).
 */
export function artifactUncountedLines(
  record: ArtifactRecord | undefined,
  { level, star }: ArtifactEntry,
  marchType: SetupMarchType,
): string[] {
  if (record === undefined || marchType === 'arena') return [];
  const against = mergeBonus(
    record.levels[String(level)]?.againstPlayers ?? {},
    record.stars[star]?.againstPlayers ?? {},
  );
  const capacity = artifactCapacity(record, { level, star });
  return [
    ...rowLines(against).map((line) => `${line} · Against other players, not counted`),
    ...rowLines({ capacity }).map((line) => `${line} · Not counted`),
  ];
}

/**
 * What to say under a random option on this kind of march (B-42), or `null` for one that simply counts. An
 * option is "not counted" when nothing on this page moves with it: against other players and capacity outside the
 * Prime Arena (where capacity raises the maximum, B-44), authority and march speed everywhere.
 */
export function optionNote(
  option: ArtifactRandomOption,
  marchType: SetupMarchType,
): { counted: boolean; note: string | null } {
  // The three rarities of an option feed the same things, so any one of them tells.
  const { health, strength, special, againstPlayers, capacity } = option.values.rare;
  const arena = marchType === 'arena';
  if (againstPlayers !== undefined) {
    return { counted: arena, note: arena ? 'Against other players' : 'Against other players, not counted' };
  }
  const plain = health !== undefined || strength !== undefined || special !== undefined;
  const counted = plain || (arena && capacity !== undefined);
  return { counted, note: counted ? null : 'Not counted' };
}

/** What VIP is worth right now: the game table's row for the level, nothing when it has none. */
export function vipWorth(profile: Profile): BonusLike {
  return vipRow(profile)?.bonus ?? {};
}

/** The temple divides revival costs; level 0 divides by 1, i.e. it changes nothing. */
export function templeDivisor(level: number): number {
  return temple.multiplier[String(level)] ?? 1;
}

// ---- The lists the editors pick from ----------------------------------------------------------
/**
 * A captain touches a stack only when it carries a health or a strength block. Ten of the thirty
 * carry neither (Hercules' bonus is a special strength chance, which no stack size depends on), so
 * they get no level badge and no editor — exactly what TotalStack's own picker does.
 */
export const hasStackEffect = (record: CaptainRecord | undefined): boolean =>
  record?.health !== undefined || record?.strength !== undefined || record?.againstPlayers !== undefined;

/** The profile's entry for one captain of the tables, if the player has ever touched it. */
export const captainEntryFor = (profile: Profile, captainId: string): CaptainEntry | undefined =>
  profile.sources.captains.find((entry) => entry.captainId === captainId);

/** Qualities the tables actually carry for this piece (a few start at uncommon). */
export function qualitiesOf(record: EquipmentRecord | undefined): Quality[] {
  return QUALITIES.filter((quality) => record?.byQuality[quality] !== undefined);
}

export function firstQuality(record: EquipmentRecord | undefined): Quality {
  return qualitiesOf(record)[0] ?? 'poor';
}

// ---- The groups -------------------------------------------------------------------------------
function caption(on: number, total: number, one: string, many: string): string {
  return `${String(on)} of ${String(total)} ${total === 1 ? one : many} on`;
}

const row = (values: SourceRow): SourceRow => values;

/** Sources of a kind that keep a name of their own; an unnamed one still has to be findable. */
const named = (name: string, fallback: string): string => (name.trim() === '' ? fallback : name);

function captainsGroup(profile: Profile, setup: BattleSetup): SourceGroup {
  const active = setup.active.captains;
  const hero = heroTable.find((record) => record.id === profile.sources.hero);
  return {
    id: 'captains',
    title: 'Captains and hero',
    caption: caption(active.length, MAX_ACTIVE_CAPTAINS, 'captain', 'captains'),
    empty: '',
    rows: [
      row({
        id: 'hero',
        name: hero?.name ?? 'Hero',
        value: hero === undefined ? '' : rowValue(hero.bonus),
        on: setup.active.hero && hero !== undefined,
        toggle: { flag: 'hero' },
      }),
      ...profile.sources.captains.map((entry) => {
        const record = captainRecord(entry.captainId);
        return row({
          id: entry.id,
          name: record?.name ?? entry.captainId,
          value: rowValue(captainWorth(record, entry, setup.marchType)),
          on: active.includes(entry.id),
          toggle: { list: 'captains', id: entry.id },
        });
      }),
    ],
  };
}

function equipmentGroup(profile: Profile, setup: BattleSetup): SourceGroup {
  const entries = profile.sources.equipment;
  const active = setup.active.equipment;
  return {
    id: 'equipment',
    title: 'Equipment',
    caption: caption(active.length, entries.length, 'piece', 'pieces'),
    empty: 'No piece yet. Add one for every slot your captains march with.',
    add: { label: 'Add equipment', kind: 'equipment', isDisabled: entries.length >= MAX_EQUIPMENT },
    rows: entries.map((entry) => {
      const record = equipmentRecord(entry.equipmentId);
      return row({
        id: entry.id,
        name: record?.name ?? entry.equipmentId,
        value: rowValue(equipmentWorth(record, entry)),
        lines: describeContribution(equipmentWorth(record, entry)),
        on: active.includes(entry.id),
        toggle: { list: 'equipment', id: entry.id },
        editor: { kind: 'equipment', id: entry.id },
      });
    }),
  };
}

function artifactsGroup(profile: Profile, setup: BattleSetup): SourceGroup {
  const active = setup.active.artifacts;
  const atLimit = active.length >= MAX_ACTIVE_ARTIFACTS;
  return {
    id: 'artifacts',
    title: 'Artifacts',
    caption: caption(active.length, MAX_ACTIVE_ARTIFACTS, 'artifact', 'artifacts'),
    empty: '',
    rows: profile.sources.artifacts.map((entry) => {
      const record = artifactRecord(entry.artifactId);
      const on = active.includes(entry.id);
      return row({
        id: entry.id,
        name: record?.name ?? entry.artifactId,
        value: rowValue(artifactWorth(record, entry, setup.marchType)),
        on,
        isDisabled: !on && atLimit,
        toggle: { list: 'artifacts', id: entry.id },
      });
    }),
  };
}

function titlesGroup(profile: Profile, setup: BattleSetup): SourceGroup {
  const owned = profile.sources.titles;
  const active = setup.active.titles;
  const rows = titleTable.flatMap((record) => {
    // A saved profile may hold the title under its old string id (B-93): the row acts on the id it holds.
    const held = titleIds(record).find((id) => owned.includes(id));
    if (held === undefined) return [];
    return [
      row({
        id: held,
        name: record.name,
        value: rowValue(titleWorth(record, setup.marchType)),
        on: titleIds(record).some((id) => active.includes(id)),
        toggle: { list: 'titles', id: held },
      }),
    ];
  });
  return {
    id: 'titles',
    title: 'Titles',
    caption: caption(active.length, rows.length, 'title', 'titles'),
    empty: '',
    rows,
  };
}

function permanentGroup(profile: Profile): SourceGroup {
  // The calculator's rows: the arena's own are neither listed nor counted on a march.
  const entries = profile.sources.permanent.filter((entry) => !isArenaOnly(entry));
  return {
    id: 'permanent',
    title: 'Permanent',
    caption: `${String(entries.length)} always on`,
    empty: 'Nothing permanent yet.',
    add: { label: 'Add permanent source', kind: 'permanent', isDisabled: false },
    rows: entries.map((entry) =>
      row({
        id: entry.id,
        name: named(entry.name, 'Permanent source'),
        value: rowValue(entry),
        on: true,
        locked: true,
        editor: { kind: 'permanent', id: entry.id },
      }),
    ),
  };
}

function otherGroup(profile: Profile, setup: BattleSetup): SourceGroup {
  const { sources } = profile;
  const { active } = setup;
  // The hero left this group for the head of the captain grid (design plan §7.3 as amended, D-33).
  const rows: SourceRow[] = [
    row({
      id: 'vip',
      name: `VIP level ${String(sources.vipLevel)}`,
      value: vipRow(profile) ? rowValue(vipWorth(profile)) : `${GLYPHS.warning} 0 %`,
      lines: describeContribution(vipWorth(profile)),
      on: active.vip,
      toggle: { flag: 'vip' },
      editor: { kind: 'vip' },
    }),
    row({
      id: 'dragon',
      name: 'Dragon',
      value:
        sources.dragon.level === undefined
          ? rowValue(dragonBonus(sources.dragon, setup.marchType))
          : `Level ${String(sources.dragon.level)}, grade ${String(sources.dragon.grade ?? 1)}`,
      lines: describeContribution(dragonBonus(sources.dragon, setup.marchType)),
      on: active.dragon,
      toggle: { flag: 'dragon' },
      editor: { kind: 'dragon' },
    }),
    ...otherPillTable.map((record) =>
      row({
        id: record.id,
        name: record.name,
        value: rowValue(record.bonus),
        lines: describeContribution(record.bonus),
        on: active.otherPills.includes(record.id),
        toggle: { list: 'otherPills', id: record.id },
      }),
    ),
    ...sources.custom.map((entry) =>
      row({
        id: entry.id,
        name: named(entry.name, 'Source of your own'),
        value: rowValue(entry),
        lines: describeContribution(entry),
        on: active.custom.includes(entry.id),
        toggle: { list: 'custom', id: entry.id },
        editor: { kind: 'custom', id: entry.id },
      }),
    ),
  ];
  return {
    id: 'other',
    title: 'Other',
    caption: caption(rows.filter((entry) => entry.on).length, rows.length, 'source', 'sources'),
    empty: 'Nothing here yet.',
    add: { label: 'Add source', kind: 'custom', isDisabled: false },
    rows,
  };
}

function eventsGroup(setup: BattleSetup): SourceGroup {
  const active = setup.active.events;
  const rows = eventTable.map((record) =>
    row({
      id: record.id,
      name: record.name,
      value:
        record.strength !== undefined
          ? rowValue({ strength: { army: record.strength } })
          : record.enemyFormation === undefined
            ? ''
            : 'sets the enemy formation',
      on: active.includes(record.id),
      toggle: { list: 'events', id: record.id },
    }),
  );
  return {
    id: 'events',
    title: 'Events',
    caption: caption(active.length, rows.length, 'event', 'events'),
    empty: 'No event is running.',
    rows,
  };
}

/**
 * What the temple and the eight training fields are worth, one line each — and no line at all while
 * nothing has been typed into them (owner, 2026-09-19).
 *
 * The chip is a locked one, so it reads as on while it carries a value and as off while it carries
 * none, the way the permanent chips do. A level-0 temple divides revival costs by 1, and saying so
 * gave an untouched profile a chip that looked switched on for a march it changes nothing in.
 */
function recoveryLines(recovery: Profile['recovery']): string[] {
  const lines: string[] = [];
  if (recovery.templeLevel > 0) {
    lines.push(`revival costs divided by ${String(templeDivisor(recovery.templeLevel))}`);
  }
  const trained =
    Object.keys(recovery.trainingCostReduction).length + Object.keys(recovery.trainingSpeed).length;
  if (trained > 0) lines.push(`${String(trained)} training ${trained === 1 ? 'bonus' : 'bonuses'}`);
  return lines;
}

function recoveryGroup(profile: Profile): SourceGroup {
  const lines = recoveryLines(profile.recovery);
  return {
    id: 'recovery',
    title: 'Recovery',
    caption: lines.length === 0 ? 'nothing set yet' : 'always on',
    empty: '',
    rows: [
      row({
        id: 'recovery',
        name: 'Temple and training',
        value: lines.join(', '),
        lines,
        on: true,
        locked: true,
        editor: { kind: 'recovery' },
      }),
    ],
  };
}

/** Every group of the card, in the order the game shows its own screens. */
export function sourceGroups(profile: Profile, setup: BattleSetup): SourceGroup[] {
  return [
    captainsGroup(profile, setup),
    equipmentGroup(profile, setup),
    artifactsGroup(profile, setup),
    titlesGroup(profile, setup),
    permanentGroup(profile),
    otherGroup(profile, setup),
    eventsGroup(setup),
    recoveryGroup(profile),
  ];
}

/**
 * The header figures: what the sources switched on add up to for the whole army, how many of them
 * there are, and how many of those have nothing typed in them yet — the one thing that silently
 * makes a march wrong, so the header says it out loud.
 */
export function totalsSummary(profile: Profile, setup: BattleSetup): TotalsSummary {
  const totals = aggregateBonuses(resolveSources(profile, setup));
  let on = 0;
  let empty = 0;
  for (const group of sourceGroups(profile, setup)) {
    if (group.id === 'recovery') continue;
    for (const entry of group.rows) {
      if (!entry.on) continue;
      // A permanent editor exists on every profile whether or not anything was typed into it, so an
      // empty one is not a source you switched on — it is a screen you have not visited yet.
      if (entry.locked === true) {
        if (entry.value !== '') on += 1;
        continue;
      }
      on += 1;
      if (entry.value === '') empty += 1;
    }
  }
  return {
    health: totals.health.army,
    strength: totals.strength.army,
    special: totals.special.doubleDamageChance,
    on,
    empty,
  };
}

/**
 * The same header figures for sources somebody else already resolved (the Prime Arena page, which injects
 * talents and filters the permanent rows). Every source given counts as on, none is empty.
 */
export function totalsSummaryFromSources(sources: ResolvedSource[]): TotalsSummary {
  const totals = aggregateBonuses(sources);
  return {
    health: totals.health.army,
    strength: totals.strength.army,
    special: totals.special.doubleDamageChance,
    on: sources.length,
    empty: 0,
  };
}

// ---- Wording shared with the editors -----------------------------------------------------------
/** The one line every editor opens with: the screen its figures are read on, in our own words. */
export const WHERE: Record<EditorTarget['kind'], string> = {
  equipment:
    'a captain’s five equipment slots, each showing its type and its quality. Gems and enchantments are typed separately, because the quality table does not carry them.',
  permanent:
    'wherever it is granted. Read the percentage off that screen and type it on the key it applies to.',
  custom:
    'wherever the bonus comes from: a temporary buff, a new source, anything the lists above miss. Type the percentage on the key it applies to.',
  vip: 'the VIP screen: your level.',
  dragon: 'the Dragon screen: its level and its grade.',
  recovery: 'the Temple for its level; the cost and speed bonuses sit on your barracks and workshops.',
};

/** Where each of the builtin permanent editors is read in game. One line each, our words. */
export const PERMANENT_WHERE: Record<string, string> = {
  heroTalents: 'Hero → Talents: add up the health and strength lines of the talents you unlocked.',
  hallOfFame: 'City → Hall of Fame: the army bonuses the building lists on its info panel.',
  customization:
    'Profile → Customization: frames, portraits and city looks that carry an army bonus. A negative figure is allowed here, to correct a total the game screens do not explain.',
  framesAndSkins:
    'Profile → Customization → the frames and skins you own that carry a bonus: filled by the game import, never typed. The names are listed under the figures.',
  armyModernization: 'Academy → Research → the Army Modernization branch totals.',
  monstersBoost: 'Academy → Research → the Monsters branch, one line per race.',
  clanTechnologies: 'Clan → Technologies: the army lines your clan has already researched.',
  clanCapitalAppearance: 'Clan → Capital: the bonuses the capital appearance grants every member.',
  unionOfTriumph: 'Union of Triumph: the bonus for the number of Golden Passes on the account.',
  monuments:
    'Your Monuments, the Minerva Monument from the arena included: the army bonuses they grant. Type the totals the game lists; the Prime Arena counts them.',
  personalTechnologies:
    'Your Personal Technologies: the army bonuses they grant. Type the totals the game lists; the Prime Arena counts them.',
  otherArenaBonus:
    'Army health and strength the game gives you in the arena and no other source here covers. Type what is missing; only the Prime Arena counts it.',
};

export { artifactRecord, captainRecord, equipmentRecord, isEmptyBonus };
export type { BonusKey };
