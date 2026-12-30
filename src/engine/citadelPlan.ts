/**
 * **The citadel planner** (B-99): up to three armies that are certain to win one citadel, or what is missing.
 *
 * An army is certain when it wins with either side striking first, at full strength and at 95 % of it. Damage
 * then counts for nothing: only what the dead cost to recover ranks armies. Survivors cost nothing, so a larger
 * army is often the cheaper one, and a part of a capacity is left empty whenever that is cheaper still.
 *
 * The search is a seeded late-acceptance climb over the counts, so one request always gets one answer. Every army it tries
 * is offered to the three picks, which is why no pick can be beaten on every cost by another: whatever beats one
 * on every cost would have taken its place.
 */
import type { Pool, UnitDef } from '../data/types';
import { citadelById, citadelMatchups, citadelUnit, fight, type FirstStrike, type Matchups } from './citadel';
import type { MarkerRates } from './rating';
import { chunks, retrainOne, reviveOne, unitFamily } from './recovery';
import {
  UNIT_FAMILIES,
  type BonusTotals,
  type Housing,
  type RecoveryCost,
  type RecoveryMode,
  type RecoverySettings,
  type UnitFamily,
} from './types';

export interface CitadelRequest {
  citadelId: string;
  /** The units the player may field, exclusions and tiers already applied. */
  units: UnitDef[];
  /** Units of higher tiers than the player's, read only to say a tier is what is missing. */
  nextTiers?: UnitDef[];
  /** Mercenary stock per unit id; absent = unlimited. */
  caps: Record<string, number>;
  housing: Housing;
  totals: BonusTotals;
  recovery: RecoverySettings;
  rates: MarkerRates;
  /**
   * Which independent search this is (B-99, `citadelPortfolio.ts`). Each seed walks its own way to armies the
   * others miss. `starts` are armies other searches found, as counts by unit id: the search then only improves
   * on them.
   */
  search?: { seed: number; starts?: Record<string, number>[] };
}

export type CitadelPick = 'best' | 'silver' | 'rare';

export interface CitadelArmy {
  picks: CitadelPick[];
  stacks: { unitId: string; count: number; lost: number }[];
  used: Housing;
  /** What recovering the dead costs, by the player's recovery settings. */
  cost: RecoveryCost;
  /** Mercenaries gone for good: one in ten of each stack's dead. */
  mercenariesLost: number;
  /** How many more times the stock can send this army; `null` when nothing limits it. */
  spareAttacks: number | null;
}

export type CitadelShortfall =
  | { type: 'noEngineers' }
  | { type: 'walls'; leadershipShort: number }
  /** Any one of these would win it; none, when nothing within reach would. */
  | { type: 'short'; leadership?: number; dominance?: number; tier?: number };

export type CitadelPlan =
  { kind: 'armies'; armies: CitadelArmy[] } | { kind: 'noArmy'; reason: CitadelShortfall };

/** The player's strength the win must hold at, besides his full one. */
const MARGIN = 0.95;
const FIGHTS: readonly { first: FirstStrike; strength: number }[] = [MARGIN, 1].flatMap((strength) => [
  { first: 'enemy' as const, strength },
  { first: 'army' as const, strength },
]);
const PICKS: readonly CitadelPick[] = ['best', 'silver', 'rare'];
const POOLS: readonly Pool[] = ['leadership', 'authority', 'dominance'];

/** How hard the search looks: the moves of one climb, and how many starts and rounds. */
interface Effort {
  moves: number;
  restarts: number;
}
const FULL: Effort = { moves: 6000, restarts: 6 };
const QUICK: Effort = { moves: 600, restarts: 2 };

interface Candidate {
  counts: number[];
  /** 0 when the army wins all four fights; otherwise how much of the citadel they leave standing. */
  unbeaten: number;
  lost: number[];
  cost: RecoveryCost;
  mercs: number;
  /** Capacity taken, all pools together: the smaller of two equal armies is preferred. */
  room: number;
}

// ---- What the dead cost ------------------------------------------------------------------------------

/** Percent of `was` saved by `is`; a cost that appears from nothing counts as a whole one. */
const savedPercent = (was: number, is: number): number =>
  was > 0 ? ((was - is) / was) * 100 : is > 0 ? -100 : 0;

/** The owner's rates applied to two bills: above 0 when `is` is the better one. */
function rating(was: Candidate, is: Candidate, rates: MarkerRates): number {
  return (
    savedPercent(was.cost.silver, is.cost.silver) / rates.silver +
    savedPercent(was.cost.gold, is.cost.gold) / rates.gold +
    savedPercent(was.mercs, is.mercs) / rates.hired +
    savedPercent(was.cost.dragonCoins, is.cost.dragonCoins) / rates.dragonCoins +
    savedPercent(was.cost.seconds, is.cost.seconds) / rates.seconds
  );
}

/** The figures each pick looks at first, smallest wins; the rating settles a draw. */
const FIRST_FIGURES: Record<CitadelPick, (army: Candidate) => number[]> = {
  best: () => [],
  silver: (army) => [army.cost.silver],
  rare: (army) => [army.mercs, army.cost.dragonCoins],
};

function better(pick: CitadelPick, was: Candidate, is: Candidate, rates: MarkerRates): boolean {
  if (was.unbeaten > 0 || is.unbeaten > 0) return is.unbeaten < was.unbeaten;
  const before = FIRST_FIGURES[pick](was);
  const after = FIRST_FIGURES[pick](is);
  for (let i = 0; i < before.length; i += 1) {
    const difference = (after[i] ?? 0) - (before[i] ?? 0);
    if (difference !== 0) return difference < 0;
  }
  const score = rating(was, is, rates);
  return score > 1e-9 || (score > -1e-9 && is.room < was.room);
}

// ---- The search --------------------------------------------------------------------------------------

/** A small seeded generator: the same request must give the same armies. */
function generator(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

interface Search {
  request: CitadelRequest;
  matchups: Matchups;
  /** Units that are not engineers, by index: the counts the search moves. */
  free: number[];
  /** The ways to break the walls, each as counts of the engineers and nothing else. */
  sieges: number[][];
  winners: Map<CitadelPick, Candidate>;
  random: () => number;
  climbs: number;
  seed: number;
}

const roomOf = (units: readonly UnitDef[], counts: readonly number[], pool: Pool): number =>
  units.reduce((sum, unit, i) => (unit.pool === pool ? sum + unit.cost * (counts[i] ?? 0) : sum), 0);

/** The most of unit `i` that its stock and its pool still allow beside the rest of `counts`. */
function most(search: Search, counts: readonly number[], i: number): number {
  const { units } = search.matchups;
  const unit = units[i];
  if (unit === undefined) return 0;
  const taken = roomOf(units, counts, unit.pool) - unit.cost * (counts[i] ?? 0);
  const space = Math.floor((search.request.housing[unit.pool] - taken) / unit.cost);
  return Math.max(0, Math.min(space, search.request.caps[unit.id] ?? Infinity));
}

function put(search: Search, counts: number[], i: number, count: number): void {
  counts[i] = Math.max(0, Math.min(Math.round(count), most(search, counts, i)));
}

/**
 * What the dead cost: `recoveryCosts(...).plan` without its bookkeeping, since this is asked for every army tried.
 * `planCitadel`'s tests hold the two to each other.
 */
function bill(
  search: Search,
  counts: readonly number[],
  lost: readonly number[],
  mode?: RecoveryMode,
): RecoveryCost {
  const asked = search.request.recovery;
  const recovery = mode === undefined ? asked : { ...asked, plan: { mode } };
  const { units } = search.matchups;
  // The selective plan revives every fielded stack at the top tier of each family it names (`recoveryCosts`).
  const families = new Set<UnitFamily>(recovery.plan.reviveFamilies ?? UNIT_FAMILIES);
  const allTiers = new Set<UnitFamily>(recovery.plan.reviveAllTiers ?? []);
  const topTier: Partial<Record<UnitFamily, number>> = {};
  if (recovery.plan.mode === 'selective') {
    for (let i = 0; i < units.length; i += 1) {
      const unit = units[i] as UnitDef;
      const family = unitFamily(unit);
      if ((counts[i] ?? 0) > 0 && families.has(family)) {
        topTier[family] = Math.max(topTier[family] ?? 0, unit.tier);
      }
    }
  }
  const priceOf = (unit: UnitDef): typeof reviveOne => {
    if (recovery.plan.mode !== 'selective') return recovery.plan.mode === 'revive' ? reviveOne : retrainOne;
    const family = unitFamily(unit);
    return allTiers.has(family) || topTier[family] === unit.tier ? reviveOne : retrainOne;
  };
  const total = { silver: 0, gold: 0, dragonCoins: 0, seconds: 0 };
  for (let i = 0; i < units.length; i += 1) {
    const dead = lost[i] ?? 0;
    if (dead <= 0) continue;
    const unit = units[i] as UnitDef;
    const one = priceOf(unit)(unit, dead, recovery);
    total.silver += one.silver;
    total.gold += one.gold;
    total.dragonCoins += one.dragonCoins;
    total.seconds += one.seconds;
  }
  return {
    silver: Math.round(total.silver),
    gold: Math.round(total.gold),
    dragonCoins: Math.round(total.dragonCoins),
    seconds: Math.round(total.seconds),
  };
}

/**
 * Plays an army and prices it. `beat` is the winning army a change has to improve on: the dead only add up from
 * one fight to the next, so a change is dropped as soon as it has lost a fight, or cost too much to be kept.
 */
function evaluate(
  search: Search,
  counts: number[],
  beat?: { army: Candidate; pick: CitadelPick; walking?: boolean },
): Candidate {
  const { matchups, request } = search;
  const { units } = matchups;
  const lost = new Array<number>(units.length).fill(0);
  let unbeaten = 0;
  let room = 0;
  for (let i = 0; i < units.length; i += 1) room += (units[i]?.cost ?? 0) * (counts[i] ?? 0);
  const candidate: Candidate = { counts, unbeaten: 0, lost, mercs: 0, room, cost: NOTHING };
  for (let f = 0; f < FIGHTS.length; f += 1) {
    const { first, strength } = FIGHTS[f] as (typeof FIGHTS)[number];
    const end = fight(matchups, counts, first, strength);
    unbeaten += end.unbeaten;
    if (beat && !end.won) break;
    for (let i = 0; i < units.length; i += 1) {
      const dead = (counts[i] ?? 0) - (end.stood[i] ?? 0);
      if (dead > (lost[i] ?? 0)) lost[i] = dead;
    }
    if (unbeaten > 0) continue;
    candidate.cost = bill(search, counts, lost);
    candidate.mercs = units.reduce(
      (sum, unit, i) => (unit.pool === 'authority' ? sum + chunks(lost[i] ?? 0) : sum),
      0,
    );
    if (beat && !beat.walking && f < FIGHTS.length - 1 && !wanted(search, candidate, beat)) {
      // Not worth finishing: it is returned as no improvement, and offered to nobody.
      candidate.unbeaten = Infinity;
      return candidate;
    }
  }
  candidate.unbeaten = unbeaten;
  if (unbeaten === 0) {
    for (const pick of PICKS) {
      const winner = search.winners.get(pick);
      if (winner === undefined || better(pick, winner, candidate, request.rates)) {
        search.winners.set(pick, candidate);
      }
    }
  }
  return candidate;
}

/** Whether a bill that can only grow still has a chance of taking a place. */
function wanted(search: Search, candidate: Candidate, beat: { army: Candidate; pick: CitadelPick }): boolean {
  const { rates } = search.request;
  if (better(beat.pick, beat.army, candidate, rates)) return true;
  return PICKS.some((pick) => {
    const winner = search.winners.get(pick);
    return winner === undefined || better(pick, winner, candidate, rates);
  });
}

const NOTHING: RecoveryCost = { silver: 0, gold: 0, dragonCoins: 0, seconds: 0 };

/** Units of `i` that kill the whole of squad `s` in one hit, with the margin. */
function killer(search: Search, i: number, s: number): number {
  const squad = search.matchups.squads[s];
  const each = (search.matchups.deals[i]?.[s] ?? 0) * MARGIN;
  if (squad === undefined || each <= 0) return 0;
  return Math.ceil((squad.count * squad.unit.health) / each);
}

const SCALES = [0.5, 0.75, 0.9, 0.97, 1.03, 1.1, 1.33, 2];
const STEPS = [-10, -1, 1, 10];
const ARMY_SCALES = [0.6, 0.8, 0.9, 0.95, 0.98, 1.02, 1.05, 1.15, 1.3];

function pickOne<T>(random: () => number, list: readonly T[]): T {
  return list[Math.floor(random() * list.length)] as T;
}

/** One change to an army. */
function change(search: Search, counts: number[]): void {
  const { random, free, sieges, matchups } = search;
  const kind = Math.floor(random() * 10);
  if (kind === 9 && sieges.length > 1) {
    const siege = pickOne(random, sieges);
    matchups.units.forEach((_unit, i) => {
      if (!free.includes(i)) put(search, counts, i, siege[i] ?? 0);
    });
    return;
  }
  if (free.length === 0) return;
  // The whole army, or one pool of it, a little bigger or smaller: single stacks cannot get there one at a time.
  if (random() < 0.08) {
    const by = pickOne(random, ARMY_SCALES);
    const only = random() < 0.5 ? undefined : pickOne(random, POOLS);
    for (const i of free) {
      if ((counts[i] ?? 0) > 0 && (only === undefined || matchups.units[i]?.pool === only)) {
        put(search, counts, i, (counts[i] ?? 0) * by);
      }
    }
    return;
  }
  const fielded = free.filter((i) => (counts[i] ?? 0) > 0);
  const i = kind < 3 && fielded.length > 0 ? pickOne(random, fielded) : pickOne(random, free);
  const count = counts[i] ?? 0;
  const squad = Math.floor(random() * matchups.squads.length);
  if (kind === 0) counts[i] = 0;
  else if (kind === 1) put(search, counts, i, count * pickOne(random, SCALES));
  else if (kind === 2) put(search, counts, i, count + pickOne(random, STEPS));
  else if (kind === 3) put(search, counts, i, killer(search, i, squad) * pickOne(random, [1, 1.02, 1.5, 3]));
  else if (kind === 4) put(search, counts, i, most(search, counts, i) * pickOne(random, [1, 0.5, 0.25, 0.1]));
  else if (kind === 5) {
    // Small enough that a squad's hit is partly wasted on it, so that the squad looks elsewhere.
    const held = (matchups.squads[squad]?.count ?? 0) * (matchups.takes[i]?.[squad] ?? 0);
    put(search, counts, i, Math.floor(held / (matchups.health[i] ?? 1)) - pickOne(random, [0, 1, 10]));
  } else if (kind === 6 && fielded.length > 0) {
    // Just ahead of, or just behind, another stack in the striking order.
    const other = pickOne(random, fielded);
    const even = ((counts[other] ?? 0) * (matchups.power[other] ?? 0)) / (matchups.power[i] ?? 1);
    put(search, counts, i, random() < 0.5 ? Math.floor(even) - 1 : Math.ceil(even) + 1);
  } else if (fielded.length > 0) {
    // Trade one stack for another: its room, or its place in the striking order.
    const from = pickOne(random, fielded);
    const freed = (matchups.units[from]?.cost ?? 0) * (counts[from] ?? 0);
    const strength = (matchups.power[from] ?? 0) * (counts[from] ?? 0);
    if (from === i) return;
    counts[from] = 0;
    if (random() < 0.5) put(search, counts, i, count + freed / (matchups.units[i]?.cost ?? 1));
    else put(search, counts, i, count + strength / (matchups.power[i] ?? 1));
  }
}

/** One change aimed at a stack that loses units: keep only what lives, or move its health somewhere else. */
function relieve(search: Search, counts: number[], lost: readonly number[], i: number): void {
  const { random, free, matchups } = search;
  const other = pickOne(random, free);
  const health = (unit: number): number => matchups.health[unit] ?? 1;
  const moved = (counts[i] ?? 0) * health(i);
  const kind = Math.floor(random() * 4);
  if (kind === 0) put(search, counts, i, (counts[i] ?? 0) - (lost[i] ?? 0));
  else if (kind === 1) put(search, counts, i, lost[i] ?? 0);
  else if (other === i) return;
  else if (kind === 2) {
    counts[i] = 0;
    put(search, counts, other, (counts[other] ?? 0) + moved / health(other));
  } else put(search, counts, other, (moved / health(other)) * pickOne(random, [0.5, 0.9, 1.05, 1.3]));
}

/** The recovery whose bill moves with every single death, where the others step every ten. */
const RETRAINED: RecoveryMode = 'retrain';

/** One figure a pick is climbing down: the costs as shares of `scale`'s, at the owner's rates. */
function height(search: Search, pick: CitadelPick, army: Candidate, scale: Candidate): number {
  if (army.unbeaten > 0) return 1e9 * (1 + army.unbeaten);
  const { rates } = search.request;
  const share = (value: number, of: number): number => value / Math.max(1, of);
  const rated =
    share(army.cost.silver, scale.cost.silver) / rates.silver +
    share(army.cost.gold, scale.cost.gold) / rates.gold +
    share(army.mercs, scale.mercs) / rates.hired +
    share(army.cost.dragonCoins, scale.cost.dragonCoins) / rates.dragonCoins +
    share(army.cost.seconds, scale.cost.seconds) / rates.seconds;
  const first = FIRST_FIGURES[pick](army);
  const lead = FIRST_FIGURES[pick](scale);
  return rated + first.reduce((sum, value, i) => sum + share(value, lead[i] ?? 1) * 100 * 0.1 ** i, 0);
}

/**
 * Late-acceptance climbing: a change is taken when it beats where the walk stands, or where it stood `MEMORY`
 * changes ago, so a walk can cross a ridge between two armies that each beat their neighbours.
 */
function climb(search: Search, start: number[], pick: CitadelPick, moves: number, smooth = false): void {
  const felt = (army: Candidate): Candidate =>
    smooth && army.unbeaten === 0 ? { ...army, cost: bill(search, army.counts, army.lost, RETRAINED) } : army;
  // A generator of its own: a climb added elsewhere must not move this one.
  search.climbs += 1;
  search.random = generator(20261229 + search.climbs + 1000 * search.seed);
  let standing = evaluate(search, start);
  const scale = felt(search.winners.get(pick) ?? standing);
  let level = height(search, pick, felt(standing), scale);
  // Climbs take turns at short and long memories: greedy ones settle, patient ones cross over.
  const size = MEMORIES[search.climbs % MEMORIES.length] as number;
  const memory = new Array<number>(size).fill(level);
  for (let move = 0; move < moves; move += 1) {
    const counts = [...standing.counts];
    const dying = search.random() < 0.2 ? search.free.filter((i) => (standing.lost[i] ?? 0) > 0) : [];
    if (dying.length > 0) relieve(search, counts, standing.lost, pickOne(search.random, dying));
    else {
      change(search, counts);
      if (search.random() < 0.35) change(search, counts);
    }
    if (counts.every((count, i) => count === standing.counts[i])) continue;
    // A walk that stands on a winner has no use for a loser: the first fight lost ends its trial.
    const beat = standing.unbeaten === 0 ? { army: standing, pick, walking: true } : undefined;
    const next = evaluate(search, counts, beat);
    const found = height(search, pick, felt(next), scale);
    if (found <= level || found <= (memory[move % size] ?? level)) {
      standing = next;
      level = found;
    }
    if (level < (memory[move % size] ?? Infinity)) memory[move % size] = level;
  }
}

/** How far back climbs remember where they stood, one length per climb in turn. */
const MEMORIES = [100, 800, 3000] as const;

/** An army to start from: `kinds` of the free units share each pool, those that hit this citadel hardest first. */
function spread(search: Search, kinds: number): number[] {
  const { matchups, free, sieges, request } = search;
  const counts = [...(sieges[0] ?? [])];
  const worth = (i: number): number =>
    matchups.squads.reduce((sum, _squad, s) => sum + (matchups.deals[i]?.[s] ?? 0), 0) /
    (matchups.units[i]?.cost ?? 1);
  for (const pool of POOLS) {
    const ranked = free
      .filter((i) => matchups.units[i]?.pool === pool)
      .sort((a, b) => worth(b) - worth(a))
      .slice(0, kinds);
    const space = request.housing[pool] - roomOf(matchups.units, counts, pool);
    for (const i of ranked) put(search, counts, i, space / ranked.length / (matchups.units[i]?.cost ?? 1));
  }
  return counts;
}

/** An army built to strike first: the cheapest unit that wipes each squad at once, the rest behind a wall. */
function counters(search: Search, growth: number): number[] {
  const { matchups, free, sieges } = search;
  const counts = [...(sieges[0] ?? [])];
  matchups.squads.forEach((_squad, s) => {
    const options = free
      .filter((i) => (counts[i] ?? 0) === 0)
      .map((i) => ({ i, need: killer(search, i, s) * growth }))
      .filter(({ i, need }) => need > 0 && need <= most(search, counts, i))
      .sort((a, b) => a.need * (matchups.units[a.i]?.cost ?? 1) - b.need * (matchups.units[b.i]?.cost ?? 1));
    const choice = options[0];
    if (choice !== undefined) put(search, counts, choice.i, choice.need);
  });
  return counts;
}

/** The counters, with what is left of one pool given to a single stack that takes the hits. */
function sponged(search: Search, i: number): number[] {
  const counts = counters(search, 1.05);
  put(search, counts, i, most(search, counts, i));
  return counts;
}

/** Every single change and every trade of one stack for another, on one pick's winner, until none helps. */
function polish(search: Search, pick: CitadelPick): void {
  const { free, matchups } = search;
  for (;;) {
    const from = search.winners.get(pick);
    if (from === undefined) return;
    const attempt = (edit: (counts: number[]) => void): void => {
      const standing = search.winners.get(pick) as Candidate;
      const counts = [...standing.counts];
      edit(counts);
      if (counts.some((count, i) => count !== standing.counts[i])) {
        evaluate(search, counts, { army: standing, pick });
      }
    };
    for (const i of free) {
      attempt((counts) => (counts[i] = 0));
      for (const scale of SCALES) attempt((counts) => put(search, counts, i, (counts[i] ?? 0) * scale));
      attempt((counts) => put(search, counts, i, most(search, counts, i)));
      matchups.squads.forEach((_squad, s) => {
        attempt((counts) => put(search, counts, i, killer(search, i, s)));
      });
      for (const other of free) {
        if (other === i || (from.counts[other] ?? 0) === 0) continue;
        attempt((counts) => {
          const freed = (matchups.units[other]?.cost ?? 0) * (counts[other] ?? 0);
          counts[other] = 0;
          put(search, counts, i, (counts[i] ?? 0) + freed / (matchups.units[i]?.cost ?? 1));
        });
      }
    }
    if (search.winners.get(pick) === from) return;
  }
}

/** One stack takes `part` of a pool to absorb the hits; every other type of that pool shares the rest. */
function crowded(search: Search, i: number, part: number): number[] {
  const { matchups, free, sieges, request } = search;
  const pool = (matchups.units[i] as UnitDef).pool;
  const counts = [...(sieges[0] ?? [])];
  const space = request.housing[pool] - roomOf(matchups.units, counts, pool);
  put(search, counts, i, (space * part) / (matchups.units[i]?.cost ?? 1));
  for (const kinds of POOLS) {
    const others = free.filter((o) => o !== i && matchups.units[o]?.pool === kinds);
    const left = request.housing[kinds] - roomOf(matchups.units, counts, kinds);
    for (const o of others) put(search, counts, o, left / others.length / (matchups.units[o]?.cost ?? 1));
  }
  return counts;
}

function run(search: Search, effort: Effort): void {
  const given = search.request.search?.starts;
  if (given !== undefined) {
    refine(search, given, effort);
    return;
  }
  // Every unit in turn takes the hits behind the counters: the climbs then start from very different armies.
  const sponges = search.free
    .flatMap((i) => [sponged(search, i), crowded(search, i, 0.25), crowded(search, i, 0.5)])
    .map((counts) => evaluate(search, counts))
    .filter((army) => army.unbeaten === 0)
    .sort((a, b) => -rating(a, b, search.request.rates));
  const starts = [
    spread(search, 2),
    spread(search, 4),
    spread(search, 8),
    spread(search, search.free.length),
    counters(search, 1),
    counters(search, 2),
    ...sponges.slice(0, effort.restarts).map((army) => army.counts),
  ];
  for (const start of starts) climb(search, start, 'best', effort.moves);
  // The Temple bills dead troops by the ten, which leaves a walk little to feel its way down: it walks the
  // retrain price as well, and every army is still judged on the player's own bill.
  if (search.request.recovery.plan.mode !== 'retrain') {
    for (const start of starts) climb(search, start, 'best', effort.moves, true);
  }
  if (!search.winners.has('best')) return;
  for (let round = 0; round < effort.restarts; round += 1) {
    for (const pick of PICKS) {
      // Each pick starts again from its own winner, and once from another's: they are often close.
      const from = round % 2 === 0 ? pick : pickOne(search.random, PICKS);
      climb(search, [...(search.winners.get(from)?.counts ?? [])], pick, effort.moves);
    }
  }
  for (const pick of PICKS) polish(search, pick);
}

// ---- The walls ---------------------------------------------------------------------------------------

/** The second round of a portfolio: the other searches' armies, climbed from and polished. */
function refine(search: Search, starts: readonly Record<string, number>[], effort: Effort): void {
  const { units } = search.matchups;
  for (const start of starts)
    evaluate(
      search,
      units.map((unit) => start[unit.id] ?? 0),
    );
  if (!search.winners.has('best')) return;
  for (let round = 0; round < effort.restarts; round += 1) {
    for (const pick of PICKS) {
      const from = [...(search.winners.get(pick)?.counts ?? [])];
      // A shake first: the same armies reach every seed, and each must leave them its own way.
      for (let shake = Math.floor(search.random() * 6); shake > 0; shake -= 1) change(search, from);
      climb(search, from, pick, effort.moves);
    }
  }
  for (const pick of PICKS) polish(search, pick);
}

/** Each engineer type's count that brings the walls down alone, with the margin. */
function wallNeeds(request: CitadelRequest, matchups: Matchups): { i: number; need: number }[] {
  const citadel = citadelById(request.citadelId);
  const health = citadel.walls.count * citadelUnit(citadel.walls.unit).health;
  return matchups.siege.flatMap((each, i) =>
    each > 0 ? [{ i, need: Math.ceil(health / (each * MARGIN) - 1e-9) }] : [],
  );
}

/** The siege parties the capacity and stock allow: one engineer type alone, or all of them from the best down. */
function siegeParties(request: CitadelRequest, matchups: Matchups): number[][] {
  const { units } = matchups;
  const none = (): number[] => units.map(() => 0);
  const fits = (i: number, count: number): boolean => {
    const unit = units[i] as UnitDef;
    return count * unit.cost <= request.housing[unit.pool] && count <= (request.caps[unit.id] ?? Infinity);
  };
  const needs = wallNeeds(request, matchups);
  const alone = needs
    .filter(({ i, need }) => fits(i, need))
    .sort((a, b) => a.need * (units[a.i]?.cost ?? 0) - b.need * (units[b.i]?.cost ?? 0))
    .map(({ i, need }) => {
      const counts = none();
      counts[i] = need;
      return counts;
    });
  if (alone.length > 0) return alone;

  const citadel = citadelById(request.citadelId);
  let left = citadel.walls.count * citadelUnit(citadel.walls.unit).health;
  const counts = none();
  const space = { ...request.housing };
  const ranked = [...needs].sort(
    (a, b) => a.need * (units[a.i]?.cost ?? 0) - b.need * (units[b.i]?.cost ?? 0),
  );
  for (const { i } of ranked) {
    const unit = units[i] as UnitDef;
    const each = (matchups.siege[i] ?? 0) * MARGIN;
    const count = Math.min(
      Math.ceil(left / each - 1e-9),
      Math.floor(space[unit.pool] / unit.cost),
      request.caps[unit.id] ?? Infinity,
    );
    if (count <= 0) continue;
    counts[i] = count;
    space[unit.pool] -= count * unit.cost;
    left -= count * each;
    if (left <= 0) return [counts];
  }
  return [];
}

// ---- Planning ----------------------------------------------------------------------------------------

/** The winners of one search, or why there is no army to search for. */
function solve(request: CitadelRequest, effort: Effort): Search | CitadelShortfall {
  const usable = request.units.filter((unit) => (request.caps[unit.id] ?? Infinity) > 0);
  const matchups = citadelMatchups(request.citadelId, usable, request.totals);
  const needs = wallNeeds(request, matchups);
  if (needs.length === 0) return { type: 'noEngineers' };
  const sieges = siegeParties(request, matchups);
  if (sieges.length === 0) {
    const cheapest = Math.min(...needs.map(({ i, need }) => need * (usable[i]?.cost ?? 0)));
    return { type: 'walls', leadershipShort: Math.max(1, cheapest - request.housing.leadership) };
  }
  const search: Search = {
    request,
    matchups,
    free: usable.flatMap((_unit, i) => ((matchups.siege[i] ?? 0) > 0 ? [] : [i])),
    sieges,
    winners: new Map(),
    random: generator(20261229 + (request.search?.seed ?? 0)),
    climbs: 0,
    seed: request.search?.seed ?? 0,
  };
  run(search, effort);
  return search;
}

const wins = (request: CitadelRequest): boolean => {
  const found = solve(request, QUICK);
  return !('type' in found) && found.winners.size > 0;
};

/** Two figures of precision, rounded up: "about how much". */
function roundedUp(amount: number): number {
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(amount)) - 1);
  return Math.ceil(amount / unit) * unit;
}

const GROWTHS = [1.25, 1.6, 2, 3, 4, 6, 10, 20];

/** How much more of a pool wins it, or `undefined` when even twenty times as much does not. */
function poolShort(request: CitadelRequest, pool: 'leadership' | 'dominance'): number | undefined {
  const has = request.housing[pool];
  const base = has > 0 ? has : Math.max(100, request.housing.leadership / 20);
  const grown = (size: number): CitadelRequest => ({
    ...request,
    housing: { ...request.housing, [pool]: size },
  });
  let lost = has;
  for (const growth of GROWTHS) {
    let won = Math.ceil(base * growth);
    if (!wins(grown(won))) {
      lost = won;
      continue;
    }
    for (let step = 0; step < 4; step += 1) {
      const middle = Math.ceil((lost + won) / 2);
      if (wins(grown(middle))) won = middle;
      else lost = middle;
    }
    return roundedUp(won - has);
  }
  return undefined;
}

/** The lowest tier above the player's that would win it with what he has. */
function tierShort(request: CitadelRequest): number | undefined {
  const next = request.nextTiers ?? [];
  const tiers = [...new Set(next.map((unit) => unit.tier))].sort((a, b) => a - b);
  return tiers.find((tier) =>
    wins({ ...request, units: [...request.units, ...next.filter((unit) => unit.tier <= tier)] }),
  );
}

function shortfall(request: CitadelRequest): CitadelShortfall {
  const leadership = poolShort(request, 'leadership');
  const dominance = request.units.some((unit) => unit.pool === 'dominance')
    ? poolShort(request, 'dominance')
    : undefined;
  const tier = tierShort(request);
  return {
    type: 'short',
    ...(leadership === undefined ? {} : { leadership }),
    ...(dominance === undefined ? {} : { dominance }),
    ...(tier === undefined ? {} : { tier }),
  };
}

function armyOf(search: Search, winner: Candidate, picks: CitadelPick[]): CitadelArmy {
  const { units } = search.matchups;
  const { caps } = search.request;
  const stacks = units.flatMap((unit, i) => {
    const count = winner.counts[i] ?? 0;
    return count > 0 ? [{ unitId: unit.id, count, lost: winner.lost[i] ?? 0 }] : [];
  });
  const spares = stacks.flatMap(({ unitId, count, lost }) => {
    const stock = caps[unitId];
    const unit = units.find((candidate) => candidate.id === unitId);
    return stock === undefined || unit?.pool !== 'authority' || lost === 0
      ? []
      : [Math.floor((stock - count) / chunks(lost))];
  });
  return {
    picks,
    stacks,
    used: {
      leadership: roomOf(units, winner.counts, 'leadership'),
      authority: roomOf(units, winner.counts, 'authority'),
      dominance: roomOf(units, winner.counts, 'dominance'),
    },
    cost: winner.cost,
    mercenariesLost: winner.mercs,
    spareAttacks: spares.length > 0 ? Math.min(...spares) : null,
  };
}

/** Picks that pay the same for the same are one choice. */
const billOf = (army: Candidate): string =>
  [army.cost.silver, army.cost.gold, army.cost.dragonCoins, army.cost.seconds, army.mercs].join('/');

export function planCitadel(request: CitadelRequest): CitadelPlan {
  const found = solve(request, FULL);
  if ('type' in found) {
    return { kind: 'noArmy', reason: found };
  }
  if (found.winners.size === 0) return { kind: 'noArmy', reason: shortfall(request) };
  const offered = new Map<string, { winner: Candidate; picks: CitadelPick[] }>();
  for (const pick of PICKS) {
    const winner = found.winners.get(pick) as Candidate;
    const entry = offered.get(billOf(winner));
    if (entry === undefined) offered.set(billOf(winner), { winner, picks: [pick] });
    else entry.picks.push(pick);
  }
  return {
    kind: 'armies',
    armies: [...offered.values()].map(({ winner, picks }) => armyOf(found, winner, picks)),
  };
}

/** An offered army as the search ranks them. */
const ranked = (army: CitadelArmy): Candidate => ({
  counts: [],
  lost: [],
  unbeaten: 0,
  cost: army.cost,
  mercs: army.mercenariesLost,
  room: POOLS.reduce((sum, pool) => sum + army.used[pool], 0),
});

/** Several searches' answers to one request: for each pick, the best army any of them offers for it. */
export function mergeCitadelPlans(plans: readonly CitadelPlan[], rates: MarkerRates): CitadelPlan {
  const all = plans.flatMap((plan) => (plan.kind === 'armies' ? plan.armies : []));
  const offered = new Map<string, CitadelArmy>();
  for (const pick of PICKS) {
    let winner: CitadelArmy | undefined;
    for (const army of all) {
      if (winner === undefined || better(pick, ranked(winner), ranked(army), rates)) winner = army;
    }
    if (winner === undefined) break;
    const key = billOf(ranked(winner));
    const entry = offered.get(key);
    if (entry === undefined) offered.set(key, { ...winner, picks: [pick] });
    else entry.picks.push(pick);
  }
  if (offered.size > 0) return { kind: 'armies', armies: [...offered.values()] };
  return plans[0] ?? { kind: 'noArmy', reason: { type: 'noEngineers' } };
}
