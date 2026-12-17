/**
 * B-75: where Pyrrhic's bonuses have drifted from the battle. Pure: the report and the saved account in, the rows
 * out. Delta is always battle minus Pyrrhic.
 *
 * Pyrrhic is read for the march the report fought (its captains, artifacts, dragon and matched equipment); what
 * the report cannot show (pills, titles, VIP, custom, hero, events) stays as saved. Two kinds of row:
 * - **listed**: the report names the effect, so it is set against the Pyrrhic source that holds it, by effect id
 *   (research), by name, rank and value (talents), or by the wearer (captains, artifacts, equipment);
 * - **unlisted** (no source): what the damage lines carry beyond the listed effects (measure.ts), against every
 *   Pyrrhic source the report does not list, captain stars included.
 */
import { getUnits, otherPills, research, talents, titles, vip as vipTable } from '@/data';
import type { BonusKey, ResearchRecord } from '@/data/types';
import { BONUS_KEYS } from '@/data/types';
import { healthPercent, strengthPercent } from '@/engine';
import { aggregateBonuses } from '@/engine/bonuses';
import type { BonusTotals, ResolvedSource, UnitDef } from '@/engine/types';
import { SOURCE_LABELS } from '@/state/defaults';
import { resolveSources } from '@/state/derive';
import type { BattleSetup, BuiltinPermanentSource, Profile } from '@/state/schema';

import { adaptScenario, isEpicTarget } from './apply';
import { AGREE, agreed, measureUnlisted } from './measure';
import { unitNamed } from './names';
import type { BattleReport, ReportSource, ReportUnitBonus } from './parse';

export type DriftStat = ReportSource['stat'];
const STATS: readonly DriftStat[] = ['strength', 'epic', 'health', 'crit'];
/** The stats the damage lines can be read back for. */
const MEASURED = ['strength', 'health'] as const;
type MeasuredStat = (typeof MEASURED)[number];

/** The units a row is about: every unit that wears all of `keys`, or one unit type by name. */
export interface Scope {
  keys: BonusKey[];
  /** Set when no key says it: a unit with no attack type (the Epic Monster Hunter). */
  name: string | null;
}

export type Explanation =
  /** A candidate source, never a detection. */
  | { kind: 'possible'; label: string }
  /** What no candidate accounts for. */
  | { kind: 'unaccounted'; amount: number }
  /** A levelled node that may have been upgraded after the fight. */
  | { kind: 'upgraded' };

export interface DriftRow {
  list: 'army' | 'type';
  stat: DriftStat;
  scope: Scope;
  /** The Pyrrhic source that holds the listed effect; null for what the report does not list. */
  source: string | null;
  pyrrhic: number;
  battle: number;
  delta: number;
  /** How many of the army's unit types it reaches. */
  units: number;
  explain: Explanation[];
}

export interface BonusDrift {
  rows: DriftRow[];
  /** Units whose unlisted bonus the battle gives no clean figure for. */
  notMeasured: { stat: MeasuredStat; scope: Scope }[];
  /** What was compared and agrees, by source (null: the unlisted bonus). */
  matches: { source: string | null; stats: DriftStat[] }[];
}

const round = (value: number): number => Math.round(value * 100) / 100;
/** Two points figures within measuring noise. */
const same = (a: number, b: number): boolean => Math.abs(a - b) <= AGREE * 1.5;

/** The permanent rows a report lists effects of; every other Pyrrhic source is unlisted. */
const LISTED_ROWS = [
  'heroTalents',
  'hallOfFame',
  'armyModernization',
  'monstersBoost',
  'clanTechnologies',
] as const;
type ListedRow = (typeof LISTED_ROWS)[number];
const GEAR_LABELS = { captains: 'Captains', artifacts: 'Artifacts', equipment: 'Equipment' } as const;

const CRIT_KEY: Record<string, string> = {
  guardsmen: 'guardsmenDoubleDamageChance',
  specialist: 'specialistsDoubleDamageChance',
  engineers: 'engineersDoubleDamageChance',
  monster: 'monstersDoubleDamageChance',
};

function valueOf(unit: UnitDef, stat: DriftStat, totals: BonusTotals): number {
  if (stat === 'strength') return strengthPercent(unit, totals);
  if (stat === 'health') return healthPercent(unit, totals);
  if (stat === 'epic') return totals.special.armyStrengthAgainstEpicMonsters;
  const special = totals.special as Record<string, number>;
  return totals.special.doubleDamageChance + (special[CRIT_KEY[unit.group ?? ''] ?? ''] ?? 0);
}

// ---- What holds a listed effect ---------------------------------------------------------------------------

const researchLevels = new Map<number, { node: ResearchRecord; level: number }>(
  research.flatMap((node) => node.levels.map(({ effectId }, level) => [effectId, { node, level }] as const)),
);

/** "Guardsmen's strength III, research level 20" and 85 %: the talent and rank that give exactly that. */
function talentOf(name: string, percent: number) {
  const parts = /^(.*), research level (\d+)$/.exec(name);
  if (parts === null) return undefined;
  const rank = Number(parts[2]);
  const node = talents.find((one) => one.name === parts[1] && same(one.values[rank - 1] ?? NaN, percent));
  return node === undefined ? undefined : { node, rank };
}

/** The source an effect belongs to, as a row names it. An effect no table knows goes by the report's name. */
function holderOf({ effectId, name, percent }: ReportSource, report: BattleReport): string {
  const node = researchLevels.get(effectId)?.node;
  if (node !== undefined) {
    return SOURCE_LABELS[node.group === 'clan' ? 'clanTechnologies' : node.group];
  }
  if (talentOf(name, percent) !== undefined) return SOURCE_LABELS.heroTalents;
  const worn = (owners: readonly { name: string }[]) =>
    owners.some((owner) => name === owner.name || name.startsWith(`${owner.name},`));
  if (worn(report.captains)) return GEAR_LABELS.captains;
  if (worn(report.artifacts)) return GEAR_LABELS.artifacts;
  if (worn(report.equipment)) return GEAR_LABELS.equipment;
  return name;
}

/**
 * Whether the battle's figure is a lower level of one node of this source, the difference being exactly what the
 * levels between them give. Research and talents only: captains and artifacts are read at the report's level.
 */
function upgradedSince(
  bonus: ReportUnitBonus,
  stat: DriftStat,
  source: string,
  gained: number,
  report: BattleReport,
): boolean {
  if (stat !== 'strength' && stat !== 'health') return false;
  return bonus.sources.some((line) => {
    if (line.stat !== stat || holderOf(line, report) !== source) return false;
    const listed = researchLevels.get(line.effectId);
    if (listed !== undefined) {
      const figures = listed.node.levels.map((level) => Object.values(level[stat] ?? {})[0] ?? 0);
      return figures.slice(listed.level + 1).some((later) => same(later - line.percent, gained));
    }
    const talent = talentOf(line.name, line.percent);
    return (
      talent !== undefined &&
      talent.node.values.slice(talent.rank).some((later) => same(later - line.percent, gained))
    );
  });
}

// ---- Pyrrhic's side ---------------------------------------------------------------------------------------

interface PyrrhicSides {
  /** The sources behind each listed holder. */
  listed: Map<string, ResolvedSource[]>;
  unlisted: ResolvedSource[];
  /** The captains at no star: what the report lists of them. What their stars add is unlisted. */
  starless: ResolvedSource[];
  captains: ResolvedSource[];
}

function pyrrhicSides(report: BattleReport, profile: Profile, setup: BattleSetup): PyrrhicSides {
  const adapted = adaptScenario(
    report,
    profile,
    setup,
    new Set(['captains', 'artifacts', 'equipment', 'dragon']),
  );
  // A march with no dragon gets none from Pyrrhic either.
  const active = report.dragon === null ? { ...adapted.active, dragon: false } : adapted.active;
  const marchType = isEpicTarget(report.target.name) ? 'epic' : setup.marchType;
  const march = { ...setup, marchType, active };
  const account = { ...profile, sources: adapted.sources };
  const resolve = (of: Profile) => resolveSources(of, march);
  const all = resolve(account);
  const starless = resolve({
    ...account,
    sources: {
      ...account.sources,
      captains: account.sources.captains.map((entry) => ({ ...entry, star: 0 })),
    },
  });
  const rowOf = new Map<string, BuiltinPermanentSource | undefined>(
    account.sources.permanent.map((row) => [`permanent:${row.id}`, row.builtin]),
  );
  const listed = new Map<string, ResolvedSource[]>();
  const add = (holder: string, source: ResolvedSource) =>
    listed.set(holder, [...(listed.get(holder) ?? []), source]);
  const unlisted: ResolvedSource[] = [];
  const captains = all.filter((source) => source.kind === 'captain');
  for (const source of all) {
    const row = rowOf.get(source.id);
    if (source.kind === 'captain') continue;
    if (source.kind === 'artifact') add(GEAR_LABELS.artifacts, source);
    else if (source.kind === 'equipment') add(GEAR_LABELS.equipment, source);
    else if (source.kind === 'permanent' && LISTED_ROWS.includes(row as ListedRow))
      add(SOURCE_LABELS[row as ListedRow], source);
    else unlisted.push(source);
  }
  const levelOnly = starless.filter((source) => source.kind === 'captain');
  for (const source of levelOnly) add(GEAR_LABELS.captains, source);
  return { listed, unlisted, starless: levelOnly, captains };
}

// ---- Scopes -----------------------------------------------------------------------------------------------

interface Fought {
  unit: UnitDef;
  bonus: ReportUnitBonus;
}

const wears = (one: Fought, key: BonusKey): boolean => one.unit.keys.includes(key);

/** Units of one attack type and group are read together. */
const familyOf = ({ unit }: Fought): string => `${unit.category ?? unit.name}|${unit.group ?? ''}`;

/**
 * The fewest scopes that say exactly `units` out of `universe`: the whole army, else whole keys, else the
 * families left over. `army` false keeps "army" out of it.
 */
function scopesOf(
  units: readonly Fought[],
  universe: readonly Fought[],
  army = true,
): { scope: Scope; units: Fought[] }[] {
  if (army && units.length === universe.length)
    return [{ scope: { keys: ['army'], name: null }, units: [...units] }];
  const left = new Set(units);
  const out: { scope: Scope; units: Fought[] }[] = [];
  const keys = BONUS_KEYS.filter((key) => key !== 'army')
    .map((key) => ({ key, holders: universe.filter((one) => wears(one, key)) }))
    .sort((a, b) => b.holders.length - a.holders.length);
  for (const { key, holders } of keys) {
    if (holders.length === 0 || !holders.every((one) => left.has(one))) continue;
    for (const one of holders) left.delete(one);
    out.push({ scope: { keys: [key], name: null }, units: holders });
  }
  for (const family of new Set([...left].map(familyOf))) {
    const members = [...left].filter((one) => familyOf(one) === family);
    const { category, group, name } = members[0]!.unit;
    const keysOf = [category, group].filter((key): key is NonNullable<typeof key> => key !== undefined);
    out.push({
      scope: {
        keys: keysOf as BonusKey[],
        name: category === undefined ? name.replace(/ [IVX]+$/, '') : null,
      },
      units: members,
    });
  }
  return out;
}

/** The items of `list` grouped by key, in first-seen order. */
function grouped<T>(list: readonly T[], keyOf: (one: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const one of list) groups.set(keyOf(one), [...(groups.get(keyOf(one)) ?? []), one]);
  return [...groups.values()];
}

// ---- Listed differences -----------------------------------------------------------------------------------

interface Pair {
  one: Fought;
  pyrrhic: number;
  battle: number;
}

/** One holder's figures for one stat, over every unit. */
interface Held {
  source: string;
  stat: DriftStat;
  pairs: Pair[];
}

const delta = (pair: Pair): number => pair.battle - pair.pyrrhic;

function heldFigures(report: BattleReport, army: readonly Fought[], sides: PyrrhicSides): Held[] {
  const holders = new Set(sides.listed.keys());
  for (const { bonus } of army) for (const line of bonus.sources) holders.add(holderOf(line, report));
  const holderByLine = new Map<ReportSource, string>(
    army.flatMap(({ bonus }) => bonus.sources.map((line) => [line, holderOf(line, report)] as const)),
  );
  return [...holders].flatMap((source) => {
    const totals = aggregateBonuses(sides.listed.get(source) ?? []);
    return STATS.map((stat) => ({
      source,
      stat,
      pairs: army.map((one) => ({
        one,
        pyrrhic: round(valueOf(one.unit, stat, totals)),
        battle: round(
          one.bonus.sources
            .filter((line) => line.stat === stat && holderByLine.get(line) === source)
            .reduce((sum, line) => sum + line.percent, 0),
        ),
      })),
    })).filter(({ pairs }) => pairs.some((pair) => pair.pyrrhic !== 0 || pair.battle !== 0));
  });
}

const differs = (held: Held): boolean => held.pairs.some((pair) => !same(delta(pair), 0));

/** Two sources that are off by opposite amounts on every unit hold one thing under two names. */
function withoutMoved(held: Held[]): Held[] {
  const moved = new Set<Held>();
  for (const one of held) {
    if (moved.has(one) || !differs(one)) continue;
    const other = held.find(
      (next) =>
        next !== one &&
        next.stat === one.stat &&
        !moved.has(next) &&
        next.pairs.every((pair, index) => same(delta(pair), -delta(one.pairs[index]!))),
    );
    if (other !== undefined) moved.add(one).add(other);
  }
  return held.filter((one) => !moved.has(one));
}

function listedRows(report: BattleReport, army: readonly Fought[], held: readonly Held[]): DriftRow[] {
  const row = (
    stat: DriftStat,
    source: string,
    scope: Scope,
    units: readonly Fought[],
    pyrrhic: number,
    battle: number,
  ): DriftRow => {
    const gained = pyrrhic - battle;
    const upgraded =
      gained > 0 && units.every((one) => upgradedSince(one.bonus, stat, source, gained, report));
    return {
      list: scope.keys[0] === 'army' ? 'army' : 'type',
      stat,
      scope,
      source,
      pyrrhic,
      battle,
      delta: round(battle - pyrrhic),
      units: units.length,
      explain: upgraded ? [{ kind: 'upgraded' }] : [],
    };
  };
  const rowsFor = (
    stat: DriftStat,
    sourceOf: (units: readonly Fought[]) => string,
    pairs: readonly Pair[],
  ): DriftRow[] =>
    grouped(
      pairs.filter((pair) => !same(delta(pair), 0)),
      (pair) => `${String(pair.pyrrhic)}|${String(pair.battle)}`,
    ).flatMap((group) =>
      scopesOf(
        group.map((pair) => pair.one),
        army,
      ).map(({ scope, units }) =>
        row(stat, sourceOf(units), scope, units, group[0]!.pyrrhic, group[0]!.battle),
      ),
    );

  const rows = held
    .filter((one) => one.stat !== 'crit')
    .flatMap(({ stat, source, pairs }) => rowsFor(stat, () => source, pairs));
  // Double damage has no unlisted part, so it reads best as one total, naming the sources that differ.
  const crit = held.filter((one) => one.stat === 'crit');
  const totals = army.map((one, index) => ({
    one,
    pyrrhic: round(crit.reduce((sum, { pairs }) => sum + pairs[index]!.pyrrhic, 0)),
    battle: round(crit.reduce((sum, { pairs }) => sum + pairs[index]!.battle, 0)),
  }));
  const differingOn = (units: readonly Fought[]): string =>
    crit
      .filter(({ pairs }) => pairs.some((pair) => units.includes(pair.one) && !same(delta(pair), 0)))
      .map((one) => one.source)
      .sort()
      .join(' · ');
  rows.push(...rowsFor('crit', differingOn, totals));
  return rows;
}

// ---- The unlisted bonus -----------------------------------------------------------------------------------

/** Per unit, the unlisted bonus as the battle shows it (by family) and as Pyrrhic counts it. */
function unlistedPairs(
  stat: MeasuredStat,
  report: BattleReport,
  army: readonly Fought[],
  sides: PyrrhicSides,
): { pairs: Pair[]; unmeasured: Fought[] } {
  const epic = isEpicTarget(report.target.name);
  const measured = new Map(
    army.map((one) => [
      one,
      measureUnlisted(
        {
          unitId: one.bonus.unitId,
          count: one.bonus.count,
          baseStrength: one.bonus.baseStrength,
          baseHealth: one.bonus.baseHealth,
          listedStrength: one.bonus.strength + one.bonus.epicStrength,
          listedHealth: one.bonus.health,
        },
        report.steps,
      )[stat],
    ]),
  );
  const family = new Map(
    grouped(army, familyOf).map((members) => [
      familyOf(members[0]!),
      agreed(members.flatMap((one) => measured.get(one) ?? [])),
    ]),
  );
  // Strength against epic monsters reads as strength on an epic target, so Pyrrhic's counts there too.
  const counted = (unit: UnitDef, sources: ResolvedSource[]): number => {
    const totals = aggregateBonuses(sources);
    const value = valueOf(unit, stat, totals);
    return stat === 'strength' && epic ? value + valueOf(unit, 'epic', totals) : value;
  };
  const pairs: Pair[] = [];
  const unmeasured: Fought[] = [];
  for (const one of army) {
    const battle = family.get(familyOf(one));
    if (battle === null || battle === undefined) {
      unmeasured.push(one);
      continue;
    }
    const stars = counted(one.unit, sides.captains) - counted(one.unit, sides.starless);
    pairs.push({ one, battle: round(battle), pyrrhic: round(counted(one.unit, sides.unlisted) + stars) });
  }
  return { pairs, unmeasured };
}

/** The value most families agree on, at least two of them and no tie; null when nothing is army-wide. */
function armyGap(pairs: readonly Pair[]): { gap: number; pyrrhic: number; battle: number } | null {
  const families = grouped(pairs, (pair) => familyOf(pair.one)).map((members) => members[0]!);
  const votes: Pair[][] = [];
  for (const family of families) {
    const vote = votes.find((one) => same(delta(one[0]!), delta(family)));
    if (vote === undefined) votes.push([family]);
    else vote.push(family);
  }
  votes.sort((a, b) => b.length - a.length);
  const [first, second] = votes;
  if (first === undefined || first.length < 2 || first.length === second?.length) return null;
  const usual = grouped(first, (pair) => `${String(pair.pyrrhic)}|${String(pair.battle)}`).sort(
    (a, b) => b.length - a.length,
  )[0]![0]!;
  return { gap: round(delta(usual)), pyrrhic: usual.pyrrhic, battle: usual.battle };
}

/** A Pyrrhic unlisted source worth exactly `amount` of `stat` on these units, named with the key that gives it. */
function entriesWorth(
  amount: number,
  stat: MeasuredStat,
  units: readonly Fought[],
  unlisted: readonly ResolvedSource[],
): string[] {
  return unlisted
    .filter((source) => source.kind !== 'dragon' && source.kind !== 'vip')
    .flatMap((source) => {
      const totals = aggregateBonuses([source]);
      if (!units.every((one) => same(valueOf(one.unit, stat, totals), amount))) return [];
      if (source.kind !== 'permanent' && source.kind !== 'custom') return [source.label];
      const key = Object.entries(source[stat] ?? {}).find(([, value]) => same(value, amount))?.[0];
      return [`${source.label} ${key ?? stat} ${String(amount)}`];
    });
}

const PILL = 25;

interface Explaining {
  stat: MeasuredStat;
  amount: number;
  army: boolean;
  units: readonly Fought[];
  gaps: Record<MeasuredStat, number>;
  profile: Profile;
  setup: BattleSetup;
  unlisted: readonly ResolvedSource[];
}

/**
 * Candidates for an unlisted gap. A negative one may be a Pyrrhic entry of that size. A positive army-wide one
 * may be a source the report cannot show: a +25 pill that is off, a title when none is worn, or a VIP level that
 * gives exactly it to strength and health both.
 */
function explain({ stat, amount, army, units, gaps, profile, setup, unlisted }: Explaining): Explanation[] {
  const possible: string[] = [];
  if (amount < 0) possible.push(...entriesWorth(-amount, stat, units, unlisted));
  if (amount > 0 && army) {
    const other: MeasuredStat = stat === 'strength' ? 'health' : 'strength';
    for (const pill of otherPills) {
      if (!setup.active.otherPills.includes(pill.id) && same(pill.bonus[stat]?.army ?? 0, amount))
        possible.push(`${pill.name.split(' ')[0] ?? pill.name} +${String(amount)}`);
    }
    if (
      setup.active.titles.length === 0 &&
      titles.some(
        ({ bonus }) => same(bonus[stat]?.army ?? 0, amount) && same(bonus[other]?.army ?? 0, gaps[other]),
      )
    )
      possible.push(`Title +${String(amount)}`);
    if (same(gaps.strength, gaps.health)) {
      const current = setup.active.vip ? profile.sources.vipLevel : 0;
      const table = (level: number) => vipTable.find((row) => row.level === level)?.bonus[stat]?.army ?? 0;
      for (const row of vipTable)
        if (row.level > current && same(table(row.level) - table(current), amount))
          possible.push(`VIP ${String(row.level)}`);
    }
  }
  if (possible.length > 0) return possible.map((label) => ({ kind: 'possible', label }));
  // Twenty-five points or more may be a strength (or health) bonus and something else.
  const sign = Math.sign(amount);
  const pillOn = otherPills.some(
    (pill) => setup.active.otherPills.includes(pill.id) && pill.bonus[stat] !== undefined,
  );
  if (army && Math.abs(amount) >= PILL && (sign > 0 || pillOn)) {
    const rest = round(amount - sign * PILL);
    const chip: Explanation = { kind: 'possible', label: `${sign > 0 ? '+' : '-'}${String(PILL)}` };
    return rest === 0 ? [chip] : [chip, { kind: 'unaccounted', amount: rest }];
  }
  return [{ kind: 'unaccounted', amount }];
}

// ---- The whole --------------------------------------------------------------------------------------------

export function bonusDrift(report: BattleReport, profile: Profile, setup: BattleSetup): BonusDrift {
  const sheets = getUnits();
  const army: Fought[] = report.unitBonuses.flatMap((bonus) => {
    const unit = unitNamed(bonus.name, sheets);
    return unit === undefined ? [] : [{ unit, bonus }];
  });
  const sides = pyrrhicSides(report, profile, setup);
  let held = withoutMoved(heldFigures(report, army, sides));
  const unlisted = {
    strength: unlistedPairs('strength', report, army, sides),
    health: unlistedPairs('health', report, army, sides),
  };
  // A listed effect Pyrrhic has nothing for, while its unlisted figure is over by just that: typed elsewhere.
  held = held.filter((one) => {
    if ((one.stat !== 'strength' && one.stat !== 'health') || !differs(one)) return true;
    const off = one.pairs.filter((pair) => !same(delta(pair), 0));
    if (off.some((pair) => pair.pyrrhic !== 0)) return true;
    const counterparts = off.map((pair) =>
      unlisted[one.stat as MeasuredStat].pairs.find((other) => other.one === pair.one),
    );
    if (!counterparts.every((other, i) => other !== undefined && same(delta(other), -delta(off[i]!))))
      return true;
    off.forEach((pair, i) => (counterparts[i]!.pyrrhic = round(counterparts[i]!.pyrrhic - delta(pair))));
    return false;
  });

  const rows = listedRows(report, army, held);
  const wide = { strength: armyGap(unlisted.strength.pairs), health: armyGap(unlisted.health.pairs) };
  const gaps = { strength: wide.strength?.gap ?? 0, health: wide.health?.gap ?? 0 };
  const why = (stat: MeasuredStat, amount: number, forArmy: boolean, units: readonly Fought[]) =>
    explain({ stat, amount, army: forArmy, units, gaps, profile, setup, unlisted: sides.unlisted });
  for (const stat of MEASURED) {
    const { pairs } = unlisted[stat];
    const measured = pairs.map((pair) => pair.one);
    const common = wide[stat];
    if (common !== null && !same(common.gap, 0)) {
      rows.push({
        list: 'army',
        stat,
        scope: { keys: ['army'], name: null },
        source: null,
        pyrrhic: common.pyrrhic,
        battle: common.battle,
        delta: common.gap,
        units: measured.length,
        explain: why(stat, common.gap, true, measured),
      });
    }
    const rest = (pair: Pair): number => round(delta(pair) - gaps[stat]);
    const off = pairs.filter((pair) => !same(rest(pair), 0));
    for (const group of grouped(off, (pair) => [rest(pair), pair.pyrrhic, pair.battle].join('|'))) {
      const first = group[0]!;
      for (const { scope, units } of scopesOf(
        group.map((pair) => pair.one),
        measured,
        false,
      )) {
        rows.push({
          list: 'type',
          stat,
          scope,
          source: null,
          pyrrhic: first.pyrrhic,
          battle: first.battle,
          delta: rest(first),
          units: units.length,
          explain: why(stat, rest(first), false, units),
        });
      }
    }
  }

  const upgraded = (row: DriftRow) => Number(row.explain.some((one) => one.kind === 'upgraded'));
  rows.sort(
    (a, b) =>
      upgraded(a) - upgraded(b) ||
      a.list.localeCompare(b.list) ||
      STATS.indexOf(a.stat) - STATS.indexOf(b.stat) ||
      Math.abs(b.delta) * b.units - Math.abs(a.delta) * a.units,
  );

  const notMeasured = MEASURED.flatMap((stat) =>
    scopesOf(unlisted[stat].unmeasured, army).map(({ scope }) => ({ stat, scope })),
  ).filter(({ stat }) => unlisted[stat].unmeasured.length > 0);

  const agreeing = new Map<string | null, DriftStat[]>();
  const match = (source: string | null, stat: DriftStat) =>
    agreeing.set(source, [...(agreeing.get(source) ?? []), stat]);
  for (const one of held) if (!differs(one)) match(one.source, one.stat);
  for (const stat of MEASURED) {
    if (unlisted[stat].pairs.length === 0) continue;
    if (!rows.some((row) => row.stat === stat && row.source === null)) match(null, stat);
  }
  return { rows, notMeasured, matches: [...agreeing].map(([source, stats]) => ({ source, stats })) };
}
