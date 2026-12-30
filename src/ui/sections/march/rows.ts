/**
 * The March card's two readings of one result: the army as tiles, and the counts as rows.
 *
 * Both are pure functions of what the engine returned plus what the player has left out by hand, so
 * the components below stay declarative and the reasoning that decides "this type is in the march,
 * that one is left out" is testable on its own.
 */
import { battleSelection } from '@/data';
import { healthPercent, retrainOne, reviveOne, strengthPercent } from '@/engine';
import type {
  BattleSummary,
  BonusTotals,
  Pool,
  ResolvedSource,
  Stack,
  StackRequest,
  StackResult,
  UnitDef,
} from '@/engine/types';
import { unitGroupOf } from '@/ui/domain';

import type { MarchResize } from './runStore';
import { findUnit } from './units';

/**
 * **What this march's bonuses give one type**, in the two brackets the Bonuses card is filled in: "43.5" is
 * +43.5 % health. Both are the engine's own sums for the type's keys (`healthPercent` and `strengthPercent`,
 * `src/engine/units.ts`) — the strength one carrying the event strength, which is what the march is really
 * fielded with.
 *
 * Read off the *totals* rather than off a stack, so it answers for a type that is not marching too: the unit
 * sheet shows it for every type it can be opened on, and the pill's corner mark previews it for the ones
 * that are.
 */
export interface UnitBonus {
  health: number;
  strength: number;
}

export function unitBonus(unit: UnitDef, totals: BonusTotals): UnitBonus {
  return { health: healthPercent(unit, totals), strength: strengthPercent(unit, totals) };
}

/**
 * **Where one type's bonuses come from**, source by source (owner, 2026-09-28: *"in the troop detail, add
 * a field that details where they get their bonuses from for a troop, listing the bonuses applied source
 * and amount"*). The unit sheet's own copy of the Bonuses Summary, narrowed to one type: the key each
 * source feeds is turned into what that source gives **this** type.
 *
 * Read off the march's own `totals` — the object that moved the two bars — so the amounts add up to the
 * percentages printed above them, and off the resolved sources only for the names and the order the feeds
 * are explained in. The event bracket is added from the source itself, because it is one number per source
 * rather than a key of the breakdown (`aggregateBonuses`), and it reaches every type.
 *
 * A source the totals know but the resolved list does not — an entry deleted since the run — keeps its own
 * id as its name, which is what the Summary's contributors do with the same case.
 */
export interface UnitBonusSource {
  /** `ResolvedSource.id`, the React key too. */
  id: string;
  /** What the source is called: "Beowulf L20 ★3", "Army Modernization". */
  label: string;
  /** What it adds to this type, "as entered" (43.5 is +43.5 %). Zero when it feeds none of its keys. */
  health: number;
  strength: number;
}

export function unitBonusSources(
  unit: UnitDef,
  totals: BonusTotals,
  sources: readonly ResolvedSource[],
): UnitBonusSource[] {
  /** What the breakdown says each source gives the keys this type answers to, summed. */
  const found = new Map<string, { health: number; strength: number }>();
  const bump = (id: string, key: 'health' | 'strength', value: number): void => {
    const entry = found.get(id) ?? { health: 0, strength: 0 };
    entry[key] += value;
    found.set(id, entry);
  };
  // Once per key *occurrence*, which is how `healthPercent` adds them up: a type that answers to one key
  // twice gets that bonus twice, and this list has to say the same thing the bar above it does.
  for (const key of unit.keys) {
    for (const contributor of totals.breakdown.health[key] ?? []) {
      bump(contributor.sourceId, 'health', contributor.value);
    }
    for (const contributor of totals.breakdown.strength[key] ?? []) {
      bump(contributor.sourceId, 'strength', contributor.value);
    }
  }

  const out: UnitBonusSource[] = [];
  const named = new Set<string>();
  for (const source of sources) {
    const value = found.get(source.id);
    const health = value?.health ?? 0;
    const strength = (value?.strength ?? 0) + (source.eventStrength ?? 0);
    if (health === 0 && strength === 0) continue;
    named.add(source.id);
    out.push({ id: source.id, label: source.label, health, strength });
  }
  for (const [id, value] of found) {
    if (named.has(id) || (value.health === 0 && value.strength === 0)) continue;
    out.push({ id, label: id, health: value.health, strength: value.strength });
  }
  return out;
}

// ---- The march as pills, one block per pool ------------------------------------------------------
/** A stack of the march, as one pill draws it. */
interface PillEntry {
  unit: UnitDef;
  /** Units of this type in the march. */
  count: number;
  /** What the march's bonuses add to this type — the corner mark's tooltip (`UnitBonus`); absent where there is none to show. */
  bonus?: UnitBonus;
  /** One more line in the corner mark's tooltip: what a citadel attack loses of this stack. */
  note?: string;
}

/** One housing pool: what it paid for, and the stacks it is paying for, in the order asked for (`PillOrder`). */
export interface PoolRow {
  pool: Pool;
  used: number;
  capacity: number;
  entries: PillEntry[];
}

/** The pools in the order the Battle card asks for them. */
const POOL_ORDER: readonly Pool[] = ['leadership', 'authority', 'dominance'];

/**
 * **How the pills of a pool are ordered** (Critical 04, owner 2026-10-10): `battle` is the order the game's
 * battle selection screen lists the types in, so the march reads the way it is entered in the game; `health`
 * is the kill order the engine returned, the stack with the most health first, the order they fall.
 */
export type PillOrder = 'battle' | 'health';

/**
 * Each type's place on the battle selection screen: monsters first, then troops, as the screen lists them.
 * The order is game data (`src/data/tables/battleSelection.json`), never written here.
 */
const BATTLE_RANK: ReadonlyMap<string, number> = new Map(
  [...battleSelection.monsters, ...battleSelection.troops].map((id, index) => [id, index]),
);

/**
 * A type the battle selection does not list (a mercenary, or a table unit the owner's copy left out) has no
 * place there, so it falls back to the kill order: it ranks after every listed type, and the sort being
 * stable keeps such types in the order the engine returned them.
 */
function battleRank(unitId: string): number {
  return BATTLE_RANK.get(unitId) ?? BATTLE_RANK.size;
}

interface PoolRowsInput {
  /** The result on screen: its stacks are already in kill order, first to fall first. */
  result: StackResult;
  /** The unit types the march was computed from. */
  units: readonly UnitDef[];
  /**
   * The bonuses the march was computed under, so a pill's corner mark can say what they give its type
   * (`unitBonus`). The request's own totals and never the live setup's: the pills are drawn under a march
   * the run store already holds, and a form edited since must not restate them (the recap's "out of date"
   * line is what says the setup moved).
   */
  totals: BonusTotals;
  /**
   * Counts are being edited by hand, so a stack typed down to nothing **keeps its pill** — the pill is
   * the field the player is typing in (owner, 2026-09-21). It drops into the "Left out" row when the
   * mode is left, not between two keystrokes.
   */
  keepEmpty?: boolean;
  /** How the pills are ordered; the battle selection's own order unless the player asked for health. */
  order?: PillOrder;
}

/**
 * One block per housing pool (design plan §5.5): the pool's own figure, then the stacks it houses
 * as pills **in battle selection order** by default (`PillOrder`), or in kill order (the order the engine
 * returned them in, which is the order they fall) when the player orders them by health.
 *
 * Only what is marching (owner, 2026-09-13): a type the search or the player left out is not a
 * stack, so it does not take a stack's space. `leftOutOf` below gathers those into the small row
 * that sits under the pools.
 *
 * A pool with no stacks and no capacity is left out of the list rather than drawn empty.
 */
export function poolRows({
  result,
  units,
  totals,
  keepEmpty = false,
  order = 'battle',
}: PoolRowsInput): PoolRow[] {
  const byPool = new Map<Pool, PillEntry[]>();

  for (const stack of result.stacks) {
    if (stack.count <= 0 && !keepEmpty) continue;
    const unit = findUnit(stack.unitId, units);
    if (unit === undefined) continue;
    const entry: PillEntry = { unit, count: stack.count, bonus: unitBonus(unit, totals) };
    const list = byPool.get(stack.pool);
    if (list === undefined) byPool.set(stack.pool, [entry]);
    else list.push(entry);
  }

  const rows: PoolRow[] = [];
  for (const pool of POOL_ORDER) {
    const killOrder = byPool.get(pool) ?? [];
    const entries =
      order === 'health'
        ? killOrder
        : [...killOrder].sort((left, right) => battleRank(left.unit.id) - battleRank(right.unit.id));
    const usage = result.pools[pool];
    if (entries.length === 0 && usage.capacity <= 0 && usage.used <= 0) continue;
    rows.push({ pool, used: usage.used, capacity: usage.capacity, entries });
  }
  return rows;
}

/**
 * The Prime Arena's planned stacks as the March's pool blocks, so the match draws the army exactly as the
 * calculator does: the same pools in the same order, each pool's stacks in battle selection order. `used` is
 * what the plan spent and `capacity` the squad's housing; the arena has no authority pool.
 */
export function squadPoolRows(
  stacks: readonly { unit: UnitDef; count: number }[],
  spent: Partial<Record<Pool, number>>,
  housing: Partial<Record<Pool, number>>,
): PoolRow[] {
  const rows: PoolRow[] = [];
  for (const pool of POOL_ORDER) {
    const entries = stacks
      .filter((stack) => stack.unit.pool === pool && stack.count > 0)
      .map((stack): PillEntry => ({ unit: stack.unit, count: stack.count }))
      .sort((left, right) => battleRank(left.unit.id) - battleRank(right.unit.id));
    const used = spent[pool] ?? 0;
    const capacity = housing[pool] ?? 0;
    // A pool the fight has no use for draws nothing: the Prime Arena has no authority.
    if (entries.length === 0 && capacity <= 0 && used <= 0) continue;
    rows.push({ pool, used, capacity, entries });
  }
  return rows;
}

/** Why a type is not marching: the player took it out, or the sizer or the search dropped it. */
export type LeftOutReason = 'you' | 'search';

/** One type of the "Left out" row: what it is, and who left it out. */
export interface LeftOutUnit {
  unit: UnitDef;
  reason: LeftOutReason;
}

/**
 * The types that are *not* in this march: **every type the account can field** and did not march,
 * whether the solver dropped it or the player took it out. They are drawn under the pools as a small
 * row of outlined pills — TotalStack's "removed from formation" line, in our words — so nothing the
 * account fields ever disappears from the screen (design rule 13).
 *
 * `units` is the whole available army, because the request kept on the result is never narrowed: the
 * sizer is called with a filtered copy, so a type the player took out is still here to be put back.
 *
 * Putting one back is the same act either way (S-53), but the row still says *who* left it out, and
 * that is `leftOutByPlayer`: anything else missing from the result was the solver's own decision.
 */
export function leftOutOf(
  units: readonly UnitDef[],
  result: StackResult,
  leftOutByPlayer: readonly string[],
  /** As `poolRows`: while counts are being edited by hand, a stack at 0 is still one of the pills. */
  keepEmpty = false,
): LeftOutUnit[] {
  const marching = new Set(
    result.stacks.filter((stack) => keepEmpty || stack.count > 0).map((s) => s.unitId),
  );
  const byHand = new Set(leftOutByPlayer);
  const seen = new Set<string>();
  const out: LeftOutUnit[] = [];
  for (const unit of units) {
    if (marching.has(unit.id) || seen.has(unit.id)) continue;
    seen.add(unit.id);
    out.push({ unit, reason: byHand.has(unit.id) ? 'you' : 'search' });
  }
  return out.sort((a, b) => a.unit.tier - b.unit.tier || a.unit.name.localeCompare(b.unit.name));
}

/**
 * **The one line a March edit writes** (S-104; design rule 15 — nothing on screen without value, and rule 5 —
 * never say the same thing twice). The pills already say what is marching and the left-out row says what is
 * not; what neither can say is that the answer under them is *this* player's tweak and that it was computed
 * under the plan's own rules. That is the owner's whole complaint of 2026-09-19, so it is worth a line and
 * exactly a line.
 *
 * It is his own promise back to him: the types he put back are in, nothing else was pushed out, and his
 * hired stacks are worked out again from the floor the edit leaves — the most the troops shelter, and not
 * the count the stop was standing under them before it (S-107). A type that could not be fielded at all is
 * named rather than left to reappear in the left-out row without a word.
 */
export function resizeWords(resize: MarchResize, units: readonly UnitDef[]): string {
  // **Back on the stop** (Critical 03): an edit and its inverse land on the plan's own march, and nothing was
  // re-sized, so the line must not promise a re-size. The pills already say which types are in.
  if (resize.onStop) return "Back on the plan's march, count for count.";
  const name = (id: string): string => findUnit(id, units)?.name ?? id;
  // Two names read; three is a list nobody reads, so it becomes a count.
  const names = (ids: readonly string[]): string =>
    ids.length > 2 ? `${String(ids.length)} types` : ids.map(name).join(' and ');
  const what: string[] = [];
  if (resize.putBack.length > 0) what.push(`${names(resize.putBack)} put back`);
  if (resize.tookOut.length > 0) what.push(`${names(resize.tookOut)} left out`);
  const head = what.length === 0 ? 'Re-sized' : `Re-sized with ${what.join(' and ')}`;
  // **"Re-sized to what the troops shelter"** (S-107): the hired stacks are not carried over from the stop
  // any more, they are worked out again from the floor the edit leaves — which is the whole of the owner's
  // *"I'm left with a merc stack that's below what could be added with proper shielding"*. The sentence says
  // what the answer is, not only that it is safe.
  const rule = resize.inPlan
    ? '. Nothing else was pushed out, and your merc stacks are re-sized to what the troops shelter.'
    : '. Your merc stacks stay under the troops.';
  const missed =
    resize.unfielded.length > 0 ? ` ${names(resize.unfielded)} could not be fielded at all.` : '';
  // Said in its own words, because it is a different fact: not "it would not fit" but "there is none to
  // spend" — a stock too small to last every march this stop plays (S-107, `MarchWithin.hired`).
  const spent =
    resize.noStock.length > 0
      ? ` Your ${names(resize.noStock)} stock cannot last every march of this stop, so it could not be fielded.`
      : '';
  /**
   * **The one case a march does not fill the leadership pool** (S-117), which is two cases and they must not
   * read alike.
   *
   * A **win** — the fill deals at least the full pool's damage for no more silver and no more hired burnt —
   * asks the player to weigh nothing, so the line simply explains the gap they can see on the leadership
   * bar. A **trade** (change 3) spends damage they did not ask to spend on that press, at their own rates
   * (`CAMPAIGN.putBack`), so it is stated in full: what it cost and what it bought, in that order, because
   * the cost is the part they did not choose. Nothing is drawn on the ordinary edit, where the fill is 100
   * (rule 15).
   */
  const percent = (value: number): string => `${(Math.round(value * 10) / 10).toFixed(1)} %`;
  const traded = resize.traded;
  const dialled =
    resize.fill <= 0 || resize.fill >= 100
      ? ''
      : traded === undefined
        ? ` It fields ${String(resize.fill)} % of your leadership: the rest bought no damage and cost silver.`
        : ` It fields ${String(resize.fill)} % of your leadership, at your own rates: ${percent(
            -traded.damage,
          )} less damage for ${percent(traded.silver)} less silver and ${percent(
            traded.seconds,
          )} less training.`;
  return head + rule + missed + spent + dialled;
}

// ---- The counts to copy -------------------------------------------------------------------------
/** One stack as the march table and the unit sheet read it. */
export interface MarchStackRow {
  unit: UnitDef;
  stack: Stack;
  /** Place in the kill order, 1-based; `undefined` for a stack edited down to nothing. */
  position?: number;
  /** How many times this stack strikes before it falls (the journal's own counter). */
  hits: number;
  /** Damage this stack deals across the whole battle, summed from the journal. */
  damage: number;
  /**
   * That damage as a fraction of the biggest stack's, `0`–`1`. The kill-order column draws it as a
   * bar: total HP is nearly flat by construction (the sizer gives every stack the same ceiling), so
   * HP bars would all be the same length, while damage dealt varies by an order of magnitude.
   */
  damageShare: number;
  /** Units lost: the whole stack, since the model plays the battle to the end of the army. */
  lost: number;
  /** Gold to bring them back, this stack alone. */
  reviveGold: number;
  /** Silver and time to train them again, this stack alone. */
  retrainSilver: number;
  retrainSeconds: number;
  /** The stacking method deliberately puts this stack behind every troop stack. */
  fallsLast: boolean;
}

/** Every blow one stack lands in a journal: how many, and how much they came to. */
function strikesOf(summary: BattleSummary, unitId: string): { hits: number; damage: number } {
  let hits = 0;
  let damage = 0;
  for (const entry of summary.journals.enemyFirst.entries) {
    if (entry.actor !== 'army' || entry.unitId !== unitId) continue;
    hits += 1;
    damage += entry.damage;
  }
  return { hits, damage };
}

/** A stack the player edited down to zero: out of the battle, still on the list so it can come back. */
function zeroed(stack: Stack): Stack {
  return { ...stack, count: 0, totalHp: 0, damagePerHit: 0, featuresDamage: 0 };
}

/**
 * The stacks in kill order, with what the table and the sheet say about each one. Stacks edited to
 * zero keep a row at the end: their count is what puts them back.
 */
export function marchRows(
  request: StackRequest,
  generated: StackResult,
  shown: StackResult,
  summary: BattleSummary,
): MarchStackRow[] {
  const live = new Map(shown.stacks.map((stack) => [stack.unitId, stack]));
  const ordered = [
    ...shown.stacks,
    ...generated.stacks.filter((stack) => !live.has(stack.unitId)).map(zeroed),
  ];
  const mercenariesLast = request.options.method === 'ms';

  const rows: MarchStackRow[] = [];
  ordered.forEach((stack, index) => {
    const unit = findUnit(stack.unitId, request.units);
    if (unit === undefined) return;
    const group = unitGroupOf(unit);
    const retrain = retrainOne(unit, stack.count, request.recovery);
    rows.push({
      unit,
      stack,
      ...(live.has(stack.unitId) ? { position: index + 1 } : {}),
      ...strikesOf(summary, stack.unitId),
      damageShare: 0,
      lost: stack.count,
      reviveGold: Math.round(reviveOne(unit, stack.count, request.recovery).gold),
      retrainSilver: Math.round(retrain.silver),
      retrainSeconds: retrain.seconds,
      fallsLast: mercenariesLast && (group === 'mercenaries' || group === 'monsters'),
    });
  });

  const loudest = rows.reduce((most, row) => Math.max(most, row.damage), 0);
  return loudest <= 0 ? rows : rows.map((row) => ({ ...row, damageShare: row.damage / loudest }));
}

/** The counts as the game wants them typed back in: one line per stack, "ARC3 2310". */
export function countsText(rows: readonly MarchStackRow[]): string {
  return rows
    .filter((row) => row.stack.count > 0)
    .map((row) => `${row.unit.label} ${String(row.stack.count)}`)
    .join('\n');
}
