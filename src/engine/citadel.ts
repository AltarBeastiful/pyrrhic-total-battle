/**
 * **The citadel fight** (B-99). One pure walk of an army against a citadel, as three captured TotalStack fights
 * show it:
 *
 * 1. **Siege**: the engineers hit the walls first, at `strength × (1 + bonuses + fortifications) × 20`. The walls
 *    never strike back, and an army that does not destroy them loses.
 * 2. **Battle**: the two sides alternate. The strongest surviving enemy squad that has not struck this round goes
 *    next, and so does the player's strongest stack; each strikes once a round, engineers included. When one side
 *    has nobody left to strike, the other finishes the round.
 * 3. A striker hits the stack it would take the most health from (its bonuses count, and nothing past the stack's
 *    remaining health does); at a tie, the stack that would hit it hardest back.
 * 4. Wounds stay: kills are the accumulated damage divided by one unit's health.
 *
 * Damage is `count × strength × (1 + bonuses + matchup)`. Luck (double damage, two squads) never happens here.
 */
import { citadels } from '../data';
import type { Citadel, CitadelType, CitadelUnit, Race, UnitDef } from '../data/types';
import { matchupBonus } from './bonuses';
import { healthPercent, strengthPercent } from './units';
import type { BonusTotals } from './types';

export interface CitadelStack {
  unit: UnitDef;
  count: number;
}

export type FirstStrike = 'enemy' | 'army';

export interface CitadelHit {
  /** 0 for the siege, then 1, 2, … */
  round: number;
  actor: 'army' | 'enemy';
  /** Unit id of the striker: a player unit for `army`, a citadel unit for `enemy`. */
  attacker: string;
  target: string;
  /** Units the striker stood at. */
  count: number;
  damage: number;
  kills: number;
  /** Units left in the target after the hit. */
  left: number;
}

export interface CitadelFight {
  won: boolean;
  hits: CitadelHit[];
  /** Units of the player's that died, by unit id; a stack with no loss is absent. */
  dead: Record<string, number>;
  /** Walls still standing after the siege. */
  wallsLeft: number;
  /** Enemy units still standing, by citadel unit id. */
  enemyLeft: Record<string, number>;
}

export interface ReplayOptions {
  totals: BonusTotals;
  first: FirstStrike;
  /** The player's strength as a fraction: 0.95 to check the win still holds with 5 % less. */
  strength?: number;
}

const RACE_TYPE: Record<Race, Exclude<CitadelType, 'fortifications'>> = {
  beast: 'beasts',
  elemental: 'elementals',
  dragon: 'dragons',
  giant: 'giants',
};

const unitTable = new Map(citadels.units.map((unit) => [unit.id, unit]));

export function citadelById(id: string): Citadel {
  const citadel = citadels.citadels.find((entry) => entry.id === id);
  if (citadel === undefined) throw new Error(`unknown citadel ${id}`);
  return citadel;
}

export function citadelUnit(id: string): CitadelUnit {
  const unit = unitTable.get(id);
  if (unit === undefined) throw new Error(`unknown citadel unit ${id}`);
  return unit;
}

/** Whether a unit can break walls. */
export const isSiegeUnit = (unit: UnitDef): boolean => citadels.siege.fortifications[unit.id] !== undefined;

/** The strength bonus of a player unit, events left out: they never count in a citadel. */
const bonusPercent = (unit: UnitDef, totals: BonusTotals): number =>
  strengthPercent(unit, totals) - totals.eventStrength;

/** Damage of `count` engineers on the walls; 0 for a unit that cannot break them. */
function siegeDamage(unit: UnitDef, count: number, totals: BonusTotals): number {
  const against = citadels.siege.fortifications[unit.id];
  if (against === undefined) return 0;
  const percent = 100 + bonusPercent(unit, totals) + against;
  return ((count * unit.strength * percent) / 100) * citadels.siege.multiplier;
}

function playerDamage(unit: UnitDef, target: CitadelUnit, totals: BonusTotals): number {
  let percent = 100 + bonusPercent(unit, totals);
  for (const type of target.types) {
    if (type === 'fortifications') continue;
    percent += (unit.strengthAgainst[type] ?? 0) + matchupBonus(totals.matchup, unit.category, type);
  }
  return (unit.strength * percent) / 100;
}

function enemyDamage(squad: CitadelUnit, target: UnitDef): number {
  let percent = 100;
  const types = [
    target.category,
    target.race === undefined ? undefined : RACE_TYPE[target.race],
    target.group === 'engineers' ? ('engineers' as const) : undefined,
  ];
  for (const type of types) {
    if (type !== undefined) percent += squad.strengthAgainst[type] ?? 0;
  }
  return (squad.strength * percent) / 100;
}

/**
 * A citadel against a set of unit types, with every per-unit figure worked out once: the fight itself is then only
 * arithmetic on counts, which is what lets the planner play hundreds of thousands of them.
 */
export interface Matchups {
  citadel: Citadel;
  units: readonly UnitDef[];
  squads: readonly { unit: CitadelUnit; count: number }[];
  /** Per unit: health of one, its strength (what orders the strikes) and what one does to the walls. */
  health: number[];
  power: number[];
  siege: number[];
  /** `[unit][squad]`: damage of one unit on the squad, and of one of the squad on the unit. */
  deals: number[][];
  takes: number[][];
  /** The same figures laid flat, and the arrays a fight works in: one fight at a time, none allocated. */
  scratch: Scratch;
}

interface Scratch {
  deals: Float64Array;
  takes: Float64Array;
  health: Float64Array;
  power: Float64Array;
  squadHealth: Float64Array;
  squadStrength: Float64Array;
  wound: Float64Array;
  stood: Float64Array;
  enemy: Float64Array;
  enemyWound: Float64Array;
  acted: Uint8Array;
  enemyActed: Uint8Array;
  fielded: Int32Array;
}

export function citadelMatchups(citadelId: string, units: readonly UnitDef[], totals: BonusTotals): Matchups {
  const citadel = citadelById(citadelId);
  const squads = citadel.squads.map((squad) => ({ unit: citadelUnit(squad.unit), count: squad.count }));
  const health = units.map((unit) => Math.round((unit.health * (100 + healthPercent(unit, totals))) / 100));
  const power = units.map((unit) => (unit.strength * (100 + bonusPercent(unit, totals))) / 100);
  const deals = units.map((unit) => squads.map((squad) => playerDamage(unit, squad.unit, totals)));
  const takes = units.map((unit) => squads.map((squad) => enemyDamage(squad.unit, unit)));
  const n = units.length;
  const m = squads.length;
  return {
    citadel,
    units,
    squads,
    health,
    power,
    siege: units.map((unit) => siegeDamage(unit, 1, totals)),
    deals,
    takes,
    scratch: {
      deals: Float64Array.from(deals.flat()),
      takes: Float64Array.from(takes.flat()),
      health: Float64Array.from(health),
      power: Float64Array.from(power),
      squadHealth: Float64Array.from(squads, (squad) => squad.unit.health),
      squadStrength: Float64Array.from(squads, (squad) => squad.unit.strength),
      wound: new Float64Array(n),
      stood: new Float64Array(n),
      enemy: new Float64Array(m),
      enemyWound: new Float64Array(m),
      acted: new Uint8Array(n),
      enemyActed: new Uint8Array(m),
      fielded: new Int32Array(n),
    },
  };
}

/** Where a fight ended: the units and enemies left standing. */
export interface FightEnd {
  won: boolean;
  wallsLeft: number;
  /** Units left, by the index of `Matchups.units`, and enemy units left, by squad: read before the next fight. */
  stood: ArrayLike<number>;
  enemy: ArrayLike<number>;
  /** The health the enemy and walls still hold, as a fraction of what they held: 0 on a win. */
  unbeaten: number;
}

/** Room for the last bit of a sum of fractions. */
const EPSILON = 1e-6;

type OnHit = (hit: CitadelHit) => void;

/** One walk of the fight: `counts` of `matchups.units`, in the same order. */
export function fight(
  matchups: Matchups,
  counts: readonly number[],
  first: FirstStrike,
  strength: number,
  onHit?: OnHit,
): FightEnd {
  const { units, squads, citadel } = matchups;
  const { deals, takes, health, power, squadHealth, squadStrength } = matchups.scratch;
  const { wound, stood, enemy, enemyWound, acted, enemyActed, fielded } = matchups.scratch;
  const n = units.length;
  const m = squads.length;
  // Most of an army's types are not fielded: the walk only visits those that are.
  let size = 0;
  for (let i = 0; i < n; i += 1) {
    const count = counts[i] ?? 0;
    stood[i] = count;
    wound[i] = 0;
    if (count > 0) fielded[size++] = i;
  }
  for (let s = 0; s < m; s += 1) {
    enemy[s] = squads[s]!.count;
    enemyWound[s] = 0;
  }

  // ---- Siege ------------------------------------------------------------------------------------------
  const wallUnit = citadelUnit(citadel.walls.unit);
  let walls = citadel.walls.count;
  let wallWound = 0;
  const engineers: number[] = [];
  for (let f = 0; f < size; f += 1) {
    const i = fielded[f]!;
    if ((matchups.siege[i] ?? 0) > 0) engineers.push(i);
  }
  if (engineers.length > 1) {
    engineers.sort((a, b) => stood[b]! * matchups.siege[b]! - stood[a]! * matchups.siege[a]!);
  }
  for (const i of engineers) {
    if (walls <= 0) break;
    const landed = Math.min(
      (stood[i] ?? 0) * (matchups.siege[i] ?? 0) * strength,
      walls * wallUnit.health - wallWound,
    );
    const total = wallWound + landed;
    const kills = Math.min(walls, Math.floor((total + EPSILON) / wallUnit.health));
    walls -= kills;
    wallWound = Math.max(0, total - kills * wallUnit.health);
    onHit?.({
      round: 0,
      actor: 'army',
      attacker: units[i]?.id ?? '',
      target: wallUnit.id,
      count: stood[i] ?? 0,
      damage: Math.round(landed),
      kills,
      left: walls,
    });
  }

  // ---- Battle -----------------------------------------------------------------------------------------
  let armyAlive = size;
  let enemyAlive = m;
  for (let round = 1; walls <= 0 && armyAlive > 0 && enemyAlive > 0; round += 1) {
    acted.fill(0);
    enemyActed.fill(0);
    let turn = first;
    while (armyAlive > 0 && enemyAlive > 0) {
      // Who is next on each side: the strongest still standing that has not struck this round.
      let s = -1;
      let best = -1;
      for (let t = 0; t < m; t += 1) {
        const value = enemy[t]! * squadStrength[t]!;
        if (value > best && enemyActed[t] === 0 && enemy[t]! > 0) {
          s = t;
          best = value;
        }
      }
      let i = -1;
      best = -1;
      for (let f = 0; f < size; f += 1) {
        const t = fielded[f]!;
        const value = stood[t]! * power[t]!;
        if (value > best && acted[t] === 0 && stood[t]! > 0) {
          i = t;
          best = value;
        }
      }
      if (s >= 0 && (turn === 'enemy' || i < 0)) {
        enemyActed[s] = 1;
        turn = 'army';
        const count = enemy[s]!;
        // The stack this squad takes the most health from; of equals, the one that hits it hardest.
        let target = -1;
        let most = -1;
        let back = -1;
        for (let f = 0; f < size; f += 1) {
          const t = fielded[f]!;
          const left = stood[t]!;
          if (left <= 0) continue;
          const potential = count * takes[t * m + s]!;
          const room = left * health[t]! - wound[t]!;
          const dealt = potential < room ? potential : room;
          if (dealt < most) continue;
          const threat = left * deals[t * m + s]!;
          if (dealt === most && threat <= back) continue;
          target = t;
          most = dealt;
          back = threat;
        }
        if (target < 0) break;
        const hp = health[target]!;
        const total = wound[target]! + most;
        const kills = Math.min(stood[target]!, Math.floor((total + EPSILON) / hp));
        stood[target] = stood[target]! - kills;
        wound[target] = Math.max(0, total - kills * hp);
        if (stood[target]! <= 0) armyAlive -= 1;
        onHit?.({
          round,
          actor: 'enemy',
          attacker: squads[s]!.unit.id,
          target: units[target]!.id,
          count,
          damage: Math.round(most),
          kills,
          left: stood[target]!,
        });
      } else if (i >= 0) {
        acted[i] = 1;
        turn = 'enemy';
        const count = stood[i]!;
        let target = -1;
        let most = -1;
        let back = -1;
        for (let t = 0; t < m; t += 1) {
          const left = enemy[t]!;
          if (left <= 0) continue;
          const potential = count * deals[i * m + t]! * strength;
          const room = left * squadHealth[t]! - enemyWound[t]!;
          const dealt = potential < room ? potential : room;
          if (dealt < most) continue;
          const threat = left * takes[i * m + t]!;
          if (dealt === most && threat <= back) continue;
          target = t;
          most = dealt;
          back = threat;
        }
        if (target < 0) break;
        const hp = squadHealth[target]!;
        const total = enemyWound[target]! + most;
        const kills = Math.min(enemy[target]!, Math.floor((total + EPSILON) / hp));
        enemy[target] = enemy[target]! - kills;
        enemyWound[target] = Math.max(0, total - kills * hp);
        if (enemy[target]! <= 0) enemyAlive -= 1;
        onHit?.({
          round,
          actor: 'army',
          attacker: units[i]!.id,
          target: squads[target]!.unit.id,
          count,
          damage: Math.round(most),
          kills,
          left: enemy[target]!,
        });
      } else {
        break;
      }
    }
  }

  const won = walls <= 0 && enemyAlive === 0;
  let held = walls * wallUnit.health - wallWound;
  let holds = citadel.walls.count * wallUnit.health;
  for (let s = 0; s < m; s += 1) {
    const hp = squads[s]?.unit.health ?? 0;
    held += (enemy[s] ?? 0) * hp - (enemyWound[s] ?? 0);
    holds += (squads[s]?.count ?? 0) * hp;
  }
  return { won, wallsLeft: walls, stood, enemy, unbeaten: won ? 0 : Math.max(held / holds, EPSILON) };
}

export function replayCitadel(
  citadelId: string,
  army: readonly CitadelStack[],
  { totals, first, strength = 1 }: ReplayOptions,
): CitadelFight {
  const matchups = citadelMatchups(
    citadelId,
    army.map((stack) => stack.unit),
    totals,
  );
  const hits: CitadelHit[] = [];
  const end = fight(
    matchups,
    army.map((stack) => stack.count),
    first,
    strength,
    (hit) => hits.push(hit),
  );
  const dead: Record<string, number> = {};
  army.forEach(({ unit, count }, i) => {
    const stood = end.stood[i] ?? 0;
    if (count > stood) dead[unit.id] = count - stood;
  });
  return {
    won: end.won,
    hits,
    dead,
    wallsLeft: end.wallsLeft,
    enemyLeft: Object.fromEntries(matchups.squads.map((squad, s) => [squad.unit.id, end.enemy[s] ?? 0])),
  };
}
