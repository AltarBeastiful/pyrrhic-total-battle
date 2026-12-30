/**
 * The battle kernel (AssemblyScript roadmap, step 1): one march's battle and bill, bit-identical to the
 * TypeScript engine, which stays the reference.
 *
 * Ported line for line from:
 *  - `marchResult` / `marchOf` (`src/engine/plan.ts`): the stacks in table order, fielded when count > 0, sorted
 *    by total HP descending with the kill-order rank breaking a tie (a stable sort);
 *  - `hitDamage` (`src/engine/units.ts`): `round((count × strength × (100 + sp + sa)) / 100)`;
 *  - `attackOrder`, `walkBattle`, `journalDamage`, `scoreOf` (`src/engine/battle.ts`);
 *  - `retrainOne`, `reviveOne`, `recoveryCosts(...).plan` (`src/engine/recovery.ts`), summed in kill order;
 *  - `marchBill`'s hired burn (`src/engine/retype.ts`) and `rate` (`src/engine/rating.ts`).
 *
 * The table layout is documented in `src/kernel/layout.ts` and mirrored in `./layout.ts`. Nothing allocates
 * per battle: `setTable` reserves every scratch array once.
 */
import {
  FAMILIES,
  H_ENEMY_SQUADS,
  H_HOUSING_AUTHORITY,
  H_HOUSING_DOMINANCE,
  H_HOUSING_LEADERSHIP,
  H_MODE,
  H_RATE_DRAGON_COINS,
  H_RATE_GOLD,
  H_RATE_HIRED,
  H_RATE_SECONDS,
  H_RATE_SILVER,
  H_TEMPLE_DIVISOR,
  H_TYPES,
  HEADER_SIZE,
  R_AUTHORITY_USED,
  R_AVG_DAMAGE,
  R_DAMAGE_PER_DRAGON_COIN,
  R_DAMAGE_PER_GOLD,
  R_DAMAGE_PER_SILVER,
  R_DOMINANCE_USED,
  R_DRAGON_COINS,
  R_GOLD,
  R_HIRED,
  R_LEADERSHIP_USED,
  R_MAX_DAMAGE,
  R_MIN_DAMAGE,
  R_SECONDS,
  R_SILVER,
  R_STACK_COUNT,
  RECORD_SIZE,
  T_BASE_STRENGTH,
  T_BRACKET,
  T_COST,
  T_FAMILY,
  T_FAMILY_REVIVED,
  T_ELITE_RANK,
  T_ORDER,
  T_SIZER_RANK,
  T_HAS_TRAINING,
  T_HP,
  T_POOL,
  T_RANK,
  T_REDUCTION,
  T_REVIVAL_GOLD,
  T_SPEED,
  T_STR,
  T_TIER,
  T_TRAINING_DRAGON_COINS,
  T_TRAINING_SECONDS,
  T_TRAINING_SILVER,
  TYPE_STRIDE,
} from './layout';

export {
  H_ENEMY_SQUADS,
  H_HOUSING_AUTHORITY,
  H_HOUSING_DOMINANCE,
  H_HOUSING_LEADERSHIP,
  H_MODE,
  H_RATE_DRAGON_COINS,
  H_RATE_GOLD,
  H_RATE_HIRED,
  H_RATE_SECONDS,
  H_RATE_SILVER,
  H_TEMPLE_DIVISOR,
  H_TYPES,
  HEADER_SIZE,
  R_AUTHORITY_USED,
  R_AVG_DAMAGE,
  R_DAMAGE_PER_DRAGON_COIN,
  R_DAMAGE_PER_GOLD,
  R_DAMAGE_PER_SILVER,
  R_DOMINANCE_USED,
  R_DRAGON_COINS,
  R_GOLD,
  R_HIRED,
  R_LEADERSHIP_USED,
  R_MAX_DAMAGE,
  R_MIN_DAMAGE,
  R_SECONDS,
  R_SILVER,
  R_STACK_COUNT,
  RECORD_SIZE,
  T_BASE_STRENGTH,
  T_BRACKET,
  T_COST,
  T_FAMILY,
  T_FAMILY_REVIVED,
  T_ELITE_RANK,
  T_ORDER,
  T_SIZER_RANK,
  T_HAS_TRAINING,
  T_HP,
  T_POOL,
  T_RANK,
  T_REDUCTION,
  T_REVIVAL_GOLD,
  T_SPEED,
  T_STR,
  T_TIER,
  T_TRAINING_DRAGON_COINS,
  T_TRAINING_SECONDS,
  T_TRAINING_SILVER,
  TYPE_STRIDE,
};

// ---- state -----------------------------------------------------------------------------------------------
let table: usize = 0;
let types: i32 = 0;
let enemySquads: i32 = 0;
let mode: i32 = 0;
let templeDivisor: f64 = 1;

// Scratch, one slot per type (a march fields at most one stack a type), reserved by `setTable`.
let stackType: usize = 0; // i32: type index of the k-th stack, kill order once sorted
let stackCount: usize = 0; // f64: its count
let stackHp: usize = 0; // f64: total HP
let stackDamage: usize = 0; // f64: damage of one hit
let stackBase: usize = 0; // f64: count × strengthPerUnit (attack order)
let attackers: usize = 0; // i32: stack indices in attack order
let dead: usize = 0; // u8
let acted: usize = 0; // u8
let topTier: usize = 0; // f64 × FAMILIES
let cursor: i32 = 0;

/** Bump allocation in linear memory (the JS side reserves the table, counts and records with it). */
export function alloc(bytes: usize): usize {
  return heap.alloc(bytes);
}

@inline function header(slot: i32): f64 {
  return load<f64>(table + ((<usize>slot) << 3));
}

@inline function cell(type: i32, slot: i32): f64 {
  return load<f64>(table + ((<usize>(HEADER_SIZE + type * TYPE_STRIDE + slot)) << 3));
}

@inline function i32At(base: usize, i: i32): i32 {
  return load<i32>(base + ((<usize>i) << 2));
}

@inline function f64At(base: usize, i: i32): f64 {
  return load<f64>(base + ((<usize>i) << 3));
}

/** JavaScript's `Math.round`: nearest integer, a tie toward +∞. */
@inline function jsRound(x: f64): f64 {
  const up = Math.ceil(x);
  return up - 0.5 > x ? up - 1.0 : up;
}

/** `chunks(count)` (`recovery.ts`): ceil(count / 10). */
@inline function chunks(count: f64): f64 {
  return Math.ceil(count / 10.0);
}

/** Point the kernel at a packed table (layout: `src/kernel/layout.ts`) and reserve its scratch. */
export function setTable(ptr: usize): void {
  table = ptr;
  types = <i32>header(H_TYPES);
  enemySquads = <i32>header(H_ENEMY_SQUADS);
  mode = <i32>header(H_MODE);
  templeDivisor = header(H_TEMPLE_DIVISOR);
  pcLen = 0;
  pcNext = 0;
  const n = <usize>max(types, 1);
  stackType = heap.alloc(n << 2);
  stackCount = heap.alloc(n << 3);
  stackHp = heap.alloc(n << 3);
  stackDamage = heap.alloc(n << 3);
  stackBase = heap.alloc(n << 3);
  attackers = heap.alloc(n << 2);
  dead = heap.alloc(n);
  acted = heap.alloc(n);
  topTier = heap.alloc(<usize>FAMILIES << 3);
  if (isDefined(KILL_CHECK)) {
    kcType = heap.alloc(n << 2);
    kcCount = heap.alloc(n << 3);
    kcHp = heap.alloc(n << 3);
  }
}

// ---- the battle ------------------------------------------------------------------------------------------

/** `walkBattle`'s `attack()`: the next stack in attack order alive and not yet acted this round. */
function attack(k: i32): f64 {
  while (cursor < k) {
    const index = i32At(attackers, cursor);
    if (load<u8>(dead + <usize>index) == 0 && load<u8>(acted + <usize>index) == 0) {
      store<u8>(acted + <usize>index, 1);
      return f64At(stackDamage, index);
    }
    cursor += 1;
  }
  return 0.0;
}

/** `journalDamage`: the army lines of one orientation, summed in journal order. */
function journalDamage(k: i32, armyFirst: bool): f64 {
  if (k <= 0 || enemySquads <= 0) return 0.0;
  memory.fill(dead, 0, <usize>k);
  memory.fill(acted, 0, <usize>k);
  cursor = 0;
  let total: f64 = 0.0;
  if (armyFirst) total += attack(k);
  let killed = 0;
  while (killed < k) {
    for (let e = 0; e < enemySquads && killed < k; e += 1) {
      store<u8>(dead + <usize>killed, 1);
      killed += 1;
      if (e < enemySquads - 1 && killed < k) total += attack(k);
    }
    // End-of-round sweep: everyone still alive who has not struck this round, in attack order.
    for (let j = 0; j < k; j += 1) {
      const index = i32At(attackers, j);
      if (load<u8>(dead + <usize>index) == 0 && load<u8>(acted + <usize>index) == 0) {
        total += f64At(stackDamage, index);
      }
    }
    memory.fill(acted, 0, <usize>k);
    cursor = 0;
  }
  return total;
}

/** `reviveOne(...).gold`: ceil(((count − chunks) × revival.gold) / templeDivisor). */
@inline function reviveGold(type: i32, count: f64): f64 {
  return Math.ceil(((count - chunks(count)) * cell(type, T_REVIVAL_GOLD)) / templeDivisor);
}

/** What `recoveryOf` bills: the march's recovery, silver, gold, dragon coins and queue seconds, rounded. */
let bSilver: f64 = 0.0;
let bGold: f64 = 0.0;
let bDragonCoins: f64 = 0.0;
let bSeconds: f64 = 0.0;

/** The recovery bill of the `k` stacks in `stackType`/`stackCount`, kill order, under the plan's mode (`recoveryCosts`); into `bSilver` and its three. */
function recoveryOf(k: i32): void {
  if (isDefined(CENSUS) && cRecPrev != 0) {
    for (let s = 0; s < k; s += 1) {
      const type = i32At(stackType, s);
      cRecStacks += 1.0;
      if (cRecSeen && f64At(cRecPrev, type) == f64At(stackCount, s)) cRecSame += 1.0;
    }
    for (let t = 0; t < types; t += 1) store<f64>(cRecPrev + ((<usize>t) << 3), -1.0);
    for (let s = 0; s < k; s += 1) store<f64>(cRecPrev + ((<usize>i32At(stackType, s)) << 3), f64At(stackCount, s));
    cRecSeen = true;
  }
  // Recovery, the plan's mode, summed stack by stack in kill order (`recoveryCosts`).
  if (mode == 2) {
    for (let f = 0; f < FAMILIES; f += 1) store<f64>(topTier + ((<usize>f) << 3), -Infinity);
    for (let s = 0; s < k; s += 1) {
      const type = i32At(stackType, s);
      if (cell(type, T_FAMILY_REVIVED) == 0) continue;
      const slot = topTier + ((<usize>(<i32>cell(type, T_FAMILY))) << 3);
      const tier = cell(type, T_TIER);
      if (tier > load<f64>(slot)) store<f64>(slot, tier);
    }
  }
  let silver: f64 = 0.0;
  let gold: f64 = 0.0;
  let dragonCoins: f64 = 0.0;
  let seconds: f64 = 0.0;
  for (let s = 0; s < k; s += 1) {
    const type = i32At(stackType, s);
    const count = f64At(stackCount, s);
    const pool = <i32>cell(type, T_POOL);
    const trained = cell(type, T_HAS_TRAINING) != 0;
    let revive = mode == 1;
    if (mode == 2) {
      revive =
        cell(type, T_FAMILY_REVIVED) == 2 ||
        (cell(type, T_FAMILY_REVIVED) != 0 &&
        load<f64>(topTier + ((<usize>(<i32>cell(type, T_FAMILY))) << 3)) == cell(type, T_TIER));
    }
    if (revive) {
      // `reviveOne`
      const c = chunks(count);
      silver += trained ? c * cell(type, T_TRAINING_SILVER) * cell(type, T_REDUCTION) : 0.0;
      gold += reviveGold(type, count);
      dragonCoins += pool == 2 ? c * cell(type, T_TRAINING_DRAGON_COINS) : 0.0;
      seconds += trained ? (c * cell(type, T_TRAINING_SECONDS)) / cell(type, T_SPEED) : 0.0;
    } else {
      // `retrainOne`
      const billed = count;
      // Without a training block silver, coins and queue are nought, and `x + 0` is `x`.
      if (trained) {
        silver += billed * cell(type, T_TRAINING_SILVER) * cell(type, T_REDUCTION);
        dragonCoins += billed * cell(type, T_TRAINING_DRAGON_COINS);
        seconds += (billed * cell(type, T_TRAINING_SECONDS)) / cell(type, T_SPEED);
      }
      gold += pool == 1 ? reviveGold(type, count) : 0.0;
    }
  }
  silver = jsRound(silver);
  gold = jsRound(gold);
  dragonCoins = jsRound(dragonCoins);
  seconds = jsRound(seconds);
  bSilver = silver;
  bGold = gold;
  bDragonCoins = dragonCoins;
  bSeconds = seconds;
}

/** One battle: counts at `countsPtr` (f64 × types), a record at `outPtr` (f64 × RECORD_SIZE). */
export function battle(countsPtr: usize, outPtr: usize): void {
  // Fielded stacks, table order (`marchResult`'s `picked`).
  let k = 0;
  let hired: f64 = 0.0;
  for (let t = 0; t < types; t += 1) {
    const count = f64At(countsPtr, t);
    // `marchBill`: chunks of every authority type's count, table order, fielded or not.
    if (<i32>cell(t, T_POOL) == 1) hired += chunks(count);
    if (count > 0) {
      store<i32>(stackType + ((<usize>k) << 2), t);
      store<f64>(stackCount + ((<usize>k) << 3), count);
      store<f64>(stackHp + ((<usize>k) << 3), count * cell(t, T_HP));
      k += 1;
    }
  }

  // Kill order: total HP descending, rank ascending on a tie; stable (insertion sort).
  for (let i = 1; i < k; i += 1) {
    const type = i32At(stackType, i);
    const count = f64At(stackCount, i);
    const hp = f64At(stackHp, i);
    const rank = cell(type, T_RANK);
    let j = i - 1;
    while (j >= 0) {
      const prevHp = f64At(stackHp, j);
      const prevRank = cell(i32At(stackType, j), T_RANK);
      if (!(hp > prevHp || (hp == prevHp && prevRank > rank))) break;
      store<i32>(stackType + ((<usize>(j + 1)) << 2), i32At(stackType, j));
      store<f64>(stackCount + ((<usize>(j + 1)) << 3), f64At(stackCount, j));
      store<f64>(stackHp + ((<usize>(j + 1)) << 3), prevHp);
      j -= 1;
    }
    store<i32>(stackType + ((<usize>(j + 1)) << 2), type);
    store<f64>(stackCount + ((<usize>(j + 1)) << 3), count);
    store<f64>(stackHp + ((<usize>(j + 1)) << 3), hp);
  }

  // Per-hit damage (`hitDamage`) and attack base, pool usage, in kill order.
  let leadership: f64 = 0.0;
  let authority: f64 = 0.0;
  let dominance: f64 = 0.0;
  for (let s = 0; s < k; s += 1) {
    const type = i32At(stackType, s);
    const count = f64At(stackCount, s);
    const scale = count * cell(type, T_BASE_STRENGTH);
    store<f64>(stackDamage + ((<usize>s) << 3), jsRound((scale * cell(type, T_BRACKET)) / 100.0));
    store<f64>(stackBase + ((<usize>s) << 3), count * cell(type, T_STR));
    const pool = <i32>cell(type, T_POOL);
    const used = count * cell(type, T_COST);
    if (pool == 0) leadership += used;
    else if (pool == 1) authority += used;
    else dominance += used;
  }

  // Attack order: base damage descending, kill order on a tie; stable (insertion sort).
  for (let i = 0; i < k; i += 1) {
    const base = f64At(stackBase, i);
    let j = i - 1;
    while (j >= 0 && f64At(stackBase, i32At(attackers, j)) < base) {
      store<i32>(attackers + ((<usize>(j + 1)) << 2), i32At(attackers, j));
      j -= 1;
    }
    store<i32>(attackers + ((<usize>(j + 1)) << 2), i);
  }

  const minimum = journalDamage(k, false);
  const maximum = journalDamage(k, true);

  recoveryOf(k);
  const silver = bSilver;
  const gold = bGold;
  const dragonCoins = bDragonCoins;
  const seconds = bSeconds;

  // `scoreOf`
  const average = jsRound((minimum + maximum) / 2.0);
  store<f64>(outPtr + ((<usize>R_MIN_DAMAGE) << 3), minimum);
  store<f64>(outPtr + ((<usize>R_SILVER) << 3), silver);
  store<f64>(outPtr + ((<usize>R_GOLD) << 3), gold);
  store<f64>(outPtr + ((<usize>R_HIRED) << 3), hired);
  store<f64>(outPtr + ((<usize>R_DRAGON_COINS) << 3), dragonCoins);
  store<f64>(outPtr + ((<usize>R_SECONDS) << 3), seconds);
  store<f64>(outPtr + ((<usize>R_MAX_DAMAGE) << 3), jsRound(maximum));
  store<f64>(outPtr + ((<usize>R_AVG_DAMAGE) << 3), average);
  store<f64>(outPtr + ((<usize>R_LEADERSHIP_USED) << 3), leadership);
  store<f64>(outPtr + ((<usize>R_AUTHORITY_USED) << 3), authority);
  store<f64>(outPtr + ((<usize>R_DOMINANCE_USED) << 3), dominance);
  store<f64>(outPtr + ((<usize>R_DAMAGE_PER_SILVER) << 3), silver > 0 ? average / silver : 0.0);
  store<f64>(outPtr + ((<usize>R_DAMAGE_PER_GOLD) << 3), gold > 0 ? average / gold : 0.0);
  store<f64>(outPtr + ((<usize>R_DAMAGE_PER_DRAGON_COIN) << 3), dragonCoins > 0 ? average / dragonCoins : 0.0);
  store<f64>(outPtr + ((<usize>R_STACK_COUNT) << 3), <f64>k);
}

/** `n` battles: counts `types` f64 apart from `countsPtr`, records `RECORD_SIZE` f64 apart from `outPtr`. */
export function battleMany(n: i32, countsPtr: usize, outPtr: usize): void {
  const countsStride = (<usize>types) << 3;
  const recordStride = (<usize>RECORD_SIZE) << 3;
  for (let i = 0; i < n; i += 1) {
    battle(countsPtr + <usize>i * countsStride, outPtr + <usize>i * recordStride);
  }
}

// ---- the plan's hot path (AssemblyScript roadmap, step 2) -------------------------------------------------

/**
 * `marchOf` (`src/engine/plan.ts`) on `n` stacks given **in the caller's order** — row index at `rowsPtr` (i32),
 * count at `countsPtr` (f64) — against `enemy` squads. The stacks with a count above 0 are sorted the way
 * `marchOf` sorts them (total HP descending, the rank breaking a tie, stable over the caller's order), so a tie
 * the rank does not break falls exactly where it falls in the engine. Writes, from `outPtr` (f64):
 * 0 `round(enemy-first damage)`, 1 `round(hired share of it)`, 2 the silver, 3 the gold, 4 the chunks of
 * mercenaries lost, 5 the army lines of that journal — the bill `retrainOne` makes under the search's recovery:
 * temple divisor `searchTemple`, and each row's training cost reduction from `setSearchReduction` (none —
 * `SEARCH_RECOVERY`'s — until one is set). A training speed reaches none of these figures: it only divides
 * the queue, which the march does not report.
 */
export function march(n: i32, rowsPtr: usize, countsPtr: usize, enemy: i32, searchTemple: f64, outPtr: usize): void {
  const k = killOrder(n, rowsPtr, countsPtr);
  attackOrderOf(k);
  // `buildJournal(built, enemyStacks, false)`: the army lines, their sum and the authority stacks' share of it.
  let total: f64 = 0.0;
  let hired: f64 = 0.0;
  let hits: f64 = 0.0;
  if (k > 0 && enemy > 0) {
    memory.fill(dead, 0, <usize>k);
    memory.fill(acted, 0, <usize>k);
    cursor = 0;
    let killed = 0;
    while (killed < k) {
      for (let e = 0; e < enemy && killed < k; e += 1) {
        store<u8>(dead + <usize>killed, 1);
        killed += 1;
        if (e < enemy - 1 && killed < k) {
          const index = nextAttacker(k);
          if (index >= 0) {
            const d = f64At(stackDamage, index);
            total += d;
            hits += 1.0;
            if (<i32>cell(i32At(stackType, index), T_POOL) == 1) hired += d;
          }
        }
      }
      for (let j = 0; j < k; j += 1) {
        const index = i32At(attackers, j);
        if (load<u8>(dead + <usize>index) == 0 && load<u8>(acted + <usize>index) == 0) {
          const d = f64At(stackDamage, index);
          total += d;
          hits += 1.0;
          if (<i32>cell(i32At(stackType, index), T_POOL) == 1) hired += d;
        }
      }
      memory.fill(acted, 0, <usize>k);
      cursor = 0;
    }
  }
  // The bill, stack by stack in kill order: `retrainOne(unit, count, SEARCH_RECOVERY)` — except a dominance
  // monster the setup revives, which pays what `reviveOne` charges (owner, 2026-10-24).
  if (mode == 2) {
    for (let f = 0; f < FAMILIES; f += 1) store<f64>(topTier + ((<usize>f) << 3), -Infinity);
    for (let s = 0; s < k; s += 1) {
      const type = i32At(stackType, s);
      if (cell(type, T_FAMILY_REVIVED) == 0) continue;
      const slot = topTier + ((<usize>(<i32>cell(type, T_FAMILY))) << 3);
      const tier = cell(type, T_TIER);
      if (tier > load<f64>(slot)) store<f64>(slot, tier);
    }
  }
  let silver: f64 = 0.0;
  let gold: f64 = 0.0;
  let mercLost: f64 = 0.0;
  for (let s = 0; s < k; s += 1) {
    const type = i32At(stackType, s);
    const count = f64At(stackCount, s);
    const pool = <i32>cell(type, T_POOL);
    let revived = false;
    if (pool == 2) {
      revived = mode == 1;
      if (mode == 2) {
        revived =
          cell(type, T_FAMILY_REVIVED) == 2 ||
          (cell(type, T_FAMILY_REVIVED) != 0 &&
          load<f64>(topTier + ((<usize>(<i32>cell(type, T_FAMILY))) << 3)) == cell(type, T_TIER));
      }
    }
    // `cost.silver = billed × training.silver × reduction`, the reduction `1 − percent / 100` of the search's
    // recovery (`1 − 0 / 100` under `SEARCH_RECOVERY`); 0 without training. A revived monster is billed the
    // tenth the Temple cannot bring back; the Temple's gold is a price the payload prints, not one the search ranks.
    const billed = revived ? chunks(count) : count;
    const reduction: f64 = searchReduction == 0 ? 1.0 : f64At(searchReduction, type);
    silver += cell(type, T_HAS_TRAINING) != 0 ? billed * cell(type, T_TRAINING_SILVER) * reduction : 0.0;
    if (pool != 0) {
      gold +=
        pool == 1 ? Math.ceil(((count - chunks(count)) * cell(type, T_REVIVAL_GOLD)) / searchTemple) : 0.0;
      if (pool == 1) mercLost += chunks(count);
    }
  }
  store<f64>(outPtr, jsRound(total));
  store<f64>(outPtr + 8, jsRound(hired));
  store<f64>(outPtr + 16, silver);
  store<f64>(outPtr + 24, gold);
  store<f64>(outPtr + 32, mercLost);
  store<f64>(outPtr + 40, hits);
}

/**
 * The search recovery's training cost reduction, one f64 a row (`1 − trainingCostReduction[group] / 100`, as
 * `retrainOne` computes it), that `march` bills its silver with; 0 for none (`SEARCH_RECOVERY`, every row 1).
 * The request's own reductions are the table's (`T_REDUCTION`, `bill`): this is the yardstick the search
 * prices a march at, which the engine may set apart from the account's.
 */
let searchReduction: usize = 0;
export function setSearchReduction(ptr: usize): void {
  searchReduction = ptr;
}

/**
 * `recoveryCosts(stacks, units, request.recovery).plan` (`src/engine/recovery.ts`) on `n` stacks given in the
 * caller's order (rows at `rowsPtr`, counts at `countsPtr`; a count of 0 is left out, as `priceMarch` leaves
 * it out), summed **in that order**, each total rounded. Writes silver, gold, dragon coins, seconds from
 * `outPtr`.
 */
export function bill(n: i32, rowsPtr: usize, countsPtr: usize, outPtr: usize): void {
  let k = 0;
  for (let i = 0; i < n; i += 1) {
    const count = f64At(countsPtr, i);
    if (!(count > 0)) continue;
    store<i32>(stackType + ((<usize>k) << 2), i32At(rowsPtr, i));
    store<f64>(stackCount + ((<usize>k) << 3), count);
    k += 1;
  }
  recoveryBill(k, outPtr);
}

/** The stacks of `rowsPtr`/`countsPtr` with a count above 0, into `stackType`/`stackCount`/`stackHp`, kill order. */
function killOrder(n: i32, rowsPtr: usize, countsPtr: usize): i32 {
  return killOrderBy(n, rowsPtr, countsPtr, T_RANK);
}

/** Per-hit damage (`hitDamage`) and attack base of the `k` kill-ordered stacks, then the attack order. */
function attackOrderOf(k: i32): void {
  for (let s = 0; s < k; s += 1) {
    const type = i32At(stackType, s);
    const count = f64At(stackCount, s);
    const scale = count * cell(type, T_BASE_STRENGTH);
    store<f64>(stackDamage + ((<usize>s) << 3), jsRound((scale * cell(type, T_BRACKET)) / 100.0));
    store<f64>(stackBase + ((<usize>s) << 3), count * cell(type, T_STR));
  }
  for (let i = 0; i < k; i += 1) {
    const base = f64At(stackBase, i);
    let j = i - 1;
    while (j >= 0 && f64At(stackBase, i32At(attackers, j)) < base) {
      store<i32>(attackers + ((<usize>(j + 1)) << 2), i32At(attackers, j));
      j -= 1;
    }
    store<i32>(attackers + ((<usize>(j + 1)) << 2), i);
  }
}

/** `walkBattle`'s `attack()`, answering the stack index that strikes (−1 when none is left this round). */
function nextAttacker(k: i32): i32 {
  while (cursor < k) {
    const index = i32At(attackers, cursor);
    if (load<u8>(dead + <usize>index) == 0 && load<u8>(acted + <usize>index) == 0) {
      store<u8>(acted + <usize>index, 1);
      return index;
    }
    cursor += 1;
  }
  return -1;
}

/** The plan's recovery bill over the `k` stacks in `stackType`/`stackCount`, in that order (`recoveryCosts`). */
function recoveryBill(k: i32, outPtr: usize): void {
  if (mode == 2) {
    for (let f = 0; f < FAMILIES; f += 1) store<f64>(topTier + ((<usize>f) << 3), -Infinity);
    for (let s = 0; s < k; s += 1) {
      const type = i32At(stackType, s);
      if (cell(type, T_FAMILY_REVIVED) == 0) continue;
      const slot = topTier + ((<usize>(<i32>cell(type, T_FAMILY))) << 3);
      const tier = cell(type, T_TIER);
      if (tier > load<f64>(slot)) store<f64>(slot, tier);
    }
  }
  let silver: f64 = 0.0;
  let gold: f64 = 0.0;
  let dragonCoins: f64 = 0.0;
  let seconds: f64 = 0.0;
  for (let s = 0; s < k; s += 1) {
    const type = i32At(stackType, s);
    const count = f64At(stackCount, s);
    const pool = <i32>cell(type, T_POOL);
    const trained = cell(type, T_HAS_TRAINING) != 0;
    let revive = mode == 1;
    if (mode == 2) {
      revive =
        cell(type, T_FAMILY_REVIVED) == 2 ||
        (cell(type, T_FAMILY_REVIVED) != 0 &&
        load<f64>(topTier + ((<usize>(<i32>cell(type, T_FAMILY))) << 3)) == cell(type, T_TIER));
    }
    if (revive) {
      const c = chunks(count);
      silver += trained ? c * cell(type, T_TRAINING_SILVER) * cell(type, T_REDUCTION) : 0.0;
      gold += reviveGold(type, count);
      dragonCoins += pool == 2 ? c * cell(type, T_TRAINING_DRAGON_COINS) : 0.0;
      seconds += trained ? (c * cell(type, T_TRAINING_SECONDS)) / cell(type, T_SPEED) : 0.0;
    } else {
      const billed = count;
      if (trained) {
        silver += billed * cell(type, T_TRAINING_SILVER) * cell(type, T_REDUCTION);
        dragonCoins += billed * cell(type, T_TRAINING_DRAGON_COINS);
        seconds += (billed * cell(type, T_TRAINING_SECONDS)) / cell(type, T_SPEED);
      }
      gold += pool == 1 ? reviveGold(type, count) : 0.0;
    }
  }
  store<f64>(outPtr, jsRound(silver));
  store<f64>(outPtr + 8, jsRound(gold));
  store<f64>(outPtr + 16, jsRound(dragonCoins));
  store<f64>(outPtr + 24, jsRound(seconds));
}

// ---- the sizer's census (W20 C0, experiment 203) ----------------------------------------------------------
//
// Profile build only: `isDefined(CENSUS)` folds every line below away in the release wasm. Counts what the sizer
// does per plan — calls by method, the bisection's steps, the relaxed walk — and logs one 64-bit hash per
// `sizePool` input, per `sizeStacks` input and result, per relaxed-walk input, so the experiment can count distinct inputs (hits = calls −
// distinct). The logs are reserved by `sizerShapeScratch` (a later grow would detach the caller's views).

const CENSUS_LOGS: i32 = 7; // pool 0, 1, 2 inputs, results, relax start states, whole-call inputs, relax-walk inputs
const CENSUS_LOG: i32 = 1 << 17; // hashes a log holds; a call past it is counted but not logged
// scalar counters: 0..2 shape calls by method (elite, ms, msRelaxed), 3 shape calls with prefixAll,
// 4..6 sizePool calls by pool, 7..9 bisection steps by pool, 10..12 fixed-point breaks by pool,
// 13..15 ceiling shortcuts by pool, 16 relax calls, 17 attempts, 18 sizerScore calls (all but the opening),
// 19 relax calls whose first attempt picks nothing, 20 relax calls whose first attempt does not improve,
// 21 accepted attempts, 22 relax calls that accepted none, 23 sizeStacks results, 24 sizePool calls on 0 slots,
// 25 troop-pool cache hits
const CENSUS_COUNTERS: i32 = 26;
let cnt: usize = 0; // f64 × CENSUS_COUNTERS
let cLogs: usize = 0; // u64 × CENSUS_LOG × 5: pool 0, 1, 2 inputs, sizeStacks results, relax start states
let cLogLen: usize = 0; // i32 × 5
let cPool: i32 = -1; // the pool `sizePool` is sizing for `sizeStacks`, −1 outside it

@inline function bump(i: i32): void {
  if (isDefined(CENSUS) && cnt != 0) store<f64>(cnt + ((<usize>i) << 3), load<f64>(cnt + ((<usize>i) << 3)) + 1.0);
}

function censusReserve(): void {
  if (!isDefined(CENSUS) || cnt != 0) return;
  cnt = heap.alloc(<usize>CENSUS_COUNTERS << 3);
  memory.fill(cnt, 0, <usize>CENSUS_COUNTERS << 3);
  cLogs = heap.alloc((<usize>CENSUS_LOG * <usize>CENSUS_LOGS) << 3);
  cLogLen = heap.alloc(<usize>CENSUS_LOGS << 2);
  memory.fill(cLogLen, 0, <usize>CENSUS_LOGS << 2);
}

@inline function mix(h: u64, bits: u64): u64 {
  return (h ^ bits) * 0x100000001b3;
}

function censusLog(log: i32, h: u64): void {
  if (!isDefined(CENSUS) || cnt == 0) return;
  const at = cLogLen + ((<usize>log) << 2);
  const len = load<i32>(at);
  if (len >= CENSUS_LOG) return;
  store<u64>(cLogs + ((<usize>log * <usize>CENSUS_LOG + <usize>len) << 3), h);
  store<i32>(at, len + 1);
}

/** **Test only** (profile build): zero the sizer's counters and logs. */
export function sizerCensusReset(): i32 {
  if (!isDefined(CENSUS) || cnt == 0) return 0;
  memory.fill(cnt, 0, <usize>CENSUS_COUNTERS << 3);
  memory.fill(cLogLen, 0, <usize>CENSUS_LOGS << 2);
  return 1;
}

/** **Test only** (profile build): `[counters…]` at `outPtr`; answers the log base (u64 × CENSUS_LOG × 5), 0 if none. */
export function sizerCensus(outPtr: usize): usize {
  if (!isDefined(CENSUS) || cnt == 0) return 0;
  memory.copy(outPtr, cnt, <usize>CENSUS_COUNTERS << 3);
  memory.copy(outPtr + (<usize>CENSUS_COUNTERS << 3), cLogLen, <usize>CENSUS_LOGS << 2);
  return cLogs;
}

// ---- the sizer's pool (`sizePool`, `src/engine/stacker.ts`) --------------------------------------------------

/**
 * `sizePool(slots, capacity, { ceiling })` on `n` slots in rank order — HP, cost and cap at `hpPtr`, `costPtr`,
 * `capPtr` (f64) — with `ceiling` NaN for none and `spread` the engine's `RANK_SPREAD`. Writes each slot's count
 * at `countsPtr` (f64) and answers `capacity − rest`. Needs no table. The binary search's `usedBy(countsAt(h))`
 * is summed slot by slot in the engine's order, without the array.
 */
export function sizePool(
  n: i32,
  hpPtr: usize,
  costPtr: usize,
  capPtr: usize,
  capacity: f64,
  ceiling: f64,
  spread: f64,
  countsPtr: usize,
): f64 {
  const hasCeiling = !isNaN(ceiling);
  let maxHp: f64 = -Infinity;
  for (let i = 0; i < n; i += 1) maxHp = max(maxHp, f64At(hpPtr, i));
  let low: f64 = 0;
  let high: f64 = hasCeiling ? ceiling : (capacity + 1) * max(maxHp, 1.0);
  if (hasCeiling && usedAt(n, hpPtr, costPtr, capPtr, ceiling, spread) <= capacity) {
    low = ceiling;
    if (isDefined(CENSUS) && cPool >= 0) bump(13 + cPool);
  } else {
    for (let step = 0; step < 200; step += 1) {
      if (isDefined(CENSUS) && cPool >= 0) bump(7 + cPool);
      const mid = (low + high) / 2;
      const wasLow = low;
      const wasHigh = high;
      if (usedAt(n, hpPtr, costPtr, capPtr, mid, spread) <= capacity) low = mid;
      else high = mid;
      // A step that leaves both bounds bit for bit where they were is a fixed point — the next step reads
      // the same two numbers — so the other steps of the engine's 200 would change nothing (step 5).
      if (
        reinterpret<u64>(low) == reinterpret<u64>(wasLow) &&
        reinterpret<u64>(high) == reinterpret<u64>(wasHigh)
      ) {
        if (isDefined(CENSUS) && cPool >= 0) bump(10 + cPool);
        break;
      }
    }
  }
  const delta = spread * low;
  let used: f64 = 0;
  for (let i = 0; i < n; i += 1) {
    const count = unitsFor(f64At(hpPtr, i), f64At(costPtr, i), f64At(capPtr, i), low - <f64>i * delta);
    store<f64>(countsPtr + ((<usize>i) << 3), count);
    used = used + count * f64At(costPtr, i);
  }
  let rest = capacity - used;
  let changed = true;
  while (changed && rest > 0) {
    changed = false;
    for (let i = 0; i < n; i += 1) {
      const hp = f64At(hpPtr, i);
      if (hp <= 0) continue;
      const cost = f64At(costPtr, i);
      const next = f64At(countsPtr, i) + 1;
      if (cost > rest || next > f64At(capPtr, i)) continue;
      if (hasCeiling && next * hp > ceiling) continue;
      store<f64>(countsPtr + ((<usize>i) << 3), next);
      rest -= cost;
      changed = true;
    }
  }
  return capacity - rest;
}

/** `unitsForTarget`. */
@inline function unitsFor(hp: f64, cost: f64, cap: f64, target: f64): f64 {
  if (hp <= 0 || cost <= 0) return 0;
  return max(0.0, min(Math.floor(target / hp), cap));
}

/** `usedBy(countsAt(ceilingHp))`. */
function usedAt(n: i32, hpPtr: usize, costPtr: usize, capPtr: usize, ceilingHp: f64, spread: f64): f64 {
  const delta = spread * ceilingHp;
  let sum: f64 = 0;
  for (let i = 0; i < n; i += 1) {
    const count = unitsFor(f64At(hpPtr, i), f64At(costPtr, i), f64At(capPtr, i), ceilingHp - <f64>i * delta);
    sum = sum + count * f64At(costPtr, i);
  }
  return sum;
}

// ---- the troop pool, once per prefix (W20 C1, `docs/plans/sizer-track-c.md`) -------------------------------
//
// Pool 0 is sized the same way under every method and whatever the hired counts: its answer is a function of the
// slots' HP, cost and cap, the capacity and the rank spread alone. A dozen distinct inputs meet 12 000 calls on the
// timing fixture (experiment 203), so the counts are kept in a small table and copied on a hit. The key is the
// input's bits, compared word for word, so a hit is the answer `sizePool` would have written; the cache is only
// ever a copy.

const POOL_CACHE_ENTRIES: i32 = 16;
let pcOff: bool = false; // test only: `sizerPoolCache(1)` answers every call by `sizePool`
let pcKey: usize = 0; // u64 × (3 + 3 × types) × entries: n, capacity, spread, then HP, cost, cap of each slot
let pcCounts: usize = 0; // f64 × types × entries
let pcLen: i32 = 0; // entries held
let pcNext: i32 = 0; // the entry the next miss replaces (round robin)
let pcWords: i32 = 0; // key words an entry holds

/** **Test only**: 0 answers pool 0 through the cache (the default), 1 by `sizePool` every time. */
export function sizerPoolCache(mode: i32): void {
  pcOff = mode != 0;
  pcLen = 0;
  pcNext = 0;
}

/** **Test only**: forget every entry. */
export function sizerPoolCacheFlush(): void {
  pcLen = 0;
  pcNext = 0;
}

function poolCacheReserve(n: usize): void {
  if (pcKey != 0) return;
  pcWords = 3 + <i32>(n * 3);
  pcKey = heap.alloc((<usize>pcWords * (<usize>POOL_CACHE_ENTRIES + 1)) << 3); // the last is the probe
  pcCounts = heap.alloc((n * <usize>POOL_CACHE_ENTRIES) << 3);
}

/** Pool 0 (`from = 0`, `n` slots) by the cache, or by `sizePoolOf` on a miss. */
function sizeTroops(n: i32, capacity: f64): void {
  if (pcOff || n == 0 || capacity <= 0) {
    sizePoolOf(0, n, capacity, NaN, 0);
    return;
  }
  // The key of this call, in the probe past the entries; a miss copies it over the entry it replaces.
  const slot = pcNext;
  const words = <usize>pcWords;
  const key = pcKey + ((<usize>POOL_CACHE_ENTRIES * words) << 3);
  store<u64>(key, <u64>n);
  store<u64>(key + 8, reinterpret<u64>(capacity));
  store<u64>(key + 16, reinterpret<u64>(zSpread));
  for (let i = 0; i < n; i += 1) {
    const at = key + ((3 + (<usize>i) * 3) << 3);
    store<u64>(at, reinterpret<u64>(f64At(zHp, i)));
    store<u64>(at + 8, reinterpret<u64>(f64At(zCost, i)));
    store<u64>(at + 16, reinterpret<u64>(f64At(zCap, i)));
  }
  const used = <usize>(3 + n * 3);
  for (let e = 0; e < pcLen; e += 1) {
    const other = pcKey + ((<usize>e * words) << 3);
    let same = true;
    for (let w: usize = 0; w < used; w += 1) {
      if (load<u64>(other + (w << 3)) != load<u64>(key + (w << 3))) {
        same = false;
        break;
      }
    }
    if (!same) continue;
    memory.copy(zCount, pcCounts + ((<usize>e * <usize>max(types, 1)) << 3), <usize>n << 3);
    if (isDefined(CENSUS)) bump(25);
    return;
  }
  sizePoolOf(0, n, capacity, NaN, 0);
  memory.copy(pcKey + ((<usize>slot * words) << 3), key, used << 3);
  memory.copy(pcCounts + ((<usize>slot * <usize>max(types, 1)) << 3), zCount, <usize>n << 3);
  if (slot == pcLen) pcLen += 1;
  pcNext = pcNext + 1 == POOL_CACHE_ENTRIES ? 0 : pcNext + 1;
}

// ---- the whole sizer (`sizeStacks`, `src/engine/stacker.ts`; AssemblyScript roadmap, step 3) -----------------

/** `sizeStacks`' option bits (mirrored by `SIZER_FLAGS` in `src/kernel/plan.ts`). */
const F_MS = 1; // `options.method === 'ms'`
const F_RELAXED = 2; // `options.relaxedPreservation === true`
const F_ROUND_TO_10 = 4; // `options.roundTo10`
const F_MONSTERS_LAST = 8; // `options.monstersLast`
const F_STRICT = 16; // `options.strictMercsAboveMonsters`

/** `MAX_RELAX_STEPS` and `CHUNK` (`stacker.ts`, `recovery.ts`). */
const MAX_RELAX_STEPS = 500;
const CHUNK: f64 = 10;

// Scratch of the sizer, one slot per type, reserved on its first call (`sizeStacks` needs a table).
let zRow: usize = 0; // i32: row of the i-th slot, rank order
let zHp: usize = 0; // f64
let zCost: usize = 0; // f64
let zCap: usize = 0; // f64
let zCount: usize = 0; // f64
let zSpread: f64 = 0;
/** The rank slot the sizer orders by: `T_ELITE_RANK`, or `T_SIZER_RANK` under a custom kill order. */
let zRankSlot: i32 = T_ELITE_RANK;
let zAvg: f64 = 0;
let zMin: f64 = 0;

/** `killOrder` with the rank read from `rankSlot`: the stacks with a count above 0, total HP descending. */
function killOrderBy(n: i32, rowsPtr: usize, countsPtr: usize, rankSlot: i32): i32 {
  let k = 0;
  for (let i = 0; i < n; i += 1) {
    const count = f64At(countsPtr, i);
    if (!(count > 0)) continue;
    const t = i32At(rowsPtr, i);
    store<i32>(stackType + ((<usize>k) << 2), t);
    store<f64>(stackCount + ((<usize>k) << 3), count);
    store<f64>(stackHp + ((<usize>k) << 3), count * cell(t, T_HP));
    k += 1;
  }
  for (let i = 1; i < k; i += 1) {
    const type = i32At(stackType, i);
    const count = f64At(stackCount, i);
    const hp = f64At(stackHp, i);
    const rank = cell(type, rankSlot);
    let j = i - 1;
    while (j >= 0) {
      const prevHp = f64At(stackHp, j);
      const prevRank = cell(i32At(stackType, j), rankSlot);
      if (!(hp > prevHp || (hp == prevHp && prevRank > rank))) break;
      store<i32>(stackType + ((<usize>(j + 1)) << 2), i32At(stackType, j));
      store<f64>(stackCount + ((<usize>(j + 1)) << 3), f64At(stackCount, j));
      store<f64>(stackHp + ((<usize>(j + 1)) << 3), prevHp);
      j -= 1;
    }
    store<i32>(stackType + ((<usize>(j + 1)) << 2), type);
    store<f64>(stackCount + ((<usize>(j + 1)) << 3), count);
    store<f64>(stackHp + ((<usize>(j + 1)) << 3), hp);
  }
  return k;
}

/**
 * `relaxPreservation`'s `score()`: `simulateBattle` on `buildStacks(slots)` — the `n` slots' stacks in kill
 * order (total HP descending, the Elite rank on a tie), the two journal totals — into `zAvg` and `zMin`.
 */
function sizerScore(n: i32): void {
  if (isDefined(CENSUS)) {
    cKillOrdersSizer += 1.0;
    bump(18);
  }
  const k = killOrderBy(n, zRow, zCount, zRankSlot);
  attackOrderOf(k);
  const minimum = journalDamage(k, false);
  const maximum = journalDamage(k, true);
  zMin = minimum;
  zAvg = jsRound((minimum + maximum) / 2.0);
}

/** `lowest(pool)`: the smallest total HP among the pool's live slots `from … to − 1`; NaN when none is live. */
function lowestOf(from: i32, to: i32): f64 {
  let low: f64 = NaN;
  for (let i = from; i < to; i += 1) {
    const count = f64At(zCount, i);
    if (!(count > 0)) continue;
    const hp = count * f64At(zHp, i);
    if (isNaN(low) || hp < low) low = hp;
  }
  return low;
}

/** `sizePool(slots, capacity, { ceiling })` on the slots `from … to − 1` (ceiling NaN for none). */
function sizePoolOf(from: i32, to: i32, capacity: f64, ceiling: f64, pool: i32): void {
  for (let i = from; i < to; i += 1) store<f64>(zCount + ((<usize>i) << 3), 0.0);
  if (isDefined(CENSUS)) bump(4 + pool);
  if (to - from == 0 || capacity <= 0) {
    if (isDefined(CENSUS)) bump(24);
    return;
  }
  const off = <usize>from << 3;
  if (isDefined(CENSUS)) {
    let h: u64 = 0xcbf29ce484222325;
    h = mix(h, <u64>(to - from));
    for (let i = from; i < to; i += 1) {
      h = mix(h, reinterpret<u64>(f64At(zHp, i)));
      h = mix(h, reinterpret<u64>(f64At(zCost, i)));
      h = mix(h, reinterpret<u64>(f64At(zCap, i)));
    }
    h = mix(h, reinterpret<u64>(capacity));
    h = mix(h, reinterpret<u64>(ceiling));
    censusLog(pool, h);
    cPool = pool;
  }
  sizePool(to - from, zHp + off, zCost + off, zCap + off, capacity, ceiling, zSpread, zCount + off);
  if (isDefined(CENSUS)) cPool = -1;
}

/** `roundDownToChunks`: every count of the slots `from … to − 1` down to a multiple of ten. */
function roundDownOf(from: i32, to: i32): void {
  for (let i = from; i < to; i += 1) {
    const at = zCount + ((<usize>i) << 3);
    store<f64>(at, Math.floor(load<f64>(at) / CHUNK) * CHUNK);
  }
}

/** `poolUsage`: Σ count × cost over the slots `from … to − 1`, in slot order. */
function usageOf(from: i32, to: i32): f64 {
  let sum: f64 = 0;
  for (let i = from; i < to; i += 1) sum = sum + f64At(zCount, i) * f64At(zCost, i);
  return sum;
}

/**
 * **`sizeStacks(request).stacks`, the unit and the count of each** (`src/engine/stacker.ts`), on the `n` types of
 * `rowsPtr` (i32 rows of the bound table, `request.units` order) with their caps at `capsPtr` (f64,
 * `caps[id] ?? MAX_SAFE_INTEGER`), the three housings, the option bits `flags` (`F_*`) and `spread` the
 * engine's `RANK_SPREAD`. The slots are ranked by the table's Elite rank (`T_ELITE_RANK`) or, under a custom
 * kill order, by the ranks at `ranksPtr` (f64, one per type in `rowsPtr`'s order: its place in
 * `buildKillOrder(units, options)`; 0 for none), which the sizer writes into `T_SIZER_RANK` of those rows;
 * each pool is sized by `sizePool` in rank order (`byPool`: the slots stably grouped by pool, so a custom
 * list that interleaves the pools sizes each pool in its own order), the ceilings, the tens and the
 * relaxed-preservation walk exactly as the engine does them; the stacks are written in `buildStacks`' order
 * (total HP descending, the rank on a tie): row at `outRowsPtr` (i32), count at `outCountsPtr` (f64).
 * Answers the number of stacks, or −1 when it cannot answer the way the engine would (a NaN in a slot).
 */
export function sizeStacks(
  n: i32,
  rowsPtr: usize,
  capsPtr: usize,
  housingLeadership: f64,
  housingAuthority: f64,
  housingDominance: f64,
  flags: i32,
  spread: f64,
  outRowsPtr: usize,
  outCountsPtr: usize,
  ranksPtr: usize,
): i32 {
  if (zRow == 0) {
    const size = <usize>max(types, 1);
    zRow = heap.alloc(size << 2);
    zHp = heap.alloc(size << 3);
    zCost = heap.alloc(size << 3);
    zCap = heap.alloc(size << 3);
    zCount = heap.alloc(size << 3);
    poolCacheReserve(size);
  }
  if (isDefined(CENSUS)) {
    let h: u64 = 0xcbf29ce484222325;
    h = mix(mix(mix(h, <u64>n), <u64>flags), reinterpret<u64>(spread));
    h = mix(mix(mix(h, reinterpret<u64>(housingLeadership)), reinterpret<u64>(housingAuthority)), reinterpret<u64>(housingDominance));
    for (let i = 0; i < n; i += 1) h = mix(mix(h, <u64>i32At(rowsPtr, i)), reinterpret<u64>(f64At(capsPtr, i)));
    censusLog(5, h);
  }
  zSpread = spread;
  zRankSlot = T_ELITE_RANK;
  if (ranksPtr != 0) {
    zRankSlot = T_SIZER_RANK;
    for (let i = 0; i < n; i += 1) {
      const at = table + ((<usize>(HEADER_SIZE + i32At(rowsPtr, i) * TYPE_STRIDE + T_SIZER_RANK)) << 3);
      store<f64>(at, f64At(ranksPtr, i));
    }
  }
  const rankSlot = zRankSlot;
  // The slots in rank order (`slots.sort((a, b) => a.rank - b.rank)`), then grouped by pool, keeping that
  // order inside each (`byPool`): insertion by pool, then rank. The Elite rank's first key is the pool, so
  // under it the grouping changes nothing; a custom list may interleave the pools.
  for (let i = 0; i < n; i += 1) {
    const row = i32At(rowsPtr, i);
    const cap = f64At(capsPtr, i);
    const rank = cell(row, rankSlot);
    const pool = cell(row, T_POOL);
    let j = i - 1;
    while (j >= 0) {
      const before = i32At(zRow, j);
      const beforePool = cell(before, T_POOL);
      if (!(beforePool > pool || (beforePool == pool && cell(before, rankSlot) > rank))) break;
      store<i32>(zRow + ((<usize>(j + 1)) << 2), i32At(zRow, j));
      store<f64>(zCap + ((<usize>(j + 1)) << 3), f64At(zCap, j));
      j -= 1;
    }
    store<i32>(zRow + ((<usize>(j + 1)) << 2), row);
    store<f64>(zCap + ((<usize>(j + 1)) << 3), cap);
  }
  // The pools are contiguous now: find the two boundaries.
  let endLeadership = 0;
  let endAuthority = 0;
  for (let i = 0; i < n; i += 1) {
    const row = i32At(zRow, i);
    const pool = <i32>cell(row, T_POOL);
    if (pool == 0) endLeadership = i + 1;
    if (pool <= 1) endAuthority = i + 1;
    const hp = cell(row, T_HP);
    const cost = cell(row, T_COST);
    // A NaN would make the engine's ceilings NaN, which the kernel's `sizePool` hands back to the engine.
    if (isNaN(hp) || isNaN(cost) || isNaN(f64At(zCap, i))) return -1;
    store<f64>(zHp + ((<usize>i) << 3), hp);
    store<f64>(zCost + ((<usize>i) << 3), cost);
    store<f64>(zCount + ((<usize>i) << 3), 0.0);
  }
  const ms = (flags & F_MS) != 0;
  const roundTo10 = (flags & F_ROUND_TO_10) != 0;

  sizeTroops(endLeadership, housingLeadership);
  const troopFloor = lowestOf(0, endLeadership);
  const hasFloor = !isNaN(troopFloor);
  const mercCeiling: f64 = ms && hasFloor ? troopFloor - 1 : NaN;
  sizePoolOf(endLeadership, endAuthority, housingAuthority, mercCeiling, 1);
  if (roundTo10) roundDownOf(endLeadership, endAuthority);

  let monsterCeiling: f64 = NaN;
  let hasMonsterCeiling = false;
  if (ms && hasFloor) {
    monsterCeiling = troopFloor - 1;
    hasMonsterCeiling = true;
  } else if ((flags & F_MONSTERS_LAST) != 0 && hasFloor) {
    monsterCeiling = troopFloor - 1;
    hasMonsterCeiling = true;
  }
  if (ms && (flags & F_STRICT) != 0) {
    const mercFloor = lowestOf(endLeadership, endAuthority);
    if (!isNaN(mercFloor)) {
      monsterCeiling = Math.min(hasMonsterCeiling ? monsterCeiling : mercFloor - 1, mercFloor - 1);
      hasMonsterCeiling = true;
    }
  }
  sizePoolOf(endAuthority, n, housingDominance, monsterCeiling, 2);
  if (roundTo10) roundDownOf(endAuthority, n);

  if (ms && (flags & F_RELAXED) != 0 && endLeadership < n) {
    // `relaxPreservation`: the candidates are every slot past the troops, in slot order.
    const step: f64 = roundTo10 ? CHUNK : 1;
    let usedAuthority = usageOf(endLeadership, endAuthority);
    let usedDominance = usageOf(endAuthority, n);
    if (isDefined(CENSUS)) {
      bump(16);
      let h: u64 = 0xcbf29ce484222325;
      for (let i = 0; i < n; i += 1) h = mix(mix(h, <u64>i32At(zRow, i)), reinterpret<u64>(f64At(zCount, i)));
      censusLog(4, h);
      for (let i = 0; i < n; i += 1) h = mix(h, reinterpret<u64>(f64At(zCap, i)));
      h = mix(mix(h, reinterpret<u64>(housingAuthority)), reinterpret<u64>(housingDominance));
      h = mix(h, <u64>endLeadership);
      h = mix(h, <u64>endAuthority);
      h = mix(h, reinterpret<u64>(step));
      censusLog(6, h);
    }
    sizerScore(n);
    let currentAvg = zAvg;
    let currentMin = zMin;
    let accepted = 0;
    for (let attempt = 0; attempt < MAX_RELAX_STEPS; attempt += 1) {
      if (isDefined(CENSUS)) bump(17);
      let chosen = -1;
      let chosenAvg: f64 = 0;
      let chosenMin: f64 = 0;
      for (let i = endLeadership; i < n; i += 1) {
        const at = zCount + ((<usize>i) << 3);
        const count = load<f64>(at);
        const cost = f64At(zCost, i);
        if (count + step > f64At(zCap, i)) continue;
        if (i < endAuthority) {
          if (usedAuthority + cost * step > housingAuthority) continue;
        } else if (usedDominance + cost * step > housingDominance) continue;
        store<f64>(at, count + step);
        sizerScore(n);
        store<f64>(at, load<f64>(at) - step);
        if (chosen < 0 || zAvg > chosenAvg) {
          chosen = i;
          chosenAvg = zAvg;
          chosenMin = zMin;
        }
      }
      if (chosen < 0) {
        if (isDefined(CENSUS) && attempt == 0) bump(19);
        break;
      }
      if (chosenAvg <= currentAvg || chosenMin <= currentMin) {
        if (isDefined(CENSUS) && attempt == 0) bump(20);
        break;
      }
      accepted += 1;
      if (isDefined(CENSUS)) bump(21);
      const at = zCount + ((<usize>chosen) << 3);
      store<f64>(at, load<f64>(at) + step);
      if (chosen < endAuthority) usedAuthority += f64At(zCost, chosen) * step;
      else usedDominance += f64At(zCost, chosen) * step;
      currentAvg = chosenAvg;
      currentMin = chosenMin;
    }
    if (isDefined(CENSUS) && accepted == 0) bump(22);
  }

  // `buildStacks`: the live slots, total HP descending, the rank on a tie.
  if (isDefined(CENSUS)) cKillOrdersSizer += 1.0;
  const k = killOrderBy(n, zRow, zCount, rankSlot);
  if (isDefined(CENSUS)) {
    bump(23);
    let h: u64 = 0xcbf29ce484222325;
    for (let s = 0; s < k; s += 1) h = mix(mix(h, <u64>i32At(stackType, s)), reinterpret<u64>(f64At(stackCount, s)));
    censusLog(3, h);
  }
  for (let s = 0; s < k; s += 1) {
    store<i32>(outRowsPtr + ((<usize>s) << 2), i32At(stackType, s));
    store<f64>(outCountsPtr + ((<usize>s) << 3), f64At(stackCount, s));
  }
  return k;
}

// ---- the sizer's shape (`sizedShape`, `src/engine/plan.ts`; W18 P3.4 step 1) -------------------------------

const S_MARK = 0; // i32 × types: bit 1 a hired count is given for this row (its cap), bit 2 it is above 0
const S_MERC = 1; // f64 × types: that count
const S_CAP = 2; // f64 × types: `request.caps[id] ?? MAX_SAFE_INTEGER`
const S_PREFIX = 3; // i32 × types: 1 when a leadership row may be fielded (the prefix of the troop ranking)
const S_ROWS = 4; // i32 × types: the sized units' rows (scratch)
const S_CAPS = 5; // f64 × types: their caps (scratch)
const S_SIZED_ROWS = 6; // i32 × types: the sizer's stacks (scratch)
const S_SIZED_COUNTS = 7; // f64 × types
const S_RUNG_ROWS = 8; // i32 × types: the troop stacks, the sizer's order (out)
const S_RUNG_COUNTS = 9; // f64 × types
const S_HIRED_ROWS = 10; // i32 × types: the hired stacks sheltered, the sizer's order, those above 0 (out)
const S_HIRED_COUNTS = 11; // f64 × types
const S_HIRED_LEN = 12; // i32 × 1: how many hired stacks were written (out)
const S_SLOTS = 13;

let sDir: usize = 0;

@inline function sPtr(slot: i32): usize {
  return load<usize>(sDir + ((<usize>slot) << 2));
}

/** Reserve the sizer shape's scratch once per instance (after `setTable`); answers the pointer of `slot`. */
export function sizerShapeScratch(slot: i32): usize {
  if (sDir == 0) {
    const n = <usize>max(types, 1);
    sDir = heap.alloc(<usize>S_SLOTS << 2);
    for (let s = 0; s < S_SLOTS; s += 1) {
      const bytes: usize = s == S_HIRED_LEN ? 4 : s == S_MERC || s == S_CAP || s == S_CAPS || s == S_SIZED_COUNTS || s == S_RUNG_COUNTS || s == S_HIRED_COUNTS ? n << 3 : n << 2;
      store<usize>(sDir + ((<usize>s) << 2), heap.alloc(bytes));
    }
    censusReserve();
    // The sizer's own scratch, reserved now so no later call grows the memory under the caller's views.
    if (zRow == 0) {
      zRow = heap.alloc(n << 2);
      zHp = heap.alloc(n << 3);
      zCost = heap.alloc(n << 3);
      zCap = heap.alloc(n << 3);
      zCount = heap.alloc(n << 3);
    }
    poolCacheReserve(n);
  }
  return sPtr(slot);
}

/**
 * **The sizer's shape for one set of hired counts** (`sizedShape`), every statement in its order:
 *
 *  - `caps = { ...request.caps }`, each hired count written over its type's (`S_MARK` bit 1, `S_MERC`), the
 *    fielded ids those above 0 (bit 2);
 *  - the units: `request.units` in order (the rows), a leadership unit where the prefix has it (`S_PREFIX`,
 *    or every one with `prefixAll`), any other where it is fielded; each at `caps[id] ?? MAX_SAFE_INTEGER`;
 *  - `sizeStacks` on them with the method's and the request's option bits (`flags`), the request's housing;
 *  - the stacks above 0 split into troops (`T_POOL` 0) and hired, each in the sizer's order;
 *  - `shelterUnder(rungs, hired)`, then the hired stacks above 0.
 *
 * Answers the number of troop stacks (at `S_RUNG_*`; the hired ones at `S_HIRED_*`, their number at
 * `S_HIRED_LEN`), or −1 where `sizeStacks` answers −1 (the engine then runs the TypeScript).
 */
export function sizerShape(prefixAll: i32, hL: f64, hA: f64, hD: f64, flags: i32, spread: f64): i32 {
  if (isDefined(CENSUS)) {
    bump((flags & F_MS) == 0 ? 0 : (flags & F_RELAXED) == 0 ? 1 : 2);
    if (prefixAll != 0) bump(3);
  }
  const mark = sPtr(S_MARK);
  const merc = sPtr(S_MERC);
  const baseCap = sPtr(S_CAP);
  const prefix = sPtr(S_PREFIX);
  const rows = sPtr(S_ROWS);
  const caps = sPtr(S_CAPS);
  let n = 0;
  for (let row = 0; row < types; row += 1) {
    const marked = i32At(mark, row);
    const fielded = <i32>cell(row, T_POOL) == 0 ? prefixAll != 0 || i32At(prefix, row) != 0 : (marked & 2) != 0;
    if (!fielded) continue;
    store<i32>(rows + ((<usize>n) << 2), row);
    store<f64>(caps + ((<usize>n) << 3), (marked & 1) != 0 ? f64At(merc, row) : f64At(baseCap, row));
    n += 1;
  }
  const sizedRows = sPtr(S_SIZED_ROWS);
  const sizedCounts = sPtr(S_SIZED_COUNTS);
  const k = sizeStacks(n, rows, caps, hL, hA, hD, flags, spread, sizedRows, sizedCounts, 0);
  if (k < 0) return -1;
  const rungRows = sPtr(S_RUNG_ROWS);
  const rungCounts = sPtr(S_RUNG_COUNTS);
  const hiredRows = sPtr(S_HIRED_ROWS);
  const hiredCounts = sPtr(S_HIRED_COUNTS);
  let r = 0;
  let h = 0;
  for (let s = 0; s < k; s += 1) {
    const count = f64At(sizedCounts, s);
    if (!(count > 0)) continue;
    const row = i32At(sizedRows, s);
    if (<i32>cell(row, T_POOL) == 0) {
      store<i32>(rungRows + ((<usize>r) << 2), row);
      store<f64>(rungCounts + ((<usize>r) << 3), count);
      r += 1;
    } else {
      store<i32>(hiredRows + ((<usize>h) << 2), row);
      store<f64>(hiredCounts + ((<usize>h) << 3), count);
      h += 1;
    }
  }
  // `shelterUnder(rungs, hired).filter((stack) => stack.count > 0)`, written over the hired stacks in place.
  let lower = false;
  let floor: f64 = Infinity;
  if (r != 0 && h != 0) {
    for (let i = 0; i < r; i += 1) floor = Math.min(floor, f64At(rungCounts, i) * cell(i32At(rungRows, i), T_HP));
    lower = isFinite<f64>(floor) && floor > 0;
  }
  let kept = 0;
  for (let i = 0; i < h; i += 1) {
    const row = i32At(hiredRows, i);
    let count = f64At(hiredCounts, i);
    if (lower) {
      const hp = cell(row, T_HP);
      if (!(count * hp < floor || hp <= 0)) count = Math.max(0.0, Math.ceil(floor / hp) - 1.0);
    }
    if (!(count > 0)) continue;
    store<i32>(hiredRows + ((<usize>kept) << 2), row);
    store<f64>(hiredCounts + ((<usize>kept) << 3), count);
    kept += 1;
  }
  store<i32>(sPtr(S_HIRED_LEN), kept);
  return r;
}

// ---- the owner's rating ----------------------------------------------------------------------------------

/** `saved` (`rating.ts`): percent saved on a cost, 0 on a bill of nothing. */
@inline function saved(before: f64, after: f64): f64 {
  return before > 0 ? ((before - after) / before) * 100.0 : 0.0;
}

/**
 * `rate(before, after, rates)` on two bills (the first six slots of a record) with the table's rates. Bit c of
 * `mask` says cost c (silver, gold, hired, dragon coins, seconds) is on both bills.
 */
export function rate(beforePtr: usize, afterPtr: usize, mask: i32): f64 {
  const b = load<f64>(beforePtr);
  const a = load<f64>(afterPtr);
  let score = b > 0 ? ((a - b) / b) * 100.0 : 0.0;
  for (let c = 0; c < 5; c += 1) {
    if ((mask & (1 << c)) == 0) continue;
    const offset = (<usize>(1 + c)) << 3;
    score += saved(load<f64>(beforePtr + offset), load<f64>(afterPtr + offset)) / header(H_RATE_SILVER + c);
  }
  return score;
}

/** `rate(base, record i)` for `n` records, every cost present, written as f64 from `outPtr`. */
export function rateMany(n: i32, basePtr: usize, recordsPtr: usize, outPtr: usize): void {
  const recordStride = (<usize>RECORD_SIZE) << 3;
  for (let i = 0; i < n; i += 1) {
    store<f64>(outPtr + ((<usize>i) << 3), rate(basePtr, recordsPtr + <usize>i * recordStride, 0b11111));
  }
}

// ---- every assignment of types to slots (experiment 175) -------------------------------------------------

/**
 * `enumerate`'s output slots (f64; mirrored by `ENUMERATION` in `src/kernel/index.ts`, not exported as globals
 * so the layout check stays the layout's), then three best assignments of `nSlots` i32 each from `assignPtr`.
 */
const E_BATTLES = 0;
const E_COMPLETE = 1;
const E_BEST_RATING = 2;
const E_BEST_GUARDED = 3;
const E_BEST_DAMAGE = 4;
const E_ADMISSIBLE = 5;
const E_POSITIVE = 6;
const E_SIZE = 8;

let eSlots: usize = 0; // f64 × nSlots: each slot's total HP
let eCands: usize = 0; // i32 × nCand: candidate type indices
let eRequired: usize = 0; // u8 × nCand: must be placed
let eCaps: usize = 0; // f64 × types
let eBase: usize = 0; // record of the march itself
let eOut: usize = 0;
let eAssignOut: usize = 0;
let eCounts: usize = 0; // f64 × types, scratch march
let eUsed: usize = 0; // u8 × nCand
let eAssign: usize = 0; // i32 × nSlots, the assignment being built
let eRec: usize = 0; // one record
let eLast: usize = 0; // i32 × nCand: the last slot a candidate fits (count within its cap), −1 if none
let eFirst: usize = 0; // i32 × nCand: the first slot a candidate fits, nSlots if none
let eDescending: bool = false;
let eNodes: f64 = 0;
let eMaxNodes: f64 = 0;
let eN: i32 = 0;
let eM: i32 = 0;
let ePools: i32 = 0;
let eMax: f64 = 0;
let eBattles: f64 = 0;
let eAbort: bool = false;
let eBestRating: f64 = -Infinity;
let eBestGuarded: f64 = -Infinity;
let eBestDamage: f64 = -Infinity;
let eAdmissible: f64 = 0;
let ePositive: f64 = 0;
// `retypeMarch`'s `overCeiling` (W18 P3.5): silver at most `eSilverCeiling`, damage per silver not below the
// base's when `eHoldPerSilver`, queue seconds at most `eSecondsCeiling`; Infinity / false hold nothing.
let eSilverCeiling: f64 = Infinity;
let eHoldPerSilver: bool = false;
let eSecondsCeiling: f64 = Infinity;
let eLead: f64 = 0;
let eAuth: f64 = 0;
let eDom: f64 = 0;

@inline function copyAssign(which: i32): void {
  const to = eAssignOut + ((<usize>(which * eN)) << 2);
  memory.copy(to, eAssign, (<usize>eN) << 2);
}

function eEnsure(): void {
  if (eCounts == 0) {
    const n = <usize>max(types, 1);
    eCounts = heap.alloc(n << 3);
    eUsed = heap.alloc(n);
    eAssign = heap.alloc(n << 2);
    eLast = heap.alloc(n << 2);
    eFirst = heap.alloc(n << 2);
    eRec = heap.alloc(<usize>RECORD_SIZE << 3);
  }
}

function eLeaf(): void {
  if (eBattles >= eMax) {
    eAbort = true;
    return;
  }
  eBattles += 1.0;
  battle(eCounts, eRec);
  const damage = load<f64>(eRec + ((<usize>R_MIN_DAMAGE) << 3));
  const baseDamage = load<f64>(eBase + ((<usize>R_MIN_DAMAGE) << 3));
  if (damage > eBestDamage) {
    eBestDamage = damage;
    copyAssign(2);
  }
  // `retypeMarch`: admissible when it deals at least the march's worst-opening damage.
  if (damage < baseDamage - 1e-6) return;
  const silver = load<f64>(eRec + ((<usize>R_SILVER) << 3));
  const baseSilver = load<f64>(eBase + ((<usize>R_SILVER) << 3));
  if (
    silver > eSilverCeiling + 1e-6 ||
    (eHoldPerSilver && damage * baseSilver < baseDamage * silver - 1e-6) ||
    load<f64>(eRec + ((<usize>R_SECONDS) << 3)) > eSecondsCeiling + 1e-6
  )
    return;
  eAdmissible += 1.0;
  const score = rate(eBase, eRec, 0b11111);
  if (score > 1e-9) ePositive += 1.0;
  if (score > eBestRating) {
    eBestRating = score;
    copyAssign(0);
  }
  if (silver <= baseSilver && score > eBestGuarded) {
    eBestGuarded = score;
    copyAssign(1);
  }
}

function eWalk(slot: i32, unplaced: i32): void {
  if (eAbort) return;
  if (slot == eN) {
    if (unplaced == 0) eLeaf();
    return;
  }
  if (eNodes >= eMaxNodes) {
    eAbort = true;
    return;
  }
  eNodes += 1.0;
  // A required candidate still unplaced must fit some slot from this one on.
  if (unplaced > 0) {
    for (let c = 0; c < eM; c += 1) {
      if (load<u8>(eRequired + <usize>c) != 0 && load<u8>(eUsed + <usize>c) == 0 && i32At(eLast, c) < slot) return;
    }
    // Slots biggest first: the slots a candidate fits run from its first to the last (the count only grows
    // with the HP), so the required ones still unplaced can all be placed only if Hall's condition holds on
    // those nested ranges.
    if (eDescending) {
      for (let c = 0; c < eM; c += 1) {
        if (load<u8>(eRequired + <usize>c) == 0 || load<u8>(eUsed + <usize>c) != 0) continue;
        const from = i32At(eFirst, c);
        let need = 0;
        for (let d = 0; d < eM; d += 1) {
          if (load<u8>(eRequired + <usize>d) != 0 && load<u8>(eUsed + <usize>d) == 0 && i32At(eFirst, d) >= from)
            need += 1;
        }
        if (need > eN - max(from, slot)) return;
      }
    }
  }
  const hpSlot = f64At(eSlots, slot);
  for (let c = 0; c < eM; c += 1) {
    if (load<u8>(eUsed + <usize>c) != 0) continue;
    const required = load<u8>(eRequired + <usize>c) != 0;
    const left = unplaced - (required ? 1 : 0);
    // The required types still to place must find slots below this one.
    if (left > eN - slot - 1) continue;
    const type = i32At(eCands, c);
    // `retypeMarch`'s sizing: at least the slot's HP.
    const count = Math.ceil(hpSlot / cell(type, T_HP));
    if (count > f64At(eCaps, type)) continue;
    const pool = <i32>cell(type, T_POOL);
    const used = count * cell(type, T_COST);
    if (pool == 0) {
      if ((ePools & 1) != 0 && eLead + used > header(H_HOUSING_LEADERSHIP)) continue;
      eLead += used;
    } else if (pool == 1) {
      if ((ePools & 2) != 0 && eAuth + used > header(H_HOUSING_AUTHORITY)) continue;
      eAuth += used;
    } else {
      if ((ePools & 4) != 0 && eDom + used > header(H_HOUSING_DOMINANCE)) continue;
      eDom += used;
    }
    store<u8>(eUsed + <usize>c, 1);
    store<i32>(eAssign + ((<usize>slot) << 2), c);
    store<f64>(eCounts + ((<usize>type) << 3), count);
    eWalk(slot + 1, left);
    store<f64>(eCounts + ((<usize>type) << 3), 0.0);
    store<u8>(eUsed + <usize>c, 0);
    if (pool == 0) eLead -= used;
    else if (pool == 1) eAuth -= used;
    else eDom -= used;
    if (eAbort) return;
  }
}

/**
 * **Every injective assignment of `nCand` candidate types to `nSlots` slots** (experiment 175): each type sized
 * `ceil(slotHp / hp)` as `retypeMarch` sizes it, on top of `fixedPtr`'s counts (f64 × types; the candidates at
 * 0 there), each count at most `capsPtr`'s (f64 × types), the pools of `pools` (bit 0 leadership, 1 authority,
 * 2 dominance) within housing; every candidate flagged in `requiredPtr` (u8 × nCand) must be placed. Each
 * assignment is battled and rated against the record at `basePtr` with every cost. Stops after `maxBattles`.
 * Writes `E_SIZE` f64 at `outPtr` and three assignments (candidate index per slot; i32 × nSlots each) at
 * `assignPtr`: the best rating with damage held, the same with silver not rising, the most damage (any cost).
 * Also stops after 16 × `maxBattles` inner nodes of the walk (a required candidate left without a slot it
 * fits prunes its branch — and, slots biggest first, one where Hall's condition fails for them; the node cap
 * bounds a walk that prunes without battling). `guardPtr` (0: none) is `retypeMarch`'s `overCeiling`: f64 × 3,
 * the silver ceiling, 1 when damage per silver is held, the queue-seconds ceiling.
 */
export function enumerate(
  nSlots: i32,
  slotsPtr: usize,
  nCand: i32,
  candPtr: usize,
  requiredPtr: usize,
  fixedPtr: usize,
  capsPtr: usize,
  pools: i32,
  basePtr: usize,
  maxBattles: f64,
  outPtr: usize,
  assignPtr: usize,
  guardPtr: usize,
): void {
  eEnsure();
  eSlots = slotsPtr;
  eCands = candPtr;
  eRequired = requiredPtr;
  eCaps = capsPtr;
  eBase = basePtr;
  eOut = outPtr;
  eAssignOut = assignPtr;
  eN = nSlots;
  eM = nCand;
  ePools = pools;
  eMax = maxBattles;
  eMaxNodes = maxBattles * 16.0;
  eNodes = 0;
  eBattles = 0;
  eAbort = false;
  // `guardPtr` (0: none) holds f64 × 3: silver ceiling, damage per silver held (1/0), queue seconds ceiling.
  eSilverCeiling = guardPtr == 0 ? Infinity : f64At(guardPtr, 0);
  eHoldPerSilver = guardPtr != 0 && f64At(guardPtr, 1) != 0.0;
  eSecondsCeiling = guardPtr == 0 ? Infinity : f64At(guardPtr, 2);
  eBestRating = -Infinity;
  eBestGuarded = -Infinity;
  eBestDamage = -Infinity;
  eAdmissible = 0;
  ePositive = 0;
  memory.copy(eCounts, fixedPtr, (<usize>types) << 3);
  memory.fill(eUsed, 0, <usize>max(nCand, 1));
  memory.fill(assignPtr, 0xff, (<usize>(3 * max(nSlots, 1))) << 2);
  eLead = 0;
  eAuth = 0;
  eDom = 0;
  let required = 0;
  for (let t = 0; t < types; t += 1) {
    const used = f64At(fixedPtr, t) * cell(t, T_COST);
    const pool = <i32>cell(t, T_POOL);
    if (pool == 0) eLead += used;
    else if (pool == 1) eAuth += used;
    else eDom += used;
  }
  for (let c = 0; c < nCand; c += 1) {
    if (load<u8>(requiredPtr + <usize>c) != 0) required += 1;
    const type = i32At(candPtr, c);
    let last = -1;
    let first = nSlots;
    for (let s = 0; s < nSlots; s += 1) {
      if (Math.ceil(f64At(slotsPtr, s) / cell(type, T_HP)) <= f64At(capsPtr, type)) {
        last = s;
        if (first == nSlots) first = s;
      }
    }
    store<i32>(eLast + ((<usize>c) << 2), last);
    store<i32>(eFirst + ((<usize>c) << 2), first);
  }
  eDescending = true;
  for (let s = 1; s < nSlots; s += 1) if (f64At(slotsPtr, s) > f64At(slotsPtr, s - 1)) eDescending = false;
  if (nSlots > 0) eWalk(0, required);
  store<f64>(outPtr + ((<usize>E_BATTLES) << 3), eBattles);
  store<f64>(outPtr + ((<usize>E_COMPLETE) << 3), eAbort ? 0.0 : 1.0);
  store<f64>(outPtr + ((<usize>E_BEST_RATING) << 3), eBestRating);
  store<f64>(outPtr + ((<usize>E_BEST_GUARDED) << 3), eBestGuarded);
  store<f64>(outPtr + ((<usize>E_BEST_DAMAGE) << 3), eBestDamage);
  store<f64>(outPtr + ((<usize>E_ADMISSIBLE) << 3), eAdmissible);
  store<f64>(outPtr + ((<usize>E_POSITIVE) << 3), ePositive);
}

// ---- the re-typing's climb (`retypeMarch`'s best-improvement climb; W22 step 5) --------------------------
//
// From each start, swap two slots or put an unused type in a slot, and move to the best neighbour rating above
// where the climb stands. Every assignment is built (each type `ceil(slotHp / hp)`, the leadership within
// housing), battled and rated as `retypeMarch`'s `consider` does, in `consider`'s order; with `useSeen` an
// assignment already battled is answered from the table (the three climbs of `tierCandidate` share it).

const CL_KEY = 16; // an assignment is at most this many slots, each type under 256
const CL_BITS = 15;
const CL_ENTRY = 32; // key u8 × 16, score f64, stamp u32
const CL_STATUS_FULL = 1;

let clTable: usize = 0;
let clStamp: u32 = 0;
let clCur: usize = 0; // i32 × CL_KEY
let clNext: usize = 0;
let clMoved: usize = 0;
let clBest: usize = 0;
let clKey: usize = 0; // u8 × CL_KEY
let clK: i32 = 0;
let clM: i32 = 0;
let clCands: usize = 0;
let clSlots: usize = 0;
let clFixed: usize = 0;
let clUseSeen: bool = false;
let clTried: f64 = 0;
let clFilled: i32 = 0;
let clFull: bool = false;
let clBestRating: f64 = -Infinity;
let clBestSeed: i32 = 0;
let clImproved: bool = false;
let clSeed: i32 = 0;

function clSlot(): usize {
  let h: u32 = 2166136261;
  for (let i = 0; i < clK; i += 1) h = (h ^ <u32>load<u8>(clKey + <usize>i)) * 16777619;
  return <usize>(h & ((1 << CL_BITS) - 1));
}

/** The entry of the key at `clKey`: its address, found (stamp current and key equal) or the free slot to fill. */
function clFind(): usize {
  let at = clSlot();
  while (true) {
    const entry = clTable + at * <usize>CL_ENTRY;
    if (load<u32>(entry + 24) != clStamp) return entry;
    if (memory.compare(entry, clKey, <usize>CL_KEY) == 0) return entry;
    at = (at + 1) & ((1 << CL_BITS) - 1);
  }
}

function clKeyOf(assign: usize): void {
  memory.fill(clKey, 0, <usize>CL_KEY);
  for (let i = 0; i < clK; i += 1) store<u8>(clKey + <usize>i, <u8>i32At(assign, i));
}

function clStore(score: f64): void {
  const entry = clFind();
  memory.copy(entry, clKey, <usize>CL_KEY);
  store<f64>(entry + 16, score);
  store<u32>(entry + 24, clStamp);
  clFilled += 1;
  if (clFilled > (1 << (CL_BITS - 1)) + (1 << (CL_BITS - 2))) clFull = true;
}

/** `retypeMarch`'s `consider`: the assignment's rating, −∞ when it does not fit or deals less / costs more. */
function clConsider(assign: usize): f64 {
  if (clUseSeen) {
    clKeyOf(assign);
    const entry = clFind();
    if (load<u32>(entry + 24) == clStamp) return load<f64>(entry + 16);
  }
  memory.copy(eCounts, clFixed, (<usize>types) << 3);
  let lead: f64 = 0;
  for (let slot = 0; slot < clK; slot += 1) {
    const type = i32At(clCands, i32At(assign, slot));
    const count = Math.ceil(f64At(clSlots, slot) / cell(type, T_HP));
    store<f64>(eCounts + ((<usize>type) << 3), count);
    lead += count * cell(type, T_COST);
  }
  if (!(lead <= header(H_HOUSING_LEADERSHIP))) {
    if (clUseSeen) clStore(-Infinity);
    return -Infinity;
  }
  clTried += 1.0;
  battle(eCounts, eRec);
  const damage = load<f64>(eRec + ((<usize>R_MIN_DAMAGE) << 3));
  const baseDamage = load<f64>(eBase + ((<usize>R_MIN_DAMAGE) << 3));
  const silver = load<f64>(eRec + ((<usize>R_SILVER) << 3));
  const baseSilver = load<f64>(eBase + ((<usize>R_SILVER) << 3));
  let score: f64 = -Infinity;
  if (
    !(damage < baseDamage - 1e-6) &&
    !(silver > eSilverCeiling + 1e-6) &&
    !(eHoldPerSilver && damage * baseSilver < baseDamage * silver - 1e-6) &&
    !(load<f64>(eRec + ((<usize>R_SECONDS) << 3)) > eSecondsCeiling + 1e-6)
  )
    score = rate(eBase, eRec, 0b11111);
  if (clUseSeen) clStore(score);
  if (score > 1e-9 && score > clBestRating) {
    clBestRating = score;
    clBestSeed = clSeed;
    clImproved = true;
    memory.copy(clBest, assign, (<usize>clK) << 2);
  }
  return score;
}

function clContains(assign: usize, t: i32): bool {
  for (let i = 0; i < clK; i += 1) if (i32At(assign, i) == t) return true;
  return false;
}

function clClimb(startScore: f64, steps: i32): void {
  let currentScore = startScore;
  for (let step = 0; step < steps && !clFull; step += 1) {
    let moved = false;
    let movedScore: f64 = -Infinity;
    for (let a = 0; a < clK; a += 1) {
      for (let b = a + 1; b < clK; b += 1) {
        memory.copy(clNext, clCur, (<usize>clK) << 2);
        store<i32>(clNext + ((<usize>a) << 2), i32At(clCur, b));
        store<i32>(clNext + ((<usize>b) << 2), i32At(clCur, a));
        const s = clConsider(clNext);
        if (s > currentScore + 1e-6 && (!moved || s > movedScore)) {
          moved = true;
          movedScore = s;
          memory.copy(clMoved, clNext, (<usize>clK) << 2);
        }
      }
      for (let t = 0; t < clM; t += 1) {
        if (clContains(clCur, t)) continue;
        memory.copy(clNext, clCur, (<usize>clK) << 2);
        store<i32>(clNext + ((<usize>a) << 2), t);
        const s = clConsider(clNext);
        if (s > currentScore + 1e-6 && (!moved || s > movedScore)) {
          moved = true;
          movedScore = s;
          memory.copy(clMoved, clNext, (<usize>clK) << 2);
        }
      }
    }
    if (!moved) break;
    memory.copy(clCur, clMoved, (<usize>clK) << 2);
    currentScore = movedScore;
  }
}

/**
 * **`retypeMarch`'s climb, whole** (W22 step 5): `nStarts` starts (`startsPtr`: i32 × k each, indices into the
 * `m` troop rows of `candPtr`), each with the score it stands on (`startScoresPtr` f64; NaN: rate the start
 * first, as `consider(ranking)` does) and the seed code it is credited with (`seedsPtr` i32). `knownPtr` (0:
 * none) is one assignment already rated by the caller, `knownScore`, put in the seen table before the first
 * climb. With `useSeen` an assignment is never battled twice. `bestIn` is the rating the caller's best stands
 * on; a candidate rating above 1e-9 and above it is kept. Writes f64 × 8 at `outPtr` — battles, improved (0/1),
 * best rating, best seed, status (1: the table filled up, the caller climbs in TypeScript) — and the best
 * assignment (i32 × k) at `assignPtr`. Guards are `enumerate`'s (`guardPtr`), the base record at `basePtr`.
 */
export function retypeClimb(
  k: i32,
  slotsPtr: usize,
  m: i32,
  candPtr: usize,
  fixedPtr: usize,
  basePtr: usize,
  guardPtr: usize,
  startsPtr: usize,
  nStarts: i32,
  startScoresPtr: usize,
  seedsPtr: usize,
  knownPtr: usize,
  knownScore: f64,
  useSeen: i32,
  steps: i32,
  bestIn: f64,
  outPtr: usize,
  assignPtr: usize,
): void {
  eEnsure();
  if (clTable == 0) {
    clTable = heap.alloc(<usize>CL_ENTRY << CL_BITS);
    memory.fill(clTable, 0, <usize>CL_ENTRY << CL_BITS);
    clCur = heap.alloc(<usize>CL_KEY << 2);
    clNext = heap.alloc(<usize>CL_KEY << 2);
    clMoved = heap.alloc(<usize>CL_KEY << 2);
    clBest = heap.alloc(<usize>CL_KEY << 2);
    clKey = heap.alloc(<usize>CL_KEY);
  }
  clStamp += 1;
  clFilled = 0;
  clFull = false;
  clK = k;
  clM = m;
  clCands = candPtr;
  clSlots = slotsPtr;
  clFixed = fixedPtr;
  clUseSeen = useSeen != 0;
  clTried = 0;
  clBestRating = bestIn;
  clBestSeed = 0;
  clImproved = false;
  eBase = basePtr;
  eSilverCeiling = guardPtr == 0 ? Infinity : f64At(guardPtr, 0);
  eHoldPerSilver = guardPtr != 0 && f64At(guardPtr, 1) != 0.0;
  eSecondsCeiling = guardPtr == 0 ? Infinity : f64At(guardPtr, 2);
  if (clUseSeen && knownPtr != 0) {
    clKeyOf(knownPtr);
    clStore(knownScore);
  }
  for (let s = 0; s < nStarts && !clFull; s += 1) {
    memory.copy(clCur, startsPtr + ((<usize>(s * k)) << 2), (<usize>k) << 2);
    clSeed = i32At(seedsPtr, s);
    let score = f64At(startScoresPtr, s);
    if (isNaN(score)) score = clConsider(clCur);
    clClimb(score, steps);
  }
  memory.copy(assignPtr, clBest, (<usize>k) << 2);
  store<f64>(outPtr, clTried);
  store<f64>(outPtr + 8, clImproved ? 1.0 : 0.0);
  store<f64>(outPtr + 16, clBestRating);
  store<f64>(outPtr + 24, <f64>clBestSeed);
  store<f64>(outPtr + 32, clFull ? <f64>CL_STATUS_FULL : 0.0);
}

// ---- the scorer's ladders (`makeScorer`, `src/engine/plan.ts`; AssemblyScript roadmap, step 4) -------------
//
// One ladder shape of the plan's scorer — the hired vector checked against the stock, the rungs built above
// its biggest stack, the hired stacks sheltered under the lowest rung, the housing, the march and its bill —
// in one call (`ladderShape`), and the final march's whole ladder grid in another (`ladderFinale`). Every
// expression is the engine's, in the engine's order (`ladder`, `shelterUnder`, `fitsHousing`, `lastsMarches`,
// `marchOf`, `recoveryCosts`), so each figure is the one the TypeScript computes. The rung order the scorer
// learns (`orderFor`) stays in the engine: a depth whose order is not learned yet is answered `LADDER_ENGINE`
// as soon as the ranking's ladder fits, which is where the engine would learn it.

const LADDER_NONE = 0; // the engine answers `null` (or skips the finale ladder)
const LADDER_SHAPE = 1; // a shape: rungs, sheltered vector and figures written
const LADDER_ENGINE = 2; // the engine must run this one (a rung order is learned there)

const G_TROOPS = 0; // i32 × types: the troop ranking's rows, weakest per HP first
const G_MERCS = 1; // i32 × types: the hired types' rows, the scorer's `mercTypes` order
const G_POWERS = 2; // f64 × 64: `rungPower(k)`
const G_ORDER = 3; // i32 × types: the rung order of one shape (in)
const G_VECTOR = 4; // f64 × types: the hired vector (in)
const G_HELD = 5; // f64 × types: what sustains each hired type (in)
const G_RUNGS = 6; // f64 × types: the rungs' counts (out)
const G_SHELTERED = 7; // f64 × types: the hired vector sheltered (out)
const G_OUT = 8; // f64 × 8: damage, hired damage, silver, gold, mercLost, strikes, bill silver
const G_DEPTHS = 9; // i32 × 32: the finale's depths
const G_GROWTHS = 10; // f64 × 32: the finale's growths
const G_LEARNED = 11; // i32 × 32: the finale's depths — 1 when its order is learned
const G_ORDER_LEN = 12; // i32 × 32: the length of each depth's order
const G_ORDERS = 13; // i32 × 32 × types: each depth's order
const G_STATUS = 14; // i32 × 32 × 32: each grid shape's answer (`ladderGrid`)
const G_GRID_RUNGS = 15; // f64 × 32 × 32 × types: each grid shape's rungs
const G_GRID_SHELTERED = 16; // f64 × 32 × 32 × types: each grid shape's sheltered vector
const G_GRID_OUT = 17; // f64 × 32 × 32 × 8: each grid shape's figures and bill
const G_SLOTS = 18;
const G_POWER_COUNT = 64;
const G_GRID = 32;

let gDir: usize = 0;
let gWorkRungs: usize = 0; // f64 × types
let gWorkShelter: usize = 0; // f64 × types
let gMarchRows: usize = 0; // i32 × types
let gMarchCounts: usize = 0; // f64 × types
let gFigures: usize = 0; // f64 × 8
let gOrderRows: usize = 0; // i32: the rows of the ladder being built, sheltered under and marched

@inline function gPtr(slot: i32): usize {
  return load<usize>(gDir + ((<usize>slot) << 2));
}

/** Reserve the ladders' scratch once per instance (after `setTable`); answers the pointer of `slot` (`G_*`). */
export function ladderScratch(slot: i32): usize {
  if (gDir == 0) {
    const n = <usize>max(types, 1);
    gDir = heap.alloc(<usize>G_SLOTS << 2);
    const grid = <usize>G_GRID;
    const slot = (s: i32, bytes: usize): void => {
      store<usize>(gDir + ((<usize>s) << 2), heap.alloc(bytes));
    };
    slot(G_TROOPS, n << 2);
    slot(G_MERCS, n << 2);
    slot(G_POWERS, <usize>G_POWER_COUNT << 3);
    slot(G_ORDER, n << 2);
    slot(G_VECTOR, n << 3);
    slot(G_HELD, n << 3);
    slot(G_RUNGS, n << 3);
    slot(G_SHELTERED, n << 3);
    slot(G_OUT, 8 << 3);
    slot(G_DEPTHS, grid << 2);
    slot(G_GROWTHS, grid << 3);
    slot(G_LEARNED, grid << 2);
    slot(G_ORDER_LEN, grid << 2);
    slot(G_ORDERS, (grid * n) << 2);
    slot(G_STATUS, (grid * grid) << 2);
    slot(G_GRID_RUNGS, (grid * grid * n) << 3);
    slot(G_GRID_SHELTERED, (grid * grid * n) << 3);
    slot(G_GRID_OUT, (grid * grid * 8) << 3);
    gWorkRungs = heap.alloc(n << 3);
    gWorkShelter = heap.alloc(n << 3);
    gMarchRows = heap.alloc(n << 2);
    gMarchCounts = heap.alloc(n << 3);
    gFigures = heap.alloc(8 << 3);
  }
  return gPtr(slot);
}

/** `lastsMarches(held, count)` for a count above 0. */
@inline function lasts(held: f64, count: f64): f64 {
  return Math.floor((held - count) / chunks(count)) + 1.0;
}

/**
 * `ladder(troops, len, mercenaryHp, gap, leadership, scale, order)` over the `len` rows at `orderPtr`: each
 * rung's count into `outPtr`; answers whether the leadership pays for it (the engine's `[]` otherwise).
 */
function buildLadder(len: i32, orderPtr: usize, mercenaryHp: f64, gap: f64, leadership: f64, scale: f64, outPtr: usize): bool {
  if (len == 0) return false;
  const floor = mercenaryHp * (1.0 + gap) * scale;
  const powers = gPtr(G_POWERS);
  let used: f64 = 0.0;
  for (let index = 0; index < len; index += 1) {
    const row = i32At(orderPtr, index);
    const hp = floor * f64At(powers, len - 1 - index);
    const count = Math.max(1.0, Math.floor(hp / cell(row, T_HP)));
    used += count * cell(row, T_COST);
    store<f64>(outPtr + ((<usize>index) << 3), count);
  }
  return used <= leadership;
}

/**
 * `shelterUnder(rungs, mercs)` over the `m` hired types (`G_MERCS`), only those with `mask` — every one, or
 * those with a count above 0 in `countsPtr` — counted as `mercs`; the others are written 0.
 */
function shelter(len: i32, rungsPtr: usize, m: i32, countsPtr: usize, onlyPositive: bool, outPtr: usize): void {
  const mercs = gPtr(G_MERCS);
  let floor: f64 = Infinity;
  for (let r = 0; r < len; r += 1) {
    floor = Math.min(floor, f64At(rungsPtr, r) * cell(i32At(gOrderRows, r), T_HP));
  }
  const lower = len > 0 && isFinite<f64>(floor) && floor > 0;
  for (let i = 0; i < m; i += 1) {
    const count = f64At(countsPtr, i);
    let out = count;
    if (onlyPositive && !(count > 0)) out = 0.0;
    else if (lower) {
      const hp = cell(i32At(mercs, i), T_HP);
      if (!(count * hp < floor || hp <= 0)) out = Math.max(0.0, Math.ceil(floor / hp) - 1.0);
    }
    store<f64>(outPtr + ((<usize>i) << 3), out);
  }
}

/**
 * `fitsHousing(housing, rungs, hired)` then `marchOf([...rungs, ...hired])`, the march's figures into
 * `gFigures`; answers false when the housing refuses it (no march then).
 */
function housedMarch(
  len: i32,
  rungsPtr: usize,
  m: i32,
  hiredPtr: usize,
  housed: bool,
  hL: f64,
  hA: f64,
  hD: f64,
  enemy: i32,
  searchTemple: f64,
): bool {
  const mercs = gPtr(G_MERCS);
  if (housed) {
    let leadership: f64 = 0.0;
    let authority: f64 = 0.0;
    let dominance: f64 = 0.0;
    for (let r = 0; r < len; r += 1) {
      const count = f64At(rungsPtr, r);
      if (count <= 0) continue;
      const row = i32At(gOrderRows, r);
      const used = count * cell(row, T_COST);
      const pool = <i32>cell(row, T_POOL);
      if (pool == 0) leadership += used;
      else if (pool == 1) authority += used;
      else dominance += used;
    }
    // `hired` is the fielded stacks only (a count above 0), where the rungs are every one the ladder built.
    for (let i = 0; i < m; i += 1) {
      const count = f64At(hiredPtr, i);
      if (!(count > 0)) continue;
      const row = i32At(mercs, i);
      const used = count * cell(row, T_COST);
      const pool = <i32>cell(row, T_POOL);
      if (pool == 0) leadership += used;
      else if (pool == 1) authority += used;
      else dominance += used;
    }
    if (!(leadership <= hL && authority <= hA && dominance <= hD)) return false;
  }
  let n = 0;
  for (let r = 0; r < len; r += 1) {
    store<i32>(gMarchRows + ((<usize>n) << 2), i32At(gOrderRows, r));
    store<f64>(gMarchCounts + ((<usize>n) << 3), f64At(rungsPtr, r));
    n += 1;
  }
  for (let i = 0; i < m; i += 1) {
    store<i32>(gMarchRows + ((<usize>n) << 2), i32At(mercs, i));
    store<f64>(gMarchCounts + ((<usize>n) << 3), f64At(hiredPtr, i));
    n += 1;
  }
  march(n, gMarchRows, gMarchCounts, enemy, searchTemple, gFigures);
  return true;
}

/**
 * The part of a ladder shape every depth and scale of one vector shares: the vector at `G_VECTOR` (the counts
 * already floored) fields something, `marches` is at least 1, the stock at `G_HELD` sustains every fielded
 * count that many marches (`lastsMarches`). Answers whether it does; the biggest hired stack's HP — what the
 * ladder is built above — into `gMercenaryHp`.
 */
let gMercenaryHp: f64 = 0.0;
function ladderPrelude(m: i32, marches: f64): bool {
  const mercs = gPtr(G_MERCS);
  const vector = gPtr(G_VECTOR);
  const held = gPtr(G_HELD);
  let fielded = false;
  for (let i = 0; i < m; i += 1) if (f64At(vector, i) > 0) fielded = true;
  if (!fielded || marches < 1) return false;
  for (let i = 0; i < m; i += 1) {
    const count = f64At(vector, i);
    if (count > 0 && lasts(f64At(held, i), count) < marches) return false;
  }
  let mercenaryHp: f64 = -Infinity;
  for (let i = 0; i < m; i += 1) {
    const count = f64At(vector, i);
    if (count > 0) mercenaryHp = Math.max(mercenaryHp, count * cell(i32At(mercs, i), T_HP));
  }
  gMercenaryHp = mercenaryHp;
  return true;
}

/**
 * One ladder shape once `ladderPrelude` passed: the ladder over the `len` rows at `orderPtr` (the ranking's
 * when not `learned`), the shelter, the housing, the march, the budget and (with `billed`) the bill, into
 * `rungsOut`, `shelteredOut` and `out` (six figures, then the bill's silver).
 */
function shapeInto(
  m: i32,
  len: i32,
  learned: bool,
  orderPtr: usize,
  scale: f64,
  gap: f64,
  leadership: f64,
  housed: bool,
  hL: f64,
  hA: f64,
  hD: f64,
  budgeted: bool,
  budgetPerMarch: f64,
  enemy: i32,
  searchTemple: f64,
  billed: bool,
  rungsOut: usize,
  shelteredOut: usize,
  out: usize,
): i32 {
  gOrderRows = orderPtr;
  if (!buildLadder(len, orderPtr, gMercenaryHp, gap, leadership, scale, rungsOut)) return LADDER_NONE;
  if (!learned) return LADDER_ENGINE;
  shelter(len, rungsOut, m, gPtr(G_VECTOR), false, shelteredOut);
  let fielded = false;
  for (let i = 0; i < m; i += 1) if (f64At(shelteredOut, i) > 0) fielded = true;
  if (!fielded) return LADDER_NONE;
  if (!housedMarch(len, rungsOut, m, shelteredOut, housed, hL, hA, hD, enemy, searchTemple)) return LADDER_NONE;
  for (let f = 0; f < 6; f += 1) store<f64>(out + ((<usize>f) << 3), f64At(gFigures, f));
  if (budgeted && f64At(out, 2) > budgetPerMarch) return LADDER_NONE;
  if (billed) {
    bill(len + m, gMarchRows, gMarchCounts, gFigures);
    store<f64>(out + 48, f64At(gFigures, 0));
  }
  return LADDER_SHAPE;
}

/**
 * **One ladder shape of the scorer** (`makeScorer`'s answer for a depth of 1 or more): the vector at
 * `G_VECTOR` (the counts already floored), `G_HELD` what sustains each type, the order at `G_ORDER` (`len`
 * rows; the ranking's when `learned` is 0). Answers `LADDER_NONE` where the scorer answers `null`,
 * `LADDER_ENGINE` where it would learn a rung order, else `LADDER_SHAPE` with the rungs at `G_RUNGS`, the
 * sheltered vector at `G_SHELTERED` and, at `G_OUT`, the march's six figures, then (with `billed`) the
 * rounded silver of `recoveryCosts(...).plan` over the fielded stacks, rungs first.
 */
export function ladderShape(
  m: i32,
  len: i32,
  learned: i32,
  marches: f64,
  scale: f64,
  gap: f64,
  leadership: f64,
  housed: i32,
  hL: f64,
  hA: f64,
  hD: f64,
  budgeted: i32,
  budgetPerMarch: f64,
  enemy: i32,
  searchTemple: f64,
  billed: i32,
): i32 {
  if (!ladderPrelude(m, marches)) return LADDER_NONE;
  return shapeInto(
    m,
    len,
    learned != 0,
    gPtr(G_ORDER),
    scale,
    gap,
    leadership,
    housed != 0,
    hL,
    hA,
    hD,
    budgeted != 0,
    budgetPerMarch,
    enemy,
    searchTemple,
    billed != 0,
    gPtr(G_RUNGS),
    gPtr(G_SHELTERED),
    gPtr(G_OUT),
  );
}

/**
 * **Every ladder shape of one vector** (`evaluateVector`'s grid): `ladderShape` at each of the `nDepths`
 * depths (orders at `G_ORDERS`, `G_ORDER_LEN`, `G_LEARNED`, as for `ladderFinale`) × `nGrowths` scales
 * (`G_GROWTHS`), shape `d × nGrowths + g` answered at `G_STATUS` with its rungs, sheltered vector and figures
 * at that index of `G_GRID_RUNGS`, `G_GRID_SHELTERED` (stride `types`) and `G_GRID_OUT` (stride 8).
 */
export function ladderGrid(
  m: i32,
  nDepths: i32,
  nGrowths: i32,
  marches: f64,
  gap: f64,
  leadership: f64,
  housed: i32,
  hL: f64,
  hA: f64,
  hD: f64,
  budgeted: i32,
  budgetPerMarch: f64,
  enemy: i32,
  searchTemple: f64,
): void {
  const status = gPtr(G_STATUS);
  const shapes = nDepths * nGrowths;
  if (!ladderPrelude(m, marches)) {
    for (let s = 0; s < shapes; s += 1) store<i32>(status + ((<usize>s) << 2), LADDER_NONE);
    return;
  }
  const n = <usize>max(types, 1);
  for (let d = 0; d < nDepths; d += 1) {
    const len = i32At(gPtr(G_ORDER_LEN), d);
    const learned = i32At(gPtr(G_LEARNED), d) != 0;
    const orderPtr = gPtr(G_ORDERS) + ((<usize>d * n) << 2);
    for (let g = 0; g < nGrowths; g += 1) {
      const s = d * nGrowths + g;
      const answer = shapeInto(
        m,
        len,
        learned,
        orderPtr,
        f64At(gPtr(G_GROWTHS), g),
        gap,
        leadership,
        housed != 0,
        hL,
        hA,
        hD,
        budgeted != 0,
        budgetPerMarch,
        enemy,
        searchTemple,
        true,
        gPtr(G_GRID_RUNGS) + ((<usize>s * n) << 3),
        gPtr(G_GRID_SHELTERED) + ((<usize>s * n) << 3),
        gPtr(G_GRID_OUT) + ((<usize>s * 8) << 3),
      );
      store<i32>(status + ((<usize>s) << 2), answer);
    }
  }
}

/**
 * **The final march's ladder grid** (`finaleFor`'s loop over depths × growths): the leftovers are the hired
 * types with a count above 0 at `G_VECTOR`, `nDepths` depths at `G_DEPTHS` (their orders at `G_ORDERS`,
 * `G_ORDER_LEN`, learned or the ranking's per `G_LEARNED`), `nGrowths` growths at `G_GROWTHS`. The best march
 * by damage (the first on a tie) under `budget` is written — rungs at `G_RUNGS`, the sheltered leftovers at
 * `G_SHELTERED` (0 for the rest), figures at `G_OUT` — and its index `depth × nGrowths + growth` answered;
 * −1 when none, −2 when the engine must run the grid (a rung order would be learned in it).
 */
export function ladderFinale(
  m: i32,
  nDepths: i32,
  nGrowths: i32,
  gap: f64,
  leadership: f64,
  housed: i32,
  hL: f64,
  hA: f64,
  hD: f64,
  budget: f64,
  enemy: i32,
  searchTemple: f64,
): i32 {
  const mercs = gPtr(G_MERCS);
  const leftovers = gPtr(G_VECTOR);
  let leftoverHp: f64 = -Infinity;
  for (let i = 0; i < m; i += 1) {
    const count = f64At(leftovers, i);
    if (count > 0) leftoverHp = Math.max(leftoverHp, count * cell(i32At(mercs, i), T_HP));
  }
  const n = <usize>max(types, 1);
  const outRungs = gPtr(G_RUNGS);
  const outSheltered = gPtr(G_SHELTERED);
  const out = gPtr(G_OUT);
  let best = -1;
  let bestDamage: f64 = 0.0;
  for (let d = 0; d < nDepths; d += 1) {
    const len = i32At(gPtr(G_ORDER_LEN), d);
    const learned = i32At(gPtr(G_LEARNED), d) != 0;
    gOrderRows = gPtr(G_ORDERS) + ((<usize>d * n) << 2);
    for (let g = 0; g < nGrowths; g += 1) {
      const growth = f64At(gPtr(G_GROWTHS), g);
      if (!buildLadder(len, gOrderRows, leftoverHp, gap, leadership, growth, gWorkRungs)) continue;
      if (!learned) return -2;
      shelter(len, gWorkRungs, m, leftovers, true, gWorkShelter);
      let any = false;
      for (let i = 0; i < m; i += 1) if (f64At(gWorkShelter, i) > 0) any = true;
      if (!any) continue;
      if (!housedMarch(len, gWorkRungs, m, gWorkShelter, housed != 0, hL, hA, hD, enemy, searchTemple)) continue;
      if (f64At(gFigures, 2) > budget) continue;
      const damage = f64At(gFigures, 0);
      if (best < 0 || damage > bestDamage) {
        best = d * nGrowths + g;
        bestDamage = damage;
        memory.copy(outRungs, gWorkRungs, (<usize>len) << 3);
        memory.copy(outSheltered, gWorkShelter, (<usize>m) << 3);
        memory.copy(out, gFigures, 6 << 3);
      }
    }
  }
  return best;
}


// ---- the sheltered raise (`raise.ts` / `exact.ts` of `src/ui/sections/march`; S-147) ----------------------

/**
 * **Which count every hired stack is raised to** (S-147): `raisedCounts` and `exactRaise` of the March's own
 * modules, in the kernel, so the app can price **every position at once** instead of one player's press at a
 * time. It is the destination `docs/plans/best-v2.md` §3 named for `src/engine/exact.ts`, which is the same
 * box search this section runs.
 *
 * The five positions are two questions and one box:
 *
 *  - `RAISE_TENS` · `RAISE_MOST` promise **units** — every live stack of a pool as high as the troops still
 *    shelter it, paid out of the spare housing from the bottom of the kill order up, rounded to a chunk of ten
 *    or exact (`raiseUnits`);
 *  - `RAISE_V2` · `RAISE_SAFE` · `RAISE_TIGHT` promise **damage**, answered exhaustively (`raiseSearch`): the
 *    climb (`raiseClimb`) is the seed, `RAISE_SAFE` may not burn more authority chunks than that seed and
 *    `RAISE_TIGHT` not more than the plan's own counts, and the box is walked whole where it fits and searched
 *    to convergence where it does not.
 *
 * **The box carries only what a bound can accept** (investigation 0026, 2026-10-12; experiments 216, 218). A
 * slot's ceiling is `min(shelter ceiling, stock)` **clamped by the two bounds every vector of the box is
 * already held to** — the pool's spare housing, and, for `Tight`, the mercenary stack's own `10·⌈from / 10⌉`
 * chunk top — so a position no longer spends its box on vectors it will refuse. The clamps remove **only
 * refused vectors**, so nothing a return can be measured against moves; a box they pull under `walkCap` is
 * answered by a full walk, which is the optimum of the bounds' own feasible set. On the owner's live export
 * that turns 333 of the 418 boxes the multistart search used to take into walks, for 43.9 % of the raise's own
 * wall. See the slot loop in `raise()` for the two derivations.
 *
 * **The score is the march's worst opening, read the way the March reads it** — `applyCounts`' own battle:
 * total HP descending with **the base march's own stack order** breaking a tie (`T_ORDER`), which is the one
 * place the app's two replays disagree (`docs/plans/best-v2.md` §5). Everything else — `hitDamage`, the attack
 * order, the enemy-first journal — is `battle`'s own arithmetic, unchanged.
 *
 * **`RAISE_TIGHT` ranks by the owner's rating, not by damage alone** (owner 2026-10-07, experiment 188): a
 * vector scores `rate(as is, {damage, silver, gold, hired})` over the table's rates (`raiseRating`), so an
 * extra unit is taken only when its damage is worth the silver, gold and hired burn it adds. The memo still
 * holds what a vector fights for — the position does not change that — and the rating is read off it.
 *
 * The answer is the **merge the March draws**, `{...raisedCounts, ...exactRaise}`, written as a count per type.
 */

/** The five positions, as `src/engine/fast.ts` numbers them (`RAISE_*`). */
export const RAISE_OFF: i32 = 0;
export const RAISE_TENS: i32 = 1;
export const RAISE_MOST: i32 = 2;
export const RAISE_V2: i32 = 3;
export const RAISE_SAFE: i32 = 4;
export const RAISE_TIGHT: i32 = 5;
/**
 * **`Tight (old)`: the same box, cap and seed as `RAISE_TIGHT`, ranked on damage alone** — the position as it
 * shipped before experiment 188, kept beside the rated one so the owner can compare the two (2026-10-07: *"add
 * tight-old using previous way to compute tight (only added damage) so we can compare"*). It differs from
 * `RAISE_TIGHT` by one fact, `rRated`, and nothing else.
 */
export const RAISE_TIGHT_DAMAGE: i32 = 6;

/** Either `Tight`: the two positions that start at, and are capped by, the plan's own counts. */
@inline function isTight(mode: i32): bool {
  return mode == RAISE_TIGHT || mode == RAISE_TIGHT_DAMAGE;
}

/** `raise.ts`'s own two bounds on the climb: how many counts a sweep samples, and how many sweeps it makes. */
const CLIMB_SAMPLES: f64 = 16.0;
const CLIMB_PASSES: i32 = 3;

/** `Number.MAX_SAFE_INTEGER`, the cap of a type the account may hire without limit (`?? MAX_SAFE_INTEGER`). */
const MAX_SAFE: f64 = 9007199254740991.0;

/** `CHUNK` of `src/engine/recovery.ts` — the ten units a revival works in. */
const CHUNK_TEN: f64 = 10.0;

// One scratch per thing the raise works on, reserved by `raiseAlloc` on the first call over an instance.
let rReady: bool = false;
let rRows: usize = 0; // i32 × types: each type's own row, the scorer's row list
let rBase: usize = 0; // f64 × types: the plan's own counts, the march everything is measured against
let rCaps: usize = 0; // f64 × types: the stock, `MAX_SAFE` where the account may hire without limit
let rSeed: usize = 0; // f64 × types: `raisedCounts`' answer — the climb for a damage position, units otherwise
let rHeld: usize = 0; // f64 × types: the search's held vector — every stack the search does not walk
let rWork: usize = 0; // f64 × types: the candidate a score is asked about
let rPoint: usize = 0; // f64 × types: the search's current vector, per movable slot
let rFound: usize = 0; // f64 × types: the best vector the search has found
let rFrom: usize = 0; // f64 × types: a slot's floor — the plan's own count
let rTo: usize = 0; // f64 × types: a slot's ceiling — `min(shelter ceiling, owned stock)`
let rClimb: usize = 0; // f64 × types: the climb's own working vector for one pool
let rSlots: usize = 0; // i32 × rN: the types the search may move, in the base march's own order
let rSlotOf: usize = 0; // i32 × types: a type's slot number, −1 when it cannot move
let rOrder: usize = 0; // i32 × types: the type at base-order position `i` (the inverse of `T_ORDER`)
let rBases: i32 = 0; // how many stacks the base march fields: the width of `rOrder`
let rN: i32 = 0; // how many slots the search may move
let rSpace: f64 = 0; // the vectors in the box
let rHow: i32 = 0; // 0 no search ran, 1 walked whole, 2 searched to convergence
let rScored: f64 = 0; // how many vectors the search's own scorer was asked about
let rCap: f64 = Infinity; // the burn budget, `Infinity` for none
let rWalkCap: f64 = 0; // a box of at most this many vectors is walked whole
let rRestarts: i32 = 0; // seeded starts the multistart search takes
let rSweeps: i32 = 0; // a sweep that improves nothing has converged
let rState: f64 = 0; // the restart generator's own state
let rBest: f64 = 0; // the best score the search has found
let rRated: bool = false; // whether a vector is ranked by the owner's rating and not by damage (`RAISE_TIGHT`)
let rAsDamage: f64 = 0; // the plan's own march: its damage,
let rAsSilver: f64 = 0; // its silver,
let rAsGold: f64 = 0; // its gold
let rAsHired: f64 = 0; // and its hired burn, what `raiseRating` measures against
let rAuth: i32 = 0; // the mercenaries' position, and whether its pool is walked
let rDom: i32 = 0; // the monsters'

/**
 * **The census** (W18 P0.2, experiment 196): what one `raise()` spent its time on — the battles, the ratings
 * (and how many of those a memo hit asked for), the kill orders by caller. Profile build only: the `profile`
 * target defines `CENSUS` (`kernel/asconfig.json`), and without it `isDefined(CENSUS)` folds every count
 * away, so the release wasm is the one it was. Read by `raiseCensus`; the stats block `raise` writes is untouched.
 */
let cBattles: f64 = 0; // calls to `raiseScore`
let cRatings: f64 = 0; // calls to `raiseRating`
let cRatingsOnHit: f64 = 0; // of those, the ones a memo hit asked for
let cKillOrdersScore: f64 = 0; // `killOrderBy` from `raiseScore`
let cKillOrdersRating: f64 = 0; // `killOrderBy` from `raiseRating` and the plan's own bill
/** `killOrderBy` from the sizer (`sizerScore`, `buildStacks`): the instance's own total, never reset. */
let cKillOrdersSizer: f64 = 0;
/**
 * **The rating census** (W22, experiment 205): how much of a rating's kill order and bill repeats the work just
 * before it. `cSameAsScore` counts ratings that ask for the counts, bit for bit, of the last `raiseScore`;
 * `cMoved0..3` the types that changed between consecutive ratings (0, 1, 2, 3 or more); `cRecStacks` the stacks
 * `recoveryOf` bills and `cRecSame` those whose type had the same count in its previous call.
 */
let cSameAsScore: f64 = 0;
let cMoved0: f64 = 0;
let cMoved1: f64 = 0;
let cMoved2: f64 = 0;
let cMoved3: f64 = 0;
let cRecStacks: f64 = 0;
let cRecSame: f64 = 0;
let cScoreLast: usize = 0; // f64 × types: the counts of the last `raiseScore`
let cRatePrev: usize = 0; // f64 × types: the counts of the previous rating
let cRecPrev: usize = 0; // f64 × types: each type's count in the previous `recoveryOf`, −1 when not fielded
let cScoreSeen = false;
let cRateSeen = false;
let cRecSeen = false;

/**
 * **The score memo** (W16 B, `BoxMemo` of `src/engine/exact.ts`): one `f64` a vector of the box, indexed by
 * the vector read in mixed radix over the slots, `NaN` where no battle has been fought. It is the instance's,
 * and an instance is one base march (`src/kernel/raise.ts`), so the three exhaustive positions of a march read
 * the same memo — kept while the box is the same box (the held vector and every slot's range), cleared when it
 * is not. A box wider than `MEMO_CAP` is searched without one.
 */
const MEMO_CAP: f64 = 4194304.0;
let rMemoMem: usize = 0; // the region reserved for the memo, 0 until a box first needs one
let rMemoRoom: f64 = 0; // how many entries that region holds
let rMemo: usize = 0; // f64 × rMemoSize: what each vector fought for, `NaN` for one not yet fought; 0 when off
let rMemoSize: f64 = 0; // the box the memo describes, 0 when it describes none
let rMemoHeld: usize = 0; // f64 × types: the held vector the memo was filled under
let rMemoFrom: usize = 0; // f64 × types: each slot's floor, as it was
let rMemoTo: usize = 0; // f64 × types: each slot's ceiling, as it was
let rMemoSlots: usize = 0; // i32 × types: the slots, as they were
let rMemoN: i32 = -1; // how many there were

/**
 * **The point, slots only** (W16 E2a). Between two vectors of one search only the slots move, so what the
 * held stacks contribute — their entries of `rWork`, their burn, their housing per pool — is laid down once
 * a `raise()` (`raisePrime`) and each vector writes and adds its slots' own terms. Exact because every term
 * is an integer and every sum stays under 2^53, so the summation order cannot move a bit; a box where that
 * cannot be shown (a custom mercenary cost of 2.5, say) keeps the whole-roster point (`raisePointWhole`).
 */
let rFast: bool = false; // whether this box takes the slots-only point
let rSlotFrom: usize = 0; // f64 × rN: each slot's floor
let rSlotCost: usize = 0; // f64 × rN: each slot's cost
let rSlotPool: usize = 0; // i32 × rN: each slot's pool
let rSlotStride: usize = 0; // i32 × rN: each slot's weight in the memo index, 0 when the box has no memo
let rHeldBurn: f64 = 0; // Σ chunks over the held authority stacks
let rHeldUsed1: f64 = 0; // Σ count × cost over the held authority stacks
let rHeldUsed2: f64 = 0; // Σ count × cost over the held dominance stacks
let rAt: i32 = 0; // the memo index of the last point scored (read by `raiseProbe`)
let rPointAt: i32 = 0; // the memo index of `rPoint`, kept as its slots move (`raiseSet`)
let rPointBurn: f64 = 0; // Σ chunks over `rPoint`'s authority slots, kept the same way
let rForceWhole: bool = false; // test hook: every box takes the whole-roster point
/**
 * **The rating memo** (experiment 337): beside each damage the memo holds, the rating `Tight` read off it, `NaN`
 * until it is read. A vector's rating is as pure a function of the vector as its damage (the as-is march it is
 * rated against is the instance's own base), so a memo hit costs a load rather than a kill order and a bill.
 */
let rMemoRateMem: usize = 0; // the region reserved for the ratings, as large as the memo's
let rMemoRate: usize = 0; // f64 × rMemoSize: each vector's rating, `NaN` where none was read; 0 when off

/**
 * **The wide memo** (experiments 271/337): a box wider than `MEMO_CAP` has no dense memo, and its search still
 * scores the same vectors many times over (the pairwise grids of every restart). A direct-mapped table of
 * `H_SIZE` entries keyed on the vector's mixed-radix index over the slots (`rPointKey`, exact while the box is
 * under 2^53) keeps the last vector seen at each slot with its damage and rating. A collision overwrites, so it
 * can only miss, never answer for another vector; the generation (`hCur`) clears it a `raise()`.
 */
const H_BITS: i32 = 16;
const H_SIZE: i32 = 1 << H_BITS;
let hKeys: usize = 0; // f64 × H_SIZE: the vector each entry holds
let hVals: usize = 0; // f64 × H_SIZE: what it fought for
let hRates: usize = 0; // f64 × H_SIZE: its rating, `NaN` where none was read
let hGen: usize = 0; // i32 × H_SIZE: the `raise()` that wrote it
let hCur: i32 = 0;
let hOn: bool = false; // whether this box reads the wide memo
let rKeyStride: usize = 0; // f64 × rN: each slot's weight in the wide key
let rPointKey: f64 = 0; // the wide key of `rPoint`, kept as its slots move (`raiseSet`)

/** Reserve the raise's scratch, once per instance. */
function raiseAlloc(): void {
  if (rReady) return;
  rReady = true;
  const n = <usize>max(types, 1);
  rRows = heap.alloc(n << 2);
  for (let t = 0; t < types; t += 1) store<i32>(rRows + ((<usize>t) << 2), t);
  rBase = heap.alloc(n << 3);
  rCaps = heap.alloc(n << 3);
  rSeed = heap.alloc(n << 3);
  rHeld = heap.alloc(n << 3);
  rWork = heap.alloc(n << 3);
  rPoint = heap.alloc(n << 3);
  rFound = heap.alloc(n << 3);
  rFrom = heap.alloc(n << 3);
  rTo = heap.alloc(n << 3);
  rClimb = heap.alloc(n << 3);
  rSlots = heap.alloc(n << 2);
  rkType = heap.alloc(n << 2);
  rkCount = heap.alloc(n << 3);
  rkHp = heap.alloc(n << 3);
  rkLast = heap.alloc(n << 3);
  if (isDefined(CENSUS)) {
    cScoreLast = heap.alloc(n << 3);
    cRatePrev = heap.alloc(n << 3);
    cRecPrev = heap.alloc(n << 3);
  }
  rSlotOf = heap.alloc(n << 2);
  rOrder = heap.alloc(n << 2);
  rMemoHeld = heap.alloc(n << 3);
  rMemoFrom = heap.alloc(n << 3);
  rMemoTo = heap.alloc(n << 3);
  rMemoSlots = heap.alloc(n << 2);
  rSlotFrom = heap.alloc(n << 3);
  rSlotCost = heap.alloc(n << 3);
  rSlotPool = heap.alloc(n << 2);
  rSlotStride = heap.alloc(n << 2);
  rKeyStride = heap.alloc(n << 3);
}

/**
 * **The memo this search reads** — the one already filled when the box is the box it was filled for, a
 * cleared one otherwise, and none (`rMemo` 0) when the box is wider than `MEMO_CAP`. The region is reserved
 * at the widest box the instance has met (the heap only grows), and a re-fill clears only what it uses.
 */
function raiseMemo(): void {
  if (rSpace > MEMO_CAP) {
    rMemo = 0;
    rMemoRate = 0;
    rMemoSize = 0;
    return;
  }
  let same = rMemo != 0 && rMemoSize == rSpace && rMemoN == rN;
  for (let t = 0; same && t < types; t += 1) same = f64At(rMemoHeld, t) == f64At(rHeld, t);
  for (let s = 0; same && s < rN; s += 1) {
    const t = i32At(rSlots, s);
    same =
      i32At(rMemoSlots, s) == t && f64At(rMemoFrom, t) == f64At(rFrom, t) && f64At(rMemoTo, t) == f64At(rTo, t);
  }
  if (same) return;

  if (rSpace > rMemoRoom) {
    rMemoMem = heap.alloc((<usize>rSpace) << 3);
    rMemoRateMem = heap.alloc((<usize>rSpace) << 3);
    rMemoRoom = rSpace;
  }
  rMemo = rMemoMem;
  rMemoRate = rMemoRateMem;
  const size = <i32>rSpace;
  for (let i = 0; i < size; i += 1) {
    store<f64>(rMemo + ((<usize>i) << 3), NaN);
    store<f64>(rMemoRate + ((<usize>i) << 3), NaN);
  }
  rMemoSize = rSpace;
  rMemoN = rN;
  memory.copy(rMemoHeld, rHeld, (<usize>types) << 3);
  memory.copy(rMemoFrom, rFrom, (<usize>types) << 3);
  memory.copy(rMemoTo, rTo, (<usize>types) << 3);
  memory.copy(rMemoSlots, rSlots, (<usize>rN) << 2);
}

@inline function countAt(at: usize, t: i32): f64 {
  return f64At(at, t);
}

@inline function hpPer(t: i32): f64 {
  return cell(t, T_HP);
}

@inline function costPer(t: i32): f64 {
  return cell(t, T_COST);
}

/** 0 leadership, 1 authority, 2 dominance. */
@inline function poolPer(t: i32): i32 {
  return <i32>cell(t, T_POOL);
}

/** The type's place in the base march's own stack order — the tie `applyCounts` breaks by (`T_ORDER`). */
@inline function orderPer(t: i32): i32 {
  return <i32>cell(t, T_ORDER);
}

/** The housing a pool pays for what it fields. */
@inline function housingOf(pool: i32): f64 {
  return pool == 1 ? header(H_HOUSING_AUTHORITY) : header(H_HOUSING_DOMINANCE);
}

/** Whether this pool is one the exhaustive positions walk. */
@inline function walkedPool(pool: i32): bool {
  return pool == 1 ? rAuth >= RAISE_V2 : pool == 2 ? rDom >= RAISE_V2 : false;
}

/** The position a pool stands on. */
@inline function modeOf(pool: i32): i32 {
  return pool == 1 ? rAuth : rDom;
}

/** `raise.ts`'s `shelterCeiling`: the most units of a type that sit **strictly** under the troop floor. */
@inline function raiseCeiling(floor: f64, hp: f64): f64 {
  if (!(floor > 0) || !(hp > 0)) return 0.0;
  return Math.max(0.0, Math.ceil(floor / hp) - 1.0);
}

/**
 * **The march's worst opening for one count vector** — `applyCounts`' own replay: the fielded stacks in
 * total HP order with the base march's stack order breaking a tie (`T_ORDER`), the attack order as
 * `attackOrder` builds it, and the enemy-first journal's total.
 */
function raiseScore(countsPtr: usize): f64 {
  if (isDefined(CENSUS)) {
    cBattles += 1.0;
    cKillOrdersScore += 1.0;
    memory.copy(cScoreLast, countsPtr, (<usize>types) << 3);
    cScoreSeen = true;
  }
  const k = raiseKillOrder(countsPtr);
  if (isDefined(KILL_CHECK)) killOrderCheck(k, countsPtr);
  attackOrderOf(k);
  return journalDamage(k, false);
}

/**
 * **The kill order, kept** (W18 P2.1): a vector the search scores differs from the last one by a slot or two,
 * so the roster `raiseScore` last fought is kept — its own copy, which nothing else writes — with the counts
 * it was built from, and a changed type's stack is taken out and put back at its place. `killOrderBy` sorts
 * by total HP descending, then `T_ORDER` ascending, then row order (its insertion sort is stable, and the row
 * of type `t` is `t`): one key, so the stack's place under that key is the place the sort gives it, and the
 * roster comes out bit for bit the same (`killOrderCheck`). Rebuilt whole at the start of a `raise()`, when
 * more than `KEEP_MOVES` types changed, and when an HP or a rank is NaN (the sort then follows no key).
 */
let rkType: usize = 0; // i32 × types: the roster, kill order
let rkCount: usize = 0; // f64 × types: its counts
let rkHp: usize = 0; // f64 × types: its total HP
let rkLast: usize = 0; // f64 × types: the counts it was built from
let rkK: i32 = -1; // its length, −1 when there is none to start from
const KEEP_MOVES = 4;

/** `killOrderBy(types, rRows, countsPtr, T_ORDER)` into `stackType`/`stackCount`/`stackHp`, from the kept roster. */
function raiseKillOrder(countsPtr: usize): i32 {
  if (rkK >= 0) {
    let moves = 0;
    let kept = true;
    for (let t = 0; t < types && kept; t += 1) {
      const at = (<usize>t) << 3;
      const bits = load<i64>(countsPtr + at);
      if (bits == load<i64>(rkLast + at)) continue;
      moves += 1;
      kept = moves <= KEEP_MOVES && raiseMove(t, load<f64>(rkLast + at), load<f64>(countsPtr + at));
      store<i64>(rkLast + at, bits);
    }
    if (kept) {
      memory.copy(stackType, rkType, (<usize>rkK) << 2);
      memory.copy(stackCount, rkCount, (<usize>rkK) << 3);
      memory.copy(stackHp, rkHp, (<usize>rkK) << 3);
      return rkK;
    }
  }
  const k = killOrderBy(types, rRows, countsPtr, T_ORDER);
  memory.copy(rkType, stackType, (<usize>k) << 2);
  memory.copy(rkCount, stackCount, (<usize>k) << 3);
  memory.copy(rkHp, stackHp, (<usize>k) << 3);
  memory.copy(rkLast, countsPtr, (<usize>types) << 3);
  rkK = k;
  for (let s = 0; s < k; s += 1) {
    const hp = f64At(rkHp, s);
    const rank = cell(i32At(rkType, s), T_ORDER);
    if (hp != hp || rank != rank) rkK = -1;
  }
  return k;
}

/** Type `t`'s stack in the kept roster from `before` units to `after`; false when it cannot be placed by key. */
function raiseMove(t: i32, before: f64, after: f64): bool {
  if (before > 0) {
    let i = 0;
    while (i < rkK && i32At(rkType, i) != t) i += 1;
    if (i == rkK) return false;
    const tail = <usize>(rkK - i - 1);
    memory.copy(rkType + ((<usize>i) << 2), rkType + ((<usize>(i + 1)) << 2), tail << 2);
    memory.copy(rkCount + ((<usize>i) << 3), rkCount + ((<usize>(i + 1)) << 3), tail << 3);
    memory.copy(rkHp + ((<usize>i) << 3), rkHp + ((<usize>(i + 1)) << 3), tail << 3);
    rkK -= 1;
  }
  if (!(after > 0)) return true;
  const hp = after * cell(t, T_HP);
  const rank = cell(t, T_ORDER);
  if (hp != hp || rank != rank) return false;
  let p = 0;
  while (p < rkK) {
    const prevHp = f64At(rkHp, p);
    if (hp > prevHp) break;
    if (hp == prevHp) {
      const other = i32At(rkType, p);
      const prevRank = cell(other, T_ORDER);
      if (prevRank > rank || (prevRank == rank && other > t)) break;
    }
    p += 1;
  }
  const tail = <usize>(rkK - p);
  memory.copy(rkType + ((<usize>(p + 1)) << 2), rkType + ((<usize>p) << 2), tail << 2);
  memory.copy(rkCount + ((<usize>(p + 1)) << 3), rkCount + ((<usize>p) << 3), tail << 3);
  memory.copy(rkHp + ((<usize>(p + 1)) << 3), rkHp + ((<usize>p) << 3), tail << 3);
  store<i32>(rkType + ((<usize>p) << 2), t);
  store<f64>(rkCount + ((<usize>p) << 3), after);
  store<f64>(rkHp + ((<usize>p) << 3), hp);
  rkK += 1;
  return true;
}

/**
 * **The kill order's shadow check** (W18 P2.1, written before the incremental kill order it guards): the
 * roster the raise is about to fight — `k` and `stackType`/`stackCount`/`stackHp` — against a fresh
 * `killOrderBy` of the same counts into scratch, bit for bit, trapping on any difference. Compiled only when
 * `KILL_CHECK` is defined, which `tests/kernel/kill-order.test.ts` adds on top of the profile target; the
 * release and profile builds carry none of it.
 */
let kcType: usize = 0; // i32 scratch: the fresh kill order's types,
let kcCount: usize = 0; // f64: counts,
let kcHp: usize = 0; // f64: and total HP
let cKillChecks: f64 = 0; // checks the last `raise()` passed (census slot 6)

function killOrderCheck(k: i32, countsPtr: usize): void {
  const liveType = stackType;
  const liveCount = stackCount;
  const liveHp = stackHp;
  stackType = kcType;
  stackCount = kcCount;
  stackHp = kcHp;
  const fresh = killOrderBy(types, rRows, countsPtr, T_ORDER);
  stackType = liveType;
  stackCount = liveCount;
  stackHp = liveHp;
  if (fresh != k) unreachable();
  for (let i = 0; i < k; i += 1) {
    if (i32At(kcType, i) != i32At(stackType, i)) unreachable();
    if (load<i64>(kcCount + ((<usize>i) << 3)) != load<i64>(stackCount + ((<usize>i) << 3))) unreachable();
    if (load<i64>(kcHp + ((<usize>i) << 3)) != load<i64>(stackHp + ((<usize>i) << 3))) unreachable();
  }
  cKillChecks += 1.0;
}

/** `burnOf`: Σ chunks(n) over the **authority** stacks — a property of the counts and not of the fight. */
function raiseBurn(countsPtr: usize): f64 {
  let burned: f64 = 0.0;
  for (let t = 0; t < types; t += 1) {
    if (poolPer(t) != 1) continue;
    burned += chunks(max(0.0, f64At(countsPtr, t)));
  }
  return burned;
}

/**
 * **The owner's rating of one vector against the plan's own march** (experiment 188, owner 2026-10-07: `Tight`
 * should trade better, not only hit harder): `rate(asIs, {damage, silver, gold, hired}, markerRates)` of
 * `rating.ts`, its operations in its order so the floats are the research copy's own. `damage` is what the
 * vector fights for (the memo's figure), the bill is the counts' own — the recovery of the stacks in the
 * march's kill order (`recoveryOf`) and the authority chunks (`raiseBurn`). The seed rates exactly 0.
 */
function raiseRating(damage: f64): f64 {
  if (isDefined(CENSUS)) {
    cRatings += 1.0;
    cKillOrdersRating += 1.0;
    if (cScoreSeen) {
      let same = true;
      for (let t = 0; t < types && same; t += 1) {
        const at = (<usize>t) << 3;
        if (load<i64>(rWork + at) != load<i64>(cScoreLast + at)) same = false;
      }
      if (same) cSameAsScore += 1.0;
    }
    if (cRateSeen) {
      let moved = 0;
      for (let t = 0; t < types; t += 1) {
        const at = (<usize>t) << 3;
        if (load<i64>(rWork + at) != load<i64>(cRatePrev + at)) moved += 1;
      }
      if (moved == 0) cMoved0 += 1.0;
      else if (moved == 1) cMoved1 += 1.0;
      else if (moved == 2) cMoved2 += 1.0;
      else cMoved3 += 1.0;
    }
    memory.copy(cRatePrev, rWork, (<usize>types) << 3);
    cRateSeen = true;
  }
  const k = killOrderBy(types, rRows, rWork, T_ORDER);
  recoveryOf(k);
  let score = rAsDamage > 0 ? ((damage - rAsDamage) / rAsDamage) * 100.0 : 0.0;
  score += saved(rAsSilver, bSilver) / header(H_RATE_SILVER);
  score += saved(rAsGold, bGold) / header(H_RATE_GOLD);
  score += saved(rAsHired, raiseBurn(rWork)) / header(H_RATE_HIRED);
  return score;
}

/** `poolUsage`: Σ count × cost over one pool's types, in row order. */
function raiseUsed(countsPtr: usize, pool: i32): f64 {
  let used: f64 = 0.0;
  for (let t = 0; t < types; t += 1) {
    if (poolPer(t) != pool) continue;
    used += f64At(countsPtr, t) * costPer(t);
  }
  return used;
}

/** `troopFloor`: the lowest living troop stack's total HP, or −1 when the march fields no troop at all. */
function raiseFloor(): f64 {
  let low: f64 = Infinity;
  for (let t = 0; t < types; t += 1) {
    if (poolPer(t) != 0) continue;
    const count = countAt(rBase, t);
    if (!(count > 0)) continue;
    low = min(low, count * hpPer(t));
  }
  return low > 0 && low < Infinity ? low : -1.0;
}

/** Copy the plan's own counts into `dst`. */
function raiseBaseInto(dst: usize): void {
  memory.copy(dst, rBase, (<usize>types) << 3);
}

/**
 * **A pool's units answer** (`raisedCounts`'s arithmetic half): every live stack as high as the shelter and
 * the stock allow, paid out of the spare housing **from the bottom of the kill order up** — the last to fall
 * strikes most, which is the stack that pool would spend its spare on. Writes into `dst`, answers whether it
 * moved anything.
 */
function raiseUnits(pool: i32, mode: i32, floor: f64, dst: usize): bool {
  // What the march has already spent comes off the stacks it is raising; the capacity is the request's own.
  let spare = Math.max(0.0, housingOf(pool) - raiseUsed(rBase, pool));
  let moved = false;
  for (let i = rBases - 1; i >= 0; i -= 1) {
    const t = i32At(rOrder, i);
    if (poolPer(t) != pool) continue;
    const count = countAt(rBase, t);
    if (!(count > 0)) continue;
    const cost = costPer(t);
    const allowed = Math.min(raiseCeiling(floor, hpPer(t)), f64At(rCaps, t));
    // **The tens rule rounds the count and not only the ceiling**: a stock of 83 is a cap like any other.
    const wanted = mode == RAISE_TENS ? Math.floor(allowed / CHUNK_TEN) * CHUNK_TEN : allowed;
    if (!(wanted > count)) continue;
    // A type that costs nothing is bounded by its ceiling alone (`unitsForTarget` drops a non-positive cost).
    const room = cost > 0 ? Math.floor(spare / cost) : MAX_SAFE;
    const next = Math.min(wanted, count + room);
    if (!(next > count)) continue;
    spare -= (next - count) * cost;
    store<f64>(dst + ((<usize>t) << 3), next);
    moved = true;
  }
  return moved;
}

/** The candidate `at` with stack `t` at `n`, scored — or `-Infinity` when its pool cannot pay for it (`fits`). */
function raiseTry(pool: i32, t: i32, n: f64, at: usize): f64 {
  memory.copy(rWork, at, (<usize>types) << 3);
  store<f64>(rWork + ((<usize>t) << 3), n);
  if (raiseUsed(rWork, pool) > housingOf(pool)) return -Infinity;
  return raiseScore(rWork);
}

/**
 * `climbedCounts`: the sampled coordinate climb — the seed of every exhaustive position, the vector the
 * search falls back to, and the march the March draws while it runs. One stack at a time, two samples a
 * coarse step and a step-1 refinement either side of the winner, up to three sweeps; **only improvements are
 * ever taken**, so it can never lose the damage it started from.
 */
function raiseClimb(pool: i32, floor: f64, dst: usize): bool {
  const counts = rClimb;
  raiseBaseInto(counts);
  let best = raiseScore(counts);
  let moved = false;
  for (let pass = 0; pass < CLIMB_PASSES; pass += 1) {
    let improved = false;
    // From the bottom of the kill order up (`most`'s own order).
    for (let i = rBases - 1; i >= 0; i -= 1) {
      const t = i32At(rOrder, i);
      if (poolPer(t) != pool) continue;
      if (!(countAt(rBase, t) > 0)) continue;
      const from = countAt(counts, t);
      const to = Math.min(raiseCeiling(floor, hpPer(t)), f64At(rCaps, t));
      if (!(to > from)) continue;

      let winner = from;
      let winnerDamage = best;
      const step = Math.max(1.0, Math.ceil((to - from) / CLIMB_SAMPLES));
      let last = from;
      let n = from + step;
      while (n <= to) {
        const damage = raiseTry(pool, t, n, counts);
        if (damage > winnerDamage) {
          winner = n;
          winnerDamage = damage;
        }
        last = n;
        n += step;
      }
      if (last != to) {
        const damage = raiseTry(pool, t, to, counts);
        if (damage > winnerDamage) {
          winner = to;
          winnerDamage = damage;
        }
      }
      if (winner > from) {
        let refined = Math.max(from + 1.0, winner - step);
        const refinedTo = Math.min(to, winner + step);
        while (refined <= refinedTo) {
          const damage = raiseTry(pool, t, refined, counts);
          if (damage > winnerDamage) {
            winner = refined;
            winnerDamage = damage;
          }
          refined += 1.0;
        }
      }
      if (winner > from) {
        store<f64>(counts + ((<usize>t) << 3), winner);
        best = winnerDamage;
        improved = true;
        moved = true;
      }
    }
    if (!improved) break;
  }
  /**
   * **Only this pool's stacks** — the merge is per pool, exactly as `raisedCounts` merges what each
   * `climbedCounts` answers (`Object.assign(out, climbed)`): the authority climb runs first and the
   * dominance one after it, and a whole-vector copy here would put the second pool's answer back over the
   * first's. What it costs is nothing: an unmoved stack of this pool holds the plan's own count in `counts`
   * already, so writing it is writing what is there.
   */
  if (moved) {
    for (let i = 0; i < rBases; i += 1) {
      const t = i32At(rOrder, i);
      if (poolPer(t) != pool) continue;
      store<f64>(dst + ((<usize>t) << 3), f64At(counts, t));
    }
  }
  return moved;
}

/** One pool's seed: the units answer, or the climb where the position is one of the three exhaustive ones. */
function raisePool(pool: i32, mode: i32, floor: f64, dst: usize): bool {
  if (mode >= RAISE_V2) return raiseClimb(pool, floor, dst);
  return raiseUnits(pool, mode, floor, dst);
}

/**
 * **The candidate the search is standing on**: the held vector with every slot's own count over it, then the
 * two bounds `exactSearch`'s scorer keeps — the housing over **every unit of the pool** (never only the
 * movable ones, which is the bug the plan's first draft was built on) and the burn budget of a capped
 * position, which refuses an over-budget vector exactly as the housing refuses one.
 */
function raisePointScore(): f64 {
  // **Counted here and not at the battle**: the engine counts what its scorer was *asked* about
  // (`counting` in `src/engine/exact.ts`), a vector the housing refuses included — so a kernel that
  // counted only the battles would report a different cost for the same search.
  rScored += 1.0;
  return rFast ? raisePointSlots(rMemo) : raisePointWhole(rMemo);
}

/**
 * The point over the slots alone (`rFast`): `rWork` already holds the held vector (`raisePrime`), so only the
 * slots' entries are written, and the burn, the memo index and the two housings are the held sums plus the
 * slots' own terms — the same verdicts, in the same order, as `raisePointWhole`.
 */
function raisePointSlots(memo: usize): f64 {
  // The index and the burn were kept as the slots moved (`raiseSet`), so the cap and a memo hit cost nothing
  // per slot; only a vector that is not known yet is written out and housed.
  const at = rPointAt;
  rAt = at;
  if (rHeldBurn + rPointBurn > rCap) return -Infinity;
  const slot = memo + ((<usize>at) << 3);
  // Where this vector's rating is kept, on the dense memo or the wide one; 0 when neither holds it.
  let rateSlot: usize = 0;
  if (memo != 0) {
    rateSlot = rMemoRate + ((<usize>at) << 3);
    const known = load<f64>(slot);
    if (known == known) return raiseKnown(known, rateSlot);
  }
  let wide: i32 = -1;
  if (memo == 0 && hOn) {
    wide = <i32>((<u64>rPointKey * 0x9E3779B97F4A7C15) >> (64 - H_BITS));
    rateSlot = hRates + ((<usize>wide) << 3);
    if (load<i32>(hGen + ((<usize>wide) << 2)) == hCur && load<f64>(hKeys + ((<usize>wide) << 3)) == rPointKey)
      return raiseKnown(load<f64>(hVals + ((<usize>wide) << 3)), rateSlot);
  }
  let used1: f64 = rHeldUsed1;
  let used2: f64 = rHeldUsed2;
  for (let s = 0; s < rN; s += 1) {
    const t = i32At(rSlots, s);
    const n = f64At(rPoint, t);
    store<f64>(rWork + ((<usize>t) << 3), n);
    const used = n * f64At(rSlotCost, s);
    if (i32At(rSlotPool, s) == 1) used1 += used;
    else used2 += used;
  }
  let value: f64 = -Infinity;
  if (!(used1 > header(H_HOUSING_AUTHORITY) || used2 > header(H_HOUSING_DOMINANCE))) value = raiseScore(rWork);
  if (memo != 0) store<f64>(slot, value);
  if (wide >= 0) {
    store<i32>(hGen + ((<usize>wide) << 2), hCur);
    store<f64>(hKeys + ((<usize>wide) << 3), rPointKey);
    store<f64>(hVals + ((<usize>wide) << 3), value);
    store<f64>(rateSlot, NaN);
  }
  if (!(rRated && value > -Infinity)) return value;
  const rating = raiseRating(value);
  if (rateSlot != 0) store<f64>(rateSlot, rating);
  return rating;
}

/**
 * A memo hit on the slots-only point: the damage itself, or — on a rated position — the rating, read from the
 * rating memo when it was read before (`rateSlot`), otherwise read off the counts' bill and kept there.
 */
function raiseKnown(known: f64, rateSlot: usize): f64 {
  if (!(rRated && known > -Infinity)) return known;
  if (rateSlot != 0) {
    const rating = load<f64>(rateSlot);
    if (rating == rating) return rating;
  }
  // A known damage is a rated vector's damage too; only the bill of its counts is still to be read.
  for (let s = 0; s < rN; s += 1) {
    const t = i32At(rSlots, s);
    store<f64>(rWork + ((<usize>t) << 3), f64At(rPoint, t));
  }
  if (isDefined(CENSUS)) cRatingsOnHit += 1.0;
  const rating = raiseRating(known);
  if (rateSlot != 0) store<f64>(rateSlot, rating);
  return rating;
}

/**
 * **Move one slot** of the search's vector: slot `s` (type `t`) to `n`, the memo index, the wide key and the
 * burn moved with it on the slots-only point. All stay exact — the index is an i32 under `MEMO_CAP`, the key and
 * the burn sums of integers under 2^53 (`raisePrime`'s guards) — so a kept sum is the sum taken from scratch.
 */
@inline function raiseSet(s: i32, t: i32, n: f64): void {
  if (rFast) {
    const old = f64At(rPoint, t);
    rPointAt += <i32>(n - old) * i32At(rSlotStride, s);
    if (i32At(rSlotPool, s) == 1) rPointBurn += chunks(max(0.0, n)) - chunks(max(0.0, old));
    rPointKey += (n - old) * f64At(rKeyStride, s);
  }
  store<f64>(rPoint + ((<usize>t) << 3), n);
}

/** The memo index, the wide key and the burn of `rPoint` from scratch, after the search wrote it whole. */
function raiseResync(): void {
  let at: i32 = 0;
  let burn: f64 = 0.0;
  for (let s = 0; s < rN; s += 1) {
    const t = i32At(rSlots, s);
    const n = f64At(rPoint, t);
    at += <i32>(n - f64At(rSlotFrom, s)) * i32At(rSlotStride, s);
    if (i32At(rSlotPool, s) == 1) burn += chunks(max(0.0, n));
  }
  rPointAt = at;
  rPointBurn = burn;
  rPointKey = raiseWideKey();
}

/** The wide key of `rPoint` from scratch: its mixed-radix index over the slots (`rKeyStride`). */
function raiseWideKey(): f64 {
  let key: f64 = 0.0;
  for (let s = 0; s < rN; s += 1) {
    const t = i32At(rSlots, s);
    key += (f64At(rPoint, t) - f64At(rSlotFrom, s)) * f64At(rKeyStride, s);
  }
  return key;
}

/** Whether `x` is an integer JavaScript would call one (`Number.isInteger`): finite, no fraction. */
@inline function isWhole(x: f64): bool {
  return x == Math.trunc(x) && x - x == 0.0;
}

/**
 * **Lay the held vector down once** for the slots-only point, and decide whether this box may take it: every
 * cost and count of either pool an integer, and each pool's Σ |count × cost| (a slot at its widest) and the
 * authority Σ chunks under 2^53 — then every partial sum either order takes is the exact integer, and the two
 * orders agree to the bit. Run on every `raise()` after the slots are known: the held vector moves with the
 * position, and the climb that seeds it (`raiseTry`) writes over `rWork`.
 */
function raisePrime(): void {
  memory.copy(rWork, rHeld, (<usize>types) << 3);
  let whole = !rForceWhole;
  let stride: i32 = 1;
  for (let s = rN - 1; s >= 0; s -= 1) {
    const t = i32At(rSlots, s);
    const from = f64At(rFrom, t);
    const to = f64At(rTo, t);
    store<f64>(rSlotFrom + ((<usize>s) << 3), from);
    store<f64>(rSlotCost + ((<usize>s) << 3), costPer(t));
    store<i32>(rSlotPool + ((<usize>s) << 2), poolPer(t));
    // The same index `raisePointWhole` builds in Horner form, its weights laid out: only a box the memo holds
    // has one, and that box is under `MEMO_CAP`, so no weight and no index leaves the i32.
    store<i32>(rSlotStride + ((<usize>s) << 2), rSpace <= MEMO_CAP ? stride : 0);
    if (rSpace <= MEMO_CAP) stride *= <i32>(to - from + 1.0);
    whole = whole && isWhole(from) && isWhole(to);
  }
  rHeldBurn = 0.0;
  rHeldUsed1 = 0.0;
  rHeldUsed2 = 0.0;
  let bound1: f64 = 0.0;
  let bound2: f64 = 0.0;
  let boundBurn: f64 = 0.0;
  for (let t = 0; t < types; t += 1) {
    const pool = poolPer(t);
    if (pool != 1 && pool != 2) continue;
    const cost = costPer(t);
    const slot = i32At(rSlotOf, t) >= 0;
    const count = f64At(rHeld, t);
    const widest = slot ? max(Math.abs(f64At(rFrom, t)), Math.abs(f64At(rTo, t))) : Math.abs(count);
    whole = whole && isWhole(cost) && isWhole(count);
    if (pool == 1) {
      bound1 += widest * Math.abs(cost);
      boundBurn += chunks(widest);
    } else bound2 += widest * Math.abs(cost);
    if (slot) continue;
    if (pool == 1) {
      rHeldBurn += chunks(max(0.0, count));
      rHeldUsed1 += count * cost;
    } else rHeldUsed2 += count * cost;
  }
  rFast = whole && bound1 < MAX_SAFE && bound2 < MAX_SAFE && boundBurn < MAX_SAFE;
  // The wide key's weights, the slots' own mixed radix with the last slot at 1: exact while the box is under
  // 2^53, which is the only box the wide memo and the merged trajectories read it on.
  let weight: f64 = 1.0;
  for (let s = rN - 1; s >= 0; s -= 1) {
    const t = i32At(rSlots, s);
    store<f64>(rKeyStride + ((<usize>s) << 3), weight);
    weight *= f64At(rTo, t) - f64At(rFrom, t) + 1.0;
  }
  hOn = rFast && rSpace > MEMO_CAP && rSpace < MAX_SAFE;
  if (hOn) {
    if (hKeys == 0) {
      hKeys = heap.alloc((<usize>H_SIZE) << 3);
      hVals = heap.alloc((<usize>H_SIZE) << 3);
      hRates = heap.alloc((<usize>H_SIZE) << 3);
      hGen = heap.alloc((<usize>H_SIZE) << 2);
      for (let i = 0; i < H_SIZE; i += 1) store<i32>(hGen + ((<usize>i) << 2), 0);
    }
    hCur += 1;
  }
}

/**
 * The point over the whole roster, as it was before W16 E2a: the held vector copied under the slots, then the
 * burn and the two housings summed over every type in row order. The path a box `raisePrime` cannot prove
 * exact takes, and the reference `raiseProbe` holds the slots-only point to.
 */
function raisePointWhole(memo: usize): f64 {
  memory.copy(rWork, rHeld, (<usize>types) << 3);
  let at: i32 = 0;
  for (let s = 0; s < rN; s += 1) {
    const t = i32At(rSlots, s);
    const n = f64At(rPoint, t);
    store<f64>(rWork + ((<usize>t) << 3), n);
    if (rSpace <= MEMO_CAP) {
      const from = f64At(rFrom, t);
      at = at * <i32>(f64At(rTo, t) - from + 1.0) + <i32>(n - from);
    }
  }
  rAt = at;
  // **The cap before the battle** (W16 B): the burn is arithmetic over the counts, so an over-budget vector
  // is refused whatever it would strike for — the verdict the battle-first order gave, without the battle.
  if (rCap < Infinity && raiseBurn(rWork) > rCap) return -Infinity;
  // **And one battle a vector a march**: what a vector fights for does not depend on the position.
  const slot = memo + ((<usize>at) << 3);
  if (memo != 0) {
    const known = load<f64>(slot);
    if (known == known) {
      if (isDefined(CENSUS) && rRated && known > -Infinity) cRatingsOnHit += 1.0;
      return rRated && known > -Infinity ? raiseRating(known) : known;
    }
  }
  let value: f64 = -Infinity;
  if (!(raiseUsed(rWork, 1) > header(H_HOUSING_AUTHORITY) || raiseUsed(rWork, 2) > header(H_HOUSING_DOMINANCE)))
    value = raiseScore(rWork);
  if (memo != 0) store<f64>(slot, value);
  return rRated && value > -Infinity ? raiseRating(value) : value;
}

/**
 * **Test only** (`tests/kernel/raise-point.test.ts`): after a `raise()`, `samples` random vectors of its box,
 * each scored by the slots-only point and by the whole-roster one with the memo out of both, the two verdicts
 * and the two memo indices held to each other bit for bit. Answers how many differed, or −1 when the box did
 * not take the slots-only point. Leaves `rPoint`, `rScored` and the memo as they were.
 */
export function raiseProbe(samples: i32, seed: f64): f64 {
  if (!rFast || rN <= 0) return -1.0;
  memory.copy(rClimb, rPoint, (<usize>types) << 3);
  let state = ((Math.trunc(seed) % 4294967296.0) + 4294967296.0) % 4294967296.0;
  let differ: f64 = 0.0;
  for (let i = 0; i < samples; i += 1) {
    for (let s = 0; s < rN; s += 1) {
      const t = i32At(rSlots, s);
      const from = f64At(rFrom, t);
      state = (state * 1664525.0 + 1013904223.0) % 4294967296.0;
      raiseSet(s, t, from + Math.floor((state / 4294967296.0) * (f64At(rTo, t) - from + 1.0)));
    }
    const fast = raisePointSlots(0);
    const fastAt = rAt;
    const whole = raisePointWhole(0);
    if (reinterpret<u64>(fast) != reinterpret<u64>(whole) || fastAt != rAt) differ += 1.0;
  }
  // `rWork` is left the held vector under the last sample's slots, which is what the slots-only point wants.
  memory.copy(rPoint, rClimb, (<usize>types) << 3);
  raiseResync();
  return differ;
}

/**
 * **The census of the last `raise()`** (profile build only), written to `outPtr` (`f64 × 15`): `[battles,
 * ratings, ratingsOnHit, killOrdersScore, killOrdersRating, killOrdersSizer, killOrderChecks, sameAsScore,
 * moved0, moved1, moved2, moved3, recoveryStacks, recoveryStacksSame]`, killOrderChecks −1
 * when the build has no `KILL_CHECK`. Answers 1 when the build counts, 0 (and writes nothing) when it does
 * not — the release build.
 */
export function raiseCensus(outPtr: usize): i32 {
  if (!isDefined(CENSUS)) return 0;
  store<f64>(outPtr, cBattles);
  store<f64>(outPtr + 8, cRatings);
  store<f64>(outPtr + 16, cRatingsOnHit);
  store<f64>(outPtr + 24, cKillOrdersScore);
  store<f64>(outPtr + 32, cKillOrdersRating);
  store<f64>(outPtr + 40, cKillOrdersSizer);
  store<f64>(outPtr + 48, isDefined(KILL_CHECK) ? cKillChecks : -1.0);
  store<f64>(outPtr + 56, cSameAsScore);
  store<f64>(outPtr + 64, cMoved0);
  store<f64>(outPtr + 72, cMoved1);
  store<f64>(outPtr + 80, cMoved2);
  store<f64>(outPtr + 88, cMoved3);
  store<f64>(outPtr + 96, cRecStacks);
  store<f64>(outPtr + 104, cRecSame);
  return 1;
}

/** **Test only**: whether the last `raise()` took the slots-only point (1) or the whole-roster one (0). */
export function raiseFastPath(): i32 {
  return rFast ? 1 : 0;
}

/** **Test only**: make every box take the whole-roster point (1), or let `raisePrime` decide (0). */
export function raiseForceWhole(on: i32): void {
  rForceWhole = on != 0;
}

/** One vector, taken as the best when it **strictly** improves (`exactSearch` takes improvements only). */
function raiseTake(): void {
  const value = raisePointScore();
  if (value > rBest) {
    rBest = value;
    memory.copy(rFound, rPoint, (<usize>types) << 3);
  }
}

/**
 * `exactSearch`'s `climb`: the shipped neighbourhood, walked rather than sampled, to convergence. **Its best
 * is its own** and not the search's (`rBest`): the engine's `climb` is handed a start and climbs from *that*
 * vector, so a candidate is taken when it beats where this walk stands — anchoring it to the best found so far
 * would let a restart explore a different route entirely, which is the divergence `scored` caught.
 */
function raiseClimbSearch(): void {
  let best = raisePointScore();
  for (let sweep = 0; sweep < rSweeps; sweep += 1) {
    let improved = false;
    for (let s = 0; s < rN; s += 1) {
      const t = i32At(rSlots, s);
      const from = f64At(rFrom, t);
      const to = f64At(rTo, t);
      let winner = f64At(rPoint, t);
      let winnerScore = best;
      let n = from;
      while (n <= to) {
        raiseSet(s, t, n);
        const value = raisePointScore();
        if (value > winnerScore) {
          winner = n;
          winnerScore = value;
        }
        n += 1.0;
      }
      raiseSet(s, t, winner);
      if (winnerScore > best) {
        best = winnerScore;
        improved = true;
      }
    }
    if (!improved) return;
  }
}

/** How a pairwise descent ended (`raisePairwise`). */
const PAIRS_CONVERGED: i32 = 0; // a sweep improved nothing
const PAIRS_CAPPED: i32 = 1; // `rSweeps` sweeps ran and the last one still improved
const PAIRS_MERGED: i32 = 2; // a sweep began where an earlier start's did, so it ends where that one ended
const PAIRS_SPENT: i32 = 3; // the search's budget ran out in the middle of it

/**
 * **What a wide box may cost** (B-109): once this many vectors are scored no further start is made, and one under way
 * stops. The descent from the plan's own march is always finished. Work, never a clock: every device answers the same.
 */
const RAISE_BUDGET: f64 = 400000.0;
let rLimited: bool = false; // whether the search is one of the two `Tight`, the positions the app shows
let rRestarted: bool = false; // whether the descent under way is a restart
/** A pair of slots is read whole up to this many vectors; past it, on a grid of `PAIR_SIDE` steps a side, refined. */
const PAIR_WHOLE: f64 = 100.0;
const PAIR_SIDE: f64 = 5.0;
const PAIR_FINER: f64 = 3.0;

/**
 * **Don't-look pairs** (experiment 337): `pdMoved[s]` is the tick slot `s` last moved at, `pdSeen[i·rN + j]`
 * the tick pair (i, j) was last examined at (−2 never). A pair whose context — every slot outside it — has
 * not moved since is skipped: its grid is the same pure scores, and the vector it stands on is that grid's
 * first strict maximum, so examining it again would take nothing and change nothing.
 */
let pdMoved: usize = 0; // i32 × rN
let pdSeen: usize = 0; // i32 × rN²
let pdRoom: i32 = 0;

/**
 * **Merged trajectories** (experiment 337): a pairwise descent is a deterministic map from the vector a sweep
 * starts on (and the sweeps left) to the vector it converges to. The vectors this search's sweeps started on
 * are kept with how many sweeps each needed to converge (`mtNeed`), keyed on the wide key; a sweep that starts
 * on one of them with at least as many sweeps left ends on a vector the search has already weighed, and the
 * search takes strict improvements only — so that start stops there, climb included.
 */
const MT_BITS: i32 = 16;
const MT_SIZE: i32 = 1 << MT_BITS;
const MT_SWEEPS: i32 = 64; // the longest descent the trail records
let mtKeys: usize = 0; // f64 × MT_SIZE: a sweep's starting vector
let mtNeed: usize = 0; // i32 × MT_SIZE: the sweeps it needed to converge
let mtGen: usize = 0; // i32 × MT_SIZE: the `raiseSearch` that wrote it
let mtCur: i32 = 0;
let mtTrail: usize = 0; // f64 × MT_SWEEPS: this descent's sweep starts, in order
let mtOn: bool = false; // whether this search keeps the trail (box under 2^53, sweeps under MT_SWEEPS)

/** The trail's slot for `key` — the entry holding it, or the free one an insert would take; −1 when full. */
function mtSlot(key: f64): i32 {
  let h = <i32>((<u64>key * 0x9E3779B97F4A7C15) >> (64 - MT_BITS));
  for (let probe = 0; probe < MT_SIZE; probe += 1) {
    if (load<i32>(mtGen + ((<usize>h) << 2)) != mtCur) return h;
    if (load<f64>(mtKeys + ((<usize>h) << 3)) == key) return h;
    h = (h + 1) & (MT_SIZE - 1);
  }
  return -1;
}

/** A new search's trail: empty, and kept only where the wide key is exact. */
function mtBegin(): void {
  if (mtKeys == 0) {
    mtKeys = heap.alloc((<usize>MT_SIZE) << 3);
    mtNeed = heap.alloc((<usize>MT_SIZE) << 2);
    mtGen = heap.alloc((<usize>MT_SIZE) << 2);
    mtTrail = heap.alloc((<usize>MT_SWEEPS) << 3);
    for (let i = 0; i < MT_SIZE; i += 1) store<i32>(mtGen + ((<usize>i) << 2), 0);
  }
  mtOn = rSpace < MAX_SAFE && rSweeps <= MT_SWEEPS;
  mtCur += 1;
}

/**
 * `exactSearch`'s `pairwise`: every pair of slots, exhaustively — the neighbourhood a climb cannot see. Its
 * best is its own, for `raiseClimbSearch`'s reason. It answers exactly what the sweep-by-sweep walk of every
 * pair answers, with the pairs whose context has not moved skipped and a descent that joins an earlier one
 * stopped (`PAIRS_MERGED`): neither changes the vector it ends on, only how many vectors are scored.
 */
function raisePairwise(): i32 {
  if (rN * rN > pdRoom) {
    pdRoom = rN * rN;
    pdMoved = heap.alloc((<usize>rN) << 2);
    pdSeen = heap.alloc((<usize>pdRoom) << 2);
  }
  for (let s = 0; s < rN; s += 1) store<i32>(pdMoved + ((<usize>s) << 2), -1);
  for (let p = 0; p < rN * rN; p += 1) store<i32>(pdSeen + ((<usize>p) << 2), -2);
  let starts = 0;
  let tick: i32 = 0;
  let best = raisePointScore();
  for (let sweep = 0; sweep < rSweeps; sweep += 1) {
    if (mtOn) {
      const key = raiseWideKey();
      const h = mtSlot(key);
      if (h >= 0 && load<i32>(mtGen + ((<usize>h) << 2)) == mtCur && load<i32>(mtNeed + ((<usize>h) << 2)) <= rSweeps - sweep)
        return PAIRS_MERGED;
      store<f64>(mtTrail + ((<usize>sweep) << 3), key);
      starts = sweep + 1;
    }
    let improved = false;
    for (let i = 0; i < rN; i += 1) {
      if (rLimited && rRestarted && rScored >= RAISE_BUDGET) return PAIRS_SPENT;
      for (let j = i + 1; j < rN; j += 1) {
        const seenAt = pdSeen + ((<usize>(i * rN + j)) << 2);
        const seen = load<i32>(seenAt);
        if (seen >= -1) {
          let moved = false;
          for (let k = 0; k < rN && !moved; k += 1) {
            if (k == i || k == j) continue;
            if (load<i32>(pdMoved + ((<usize>k) << 2)) > seen) moved = true;
          }
          if (!moved) continue;
        }
        const one = i32At(rSlots, i);
        const other = i32At(rSlots, j);
        const startOne = f64At(rPoint, one);
        const startOther = f64At(rPoint, other);
        let winnerOne = startOne;
        let winnerOther = startOther;
        let winnerScore = best;
        const oneFrom = f64At(rFrom, one);
        const oneTo = f64At(rTo, one);
        const otherFrom = f64At(rFrom, other);
        const otherTo = f64At(rTo, other);
        // A wide pair is read on a coarse grid, then on finer ones around the best of it, down to single units.
        const wide = rLimited && (oneTo - oneFrom + 1.0) * (otherTo - otherFrom + 1.0) > PAIR_WHOLE;
        let stepOne = wide ? Math.max(1.0, Math.ceil((oneTo - oneFrom) / PAIR_SIDE)) : 1.0;
        let stepOther = wide ? Math.max(1.0, Math.ceil((otherTo - otherFrom) / PAIR_SIDE)) : 1.0;
        let aFrom = oneFrom;
        let aTo = oneTo;
        let bFrom = otherFrom;
        let bTo = otherTo;
        while (true) {
          let a = aFrom;
          while (a <= aTo) {
            let b = bFrom;
            while (b <= bTo) {
              raiseSet(i, one, a);
              raiseSet(j, other, b);
              const value = raisePointScore();
              if (value > winnerScore) {
                winnerOne = a;
                winnerOther = b;
                winnerScore = value;
              }
              b += stepOther;
            }
            a += stepOne;
          }
          if (stepOne == 1.0 && stepOther == 1.0) break;
          aFrom = Math.max(oneFrom, winnerOne - stepOne);
          aTo = Math.min(oneTo, winnerOne + stepOne);
          bFrom = Math.max(otherFrom, winnerOther - stepOther);
          bTo = Math.min(otherTo, winnerOther + stepOther);
          stepOne = Math.ceil(stepOne / PAIR_FINER);
          stepOther = Math.ceil(stepOther / PAIR_FINER);
        }
        raiseSet(i, one, winnerOne);
        raiseSet(j, other, winnerOther);
        if (winnerScore > best) {
          best = winnerScore;
          improved = true;
          tick += 1;
          if (winnerOne != startOne) store<i32>(pdMoved + ((<usize>i) << 2), tick);
          if (winnerOther != startOther) store<i32>(pdMoved + ((<usize>j) << 2), tick);
        }
        store<i32>(seenAt, tick);
      }
    }
    if (!improved) {
      // Converged on sweep `sweep`: the start recorded on sweep q needed sweep − q + 1 sweeps.
      for (let q = 0; q < starts; q += 1) {
        const key = load<f64>(mtTrail + ((<usize>q) << 3));
        const h = mtSlot(key);
        if (h < 0) continue;
        const need = sweep - q + 1;
        if (load<i32>(mtGen + ((<usize>h) << 2)) == mtCur && load<i32>(mtNeed + ((<usize>h) << 2)) <= need) continue;
        store<f64>(mtKeys + ((<usize>h) << 3), key);
        store<i32>(mtNeed + ((<usize>h) << 2), need);
        store<i32>(mtGen + ((<usize>h) << 2), mtCur);
      }
      return PAIRS_CONVERGED;
    }
  }
  return PAIRS_CAPPED;
}

/**
 * The walk: **every vector in the box**, enumerated in the slots' own order. It is the only case where the
 * answer is the optimum rather than the best a search found, and it is the control the search is trusted on.
 */
function raiseWalk(s: i32): void {
  if (s == rN) {
    raiseTake();
    return;
  }
  const t = i32At(rSlots, s);
  const to = f64At(rTo, t);
  let n = f64At(rFrom, t);
  while (n <= to) {
    raiseSet(s, t, n);
    raiseWalk(s + 1);
    n += 1.0;
  }
}

/** `randomFrom`: the deterministic generator an unseeded restart is not (`src/engine/exact.ts`). */
@inline function raiseRandom(): f64 {
  rState = (rState * 1664525.0 + 1013904223.0) % 4294967296.0;
  return rState / 4294967296.0;
}

/**
 * **The best vector in the box** (`exactSearch`): walked whole where the box fits, and otherwise searched to
 * convergence from the caller's own vector and `restarts` seeded ones. Answers whether it found a feasible
 * vector at all — a box where every vector is refused has no answer, which is not the same as "the start is
 * the best".
 */
function raiseSearch(): bool {
  // The caller's own vector, clipped into the box. **A `tight` pool starts at the plan's own counts** and not
  // at the seed: a slot left out of `start` is its floor, which is the plan's count — and the promise "tight
  // cannot lose to the plan's own march" holds only because the seed and the cap are the same vector.
  memory.copy(rPoint, rBase, (<usize>types) << 3);
  for (let s = 0; s < rN; s += 1) {
    const t = i32At(rSlots, s);
    if (isTight(modeOf(poolPer(t)))) continue;
    const from = f64At(rFrom, t);
    const to = f64At(rTo, t);
    store<f64>(rPoint + ((<usize>t) << 3), Math.min(to, Math.max(from, jsRound(f64At(rSeed, t)))));
  }
  raiseResync();
  rBest = raisePointScore();
  memory.copy(rFound, rPoint, (<usize>types) << 3);

  if (rSpace <= rWalkCap) {
    rHow = 1;
    raiseWalk(0);
    return rBest > -Infinity;
  }

  rHow = 2;
  rLimited = isTight(rAuth) || isTight(rDom);
  mtBegin();
  for (let attempt = 0; attempt <= rRestarts; attempt += 1) {
    rRestarted = attempt > 0;
    if (rRestarted) {
      if (rLimited && rScored >= RAISE_BUDGET) break;
      for (let s = 0; s < rN; s += 1) {
        const t = i32At(rSlots, s);
        const from = f64At(rFrom, t);
        const span = f64At(rTo, t) - from;
        store<f64>(rPoint + ((<usize>t) << 3), from + Math.floor(raiseRandom() * (span + 1.0)));
      }
      raiseResync();
    }
    const ended = raisePairwise();
    if (ended == PAIRS_MERGED) continue;
    // A converged pairwise has already looked at every one-slot move (each lies in some pair's grid), so the
    // climb after it could take nothing; it runs where the sweeps were cut, or where there is no pair.
    if (ended == PAIRS_CAPPED || rN < 2) raiseClimbSearch();
    const value = raisePointScore();
    if (value > rBest) {
      rBest = value;
      memory.copy(rFound, rPoint, (<usize>types) << 3);
    }
  }
  return rBest > -Infinity;
}

/**
 * **The counts a position stands every hired stack at** (S-147), over both pools at once, written to `outPtr`
 * as a count per type (`f64 × types`): the plan's own counts, raised by `raisedCounts` where a pool stands on
 * the climb or on a unit answer, and by the exhaustive search where it stands on one of the three damage
 * positions — `{...raisedCounts, ...exactRaise}`, the merge the March draws.
 *
 * `basePtr` is the plan's own counts, `capsPtr` the stock (`MAX_SAFE` where unlimited); the table must carry
 * `T_ORDER` (the base march's own stack order, the tie `applyCounts` breaks by). `statsPtr` (`f64 × 4`) is
 * written `[how, space, scored, 0]`, `how` 0 when no search ran. `burnCap` is the player's burn ceiling in
 * authority chunks, `Infinity` for none: the capped positions' budget is the lower of it and their own.
 *
 * Answers 1 when the table can be read, 0 when it cannot (no type at all).
 */
export function raise(
  authMode: i32,
  domMode: i32,
  basePtr: usize,
  capsPtr: usize,
  outPtr: usize,
  statsPtr: usize,
  walkCap: f64,
  restarts: i32,
  maxSweeps: i32,
  rngSeed: f64,
  burnCap: f64,
): i32 {
  if (types <= 0) return 0;
  raiseAlloc();
  memory.copy(rBase, basePtr, (<usize>types) << 3);
  memory.copy(rCaps, capsPtr, (<usize>types) << 3);
  rAuth = authMode;
  rDom = domMode;
  rScored = 0.0;
  rkK = -1;
  if (isDefined(CENSUS)) {
    cBattles = 0.0;
    cRatings = 0.0;
    cRatingsOnHit = 0.0;
    cKillOrdersScore = 0.0;
    cKillOrdersRating = 0.0;
    cSameAsScore = 0.0;
    cMoved0 = 0.0;
    cMoved1 = 0.0;
    cMoved2 = 0.0;
    cMoved3 = 0.0;
    cRecStacks = 0.0;
    cRecSame = 0.0;
    cScoreSeen = false;
    cRateSeen = false;
    cRecSeen = false;
  }
  if (isDefined(KILL_CHECK)) cKillChecks = 0.0;
  rHow = 0;
  rSpace = 0.0;
  rN = 0;
  rFast = false;
  rRated = false;
  rCap = Infinity;
  rWalkCap = walkCap;
  rRestarts = restarts;
  rSweeps = maxSweeps;
  // The generator is folded into `[0, 2^32)` **before** anything is drawn: a negative seed would otherwise
  // put every restart vector below its slot's floor, outside the box the caller described.
  rState = ((Math.trunc(rngSeed) % 4294967296.0) + 4294967296.0) % 4294967296.0;

  // The base march's own order, inverted: `rOrder[i]` is the type the base fields at kill position `i`, which
  // is the order the raise walks (`base.stacks` is that order, and `T_ORDER` is a type's place in it).
  rBases = 0;
  for (let t = 0; t < types; t += 1) {
    store<i32>(rSlotOf + ((<usize>t) << 2), -1);
    store<i32>(rOrder + ((<usize>t) << 2), -1);
  }
  for (let t = 0; t < types; t += 1) {
    const ord = orderPer(t);
    if (ord < 0) continue;
    store<i32>(rOrder + ((<usize>ord) << 2), t);
    if (ord + 1 > rBases) rBases = ord + 1;
  }

  const floor = raiseFloor();
  raiseBaseInto(rSeed);
  if (floor > 0) {
    if (authMode != RAISE_OFF) raisePool(1, authMode, floor, rSeed);
    if (domMode != RAISE_OFF) raisePool(2, domMode, floor, rSeed);
  }

  let answered = false;
  if (floor > 0 && (rAuth >= RAISE_V2 || rDom >= RAISE_V2)) {
    /**
     * **The two caps** (`burnCap`): `RAISE_SAFE` may not burn more authority chunks than the climb it
     * replaces, `RAISE_TIGHT` not more than the plan's own counts — not one extra chunk. Only the
     * mercenaries' block can cap anything (S-102: a trained monster is a price, not a stock).
     *
     * **And neither more than the player's ceiling** (`burnCap`, `docs/plans/burn-ceiling.md` §3.2):
     * `Infinity` where he set none, so the cap is the position's own. It only ever lowers the cap, so the
     * chunk top below stays sound — a lower budget refuses more vectors, it never admits one the top cut.
     */
    if (rAuth == RAISE_SAFE) rCap = Math.min(raiseBurn(rSeed), burnCap);
    else if (isTight(rAuth)) rCap = Math.min(raiseBurn(rBase), burnCap);
    // `Tight` is ranked by the rating, against the plan's own march, whose bill is read once here.
    rRated = rAuth == RAISE_TIGHT;
    if (rRated) {
      rAsDamage = raiseScore(rBase);
      if (isDefined(CENSUS)) cKillOrdersRating += 1.0;
      recoveryOf(killOrderBy(types, rRows, rBase, T_ORDER));
      rAsSilver = bSilver;
      rAsGold = bGold;
      rAsHired = raiseBurn(rBase);
    }

    // The stacks the search does not walk stay where the **seed** put them, so every vector is scored as the
    // whole army it would field: the housing is paid by all of it and the battle is fought by all of it.
    raiseBaseInto(rHeld);
    for (let i = 0; i < rBases; i += 1) {
      const t = i32At(rOrder, i);
      if (!(countAt(rBase, t) > 0)) continue;
      if (walkedPool(poolPer(t))) continue;
      store<f64>(rHeld + ((<usize>t) << 3), f64At(rSeed, t));
    }

    /**
     * **The two exact clamps** (investigation 0026, experiments 216/218): the box a capped or a
     * housing-bound position can never leave, laid on the slot's ceiling so the search does not enumerate
     * vectors every one of its own bounds refuses. Neither one moves a count: they remove vectors and
     * nothing else, so a box walked whole answers the identical vector, and a box the clamp pulls under
     * `walkCap` is then answered **exactly** rather than by the multistart search.
     *
     *  - **the housing spare** (`spare1` / `spare2`) holds for **every** position, `v2` and `most` included:
     *    a vector's counts are all at or above the plan's own (this is a raise), so
     *    `Σ (nᵢ − fromᵢ)·costᵢ ≤ housing − Σ baseᵢ·costᵢ` forces `nᵢ ≤ fromᵢ + ⌊spare / costᵢ⌋` — a relaxation
     *    over one slot at a time, and a sound one, since every term of the sum is non-negative. It is
     *    computed over the **base** counts, so it is the plan's own usage the spare comes off, exactly as
     *    `raiseUsed` reads it in the refusal;
     *  - **the chunk top** holds for the two `Tight` positions and the mercenaries' block alone: their cap is
     *    `raiseBurn(rBase)`, the plan's own burn, and every slot's floor *is* the plan's own count — so
     *    `Σ chunks(nᵢ) ≤ Σ chunks(planᵢ)` with each `chunks(nᵢ) ≥ chunks(planᵢ)` forces
     *    `chunks(nᵢ) = chunks(planᵢ)` for every stack, i.e. `nᵢ ≤ 10·⌈planᵢ / 10⌉`. A mercenary stack whose
     *    plan count is a multiple of ten therefore cannot move at all under `Tight`, which is what the
     *    position means: not one extra chunk.
     *
     * **The seed is untouched** — `raiseClimb` reads `raiseCeiling` and `rCaps` itself and never `rTo` — so a
     * clamped search still starts from the vector `raisedCounts` answers with, and the promise "a `Tight`
     * cannot come out below the plan's own march" holds however narrow the box becomes.
     */
    const spare1 = housingOf(1) - raiseUsed(rBase, 1);
    const spare2 = housingOf(2) - raiseUsed(rBase, 2);
    const tightAuth = isTight(rAuth);

    // The slots: the plan's own count as the floor, `min(shelter ceiling, owned stock)` as the ceiling, and
    // only the ones that can actually move — `exactSearch` drops the rest before it searches.
    rN = 0;
    rSpace = 1.0;
    for (let i = 0; i < rBases; i += 1) {
      const t = i32At(rOrder, i);
      const count = countAt(rBase, t);
      if (!(count > 0)) continue;
      const pool = poolPer(t);
      if (!walkedPool(pool)) continue;
      const cost = costPer(t);
      let to = Math.min(raiseCeiling(floor, hpPer(t)), f64At(rCaps, t));
      if (cost > 0) to = Math.min(to, count + Math.floor((pool == 1 ? spare1 : spare2) / cost));
      if (tightAuth && pool == 1) to = Math.min(to, CHUNK_TEN * chunks(count));
      if (to < count) to = count;
      store<f64>(rFrom + ((<usize>t) << 3), count);
      store<f64>(rTo + ((<usize>t) << 3), to);
      if (!(to > count)) continue;
      store<i32>(rSlotOf + ((<usize>t) << 2), rN);
      store<i32>(rSlots + ((<usize>rN) << 2), t);
      rN += 1;
      rSpace *= to - count + 1.0;
    }

    if (rN > 0) {
      rScored = 0.0;
      raisePrime();
      raiseMemo();
      answered = raiseSearch();
    }
  }

  /**
   * **The merge.** Where the search answered, every slot takes its count from the search's own vector and the
   * rest of the army from the seed; where it did not (no slot could move, or every vector was refused), the
   * walked pools take the seed's counts too — which is exactly what `raisedCounts` answers an exhaustive
   * position with, and what the March draws while a search runs.
   */
  memory.copy(outPtr, rBase, (<usize>types) << 3);
  for (let i = 0; i < rBases; i += 1) {
    const t = i32At(rOrder, i);
    if (!(countAt(rBase, t) > 0)) continue;
    if (walkedPool(poolPer(t))) continue;
    store<f64>(outPtr + ((<usize>t) << 3), f64At(rSeed, t));
  }
  if (answered) {
    for (let s = 0; s < rN; s += 1) {
      const t = i32At(rSlots, s);
      store<f64>(outPtr + ((<usize>t) << 3), f64At(rFound, t));
    }
  }

  store<f64>(statsPtr, <f64>rHow);
  store<f64>(statsPtr + 8, rSpace);
  store<f64>(statsPtr + 16, rScored);
  store<f64>(statsPtr + 24, answered ? 1.0 : 0.0);
  return 1;
}



// ---- the last strike (investigation 0028) -------------------------------------------------------------------

// A march re-arranged at the count level: which stack dies when, and whether it strikes in the round it dies, decide
// what its housing is worth, and no ladder can choose that stack by stack. An anneal over the counts, scored by the
// kernel's own battle and bill, whose answers never cost more than the march they start from, in any cost.
// Work is a count of tries, never a clock, so every device finds the same march.

let lsState: u32 = 0;
@inline function lsRand(): f64 {
  lsState += 0x6d2b79f5;
  let t = lsState;
  t = (t ^ (t >>> 15)) * (t | 1);
  t ^= t + (t ^ (t >>> 7)) * (t | 61);
  return <f64>(t ^ (t >>> 14)) * 2.3283064365386963e-10;
}
@inline function lsBelow(n: i32): i32 {
  return <i32>(lsRand() * <f64>n);
}
@inline function lsSet(base: usize, i: i32, v: f64): void {
  store<f64>(base + ((<usize>i) << 3), v);
}

let lsTypes: i32 = -1;
let lsNow: usize = 0; // f64 × types: the march the anneal stands on
let lsNext: usize = 0; // f64 × types: the try, the same march but for its touched rows
let lsLive: usize = 0; // i32 × types: the fielded rows of the march the anneal stands on, table order
let lsWas: usize = 0; // the record of the march it starts from
let lsIs: usize = 0; // the try's record
let lsFree: bool = false; // no cost counts: the most damage the housing and the stock allow
let lsOver: f64 = 0.0; // how far the last try is above a cost, in percent summed over the costs

// A try moves a few rows, so everything a row alone decides is kept by row, and only the touched ones are redone.
const LR_HP: i32 = 0;
const LR_DAMAGE: i32 = 1;
const LR_BASE: i32 = 2;
const LR_BILL: i32 = 3; // silver, gold, coins, seconds retrained; then the same four revived
const LR_SIZE: i32 = 11;
let lsStood: usize = 0; // LR_SIZE × f64 × types: the rows of the march the anneal stands on
let lsTried: usize = 0; // the same for the try
let lsTouched: usize = 0; // i32 × types: the rows the try moved
let lsMoved: i32 = 0;
let lsStamp: usize = 0; // i32 × types: the try that last touched each row
let lsTry: i32 = 0;
let lsDerived: i32 = 0; // how much of the try's touched rows was redone: nothing, the fight, the bill as well

let lsKept: usize = 0; // i32 × types: the fielded rows in kill order, for the march the anneal stands on
let lsRow: usize = 0; // the same for the try
let lsHits: usize = 0; // i32 × types: the fielded rows in strike order, for the march the anneal stands on
let lsHit: usize = 0; // the same for the try
let lsFielded: i32 = 0; // how many rows the march the anneal stands on fields
let lsAt: usize = 0; // i32 × types: each fielded row's place in the try's kill order
let lsRank: usize = 0; // i32 × types: strike rank by death position
let lsUsed: usize = 0; // f64 × 4: housing used by pool, then mercenaries lost, for the march the anneal stands on
let lsUse: usize = 0; // the same for the try
let lsNew: usize = 0; // i32 × types: the touched rows the try fields, in kill order
let lsRound: usize = 0; // f64 × types: the round each place dies in
let lsWeight: usize = 0; // f64 × types: that round, and one more unless the place is the first of its round

@inline function lsRowAt(base: usize, t: i32, slot: i32): f64 {
  return load<f64>(base + ((<usize>(t * LR_SIZE + slot)) << 3));
}

/** What row `t` brings to the fight at `count`, into `base`. */
@inline function lsDerive(base: usize, t: i32, count: f64): void {
  const at = base + ((<usize>(t * LR_SIZE)) << 3);
  lsSet(at, LR_HP, count * cell(t, T_HP));
  lsSet(at, LR_DAMAGE, jsRound((count * cell(t, T_BASE_STRENGTH) * cell(t, T_BRACKET)) / 100.0));
  lsSet(at, LR_BASE, count * cell(t, T_STR));
}

/** `recoveryOf`'s two bills of row `t` at `count`, into `base`. */
function lsPrice(base: usize, t: i32, count: f64): void {
  const at = base + ((<usize>(t * LR_SIZE)) << 3);
  const pool = <i32>cell(t, T_POOL);
  const trained = cell(t, T_HAS_TRAINING) != 0;
  const revival = reviveGold(t, count);
  const c = chunks(count);
  lsSet(at, LR_BILL, trained ? count * cell(t, T_TRAINING_SILVER) * cell(t, T_REDUCTION) : 0.0);
  lsSet(at, LR_BILL + 1, pool == 1 ? revival : 0.0);
  lsSet(at, LR_BILL + 2, trained ? count * cell(t, T_TRAINING_DRAGON_COINS) : 0.0);
  lsSet(at, LR_BILL + 3, trained ? (count * cell(t, T_TRAINING_SECONDS)) / cell(t, T_SPEED) : 0.0);
  lsSet(at, LR_BILL + 4, trained ? c * cell(t, T_TRAINING_SILVER) * cell(t, T_REDUCTION) : 0.0);
  lsSet(at, LR_BILL + 5, revival);
  lsSet(at, LR_BILL + 6, pool == 2 ? c * cell(t, T_TRAINING_DRAGON_COINS) : 0.0);
  lsSet(at, LR_BILL + 7, trained ? (c * cell(t, T_TRAINING_SECONDS)) / cell(t, T_SPEED) : 0.0);
}

/** Put `count` on row `t` of the try. */
@inline function lsPut(t: i32, count: f64): void {
  lsSet(lsNext, t, count);
  const stamp = lsStamp + ((<usize>t) << 2);
  if (load<i32>(stamp) == lsTry) return;
  store<i32>(stamp, lsTry);
  store<i32>(lsTouched + ((<usize>lsMoved) << 2), t);
  lsMoved += 1;
}

/** Whether row `a` dies before row `b` in the try: more HP, then the kill-order rank, then the table order. */
@inline function lsDiesFirst(a: i32, b: i32): bool {
  const mine = lsRowAt(lsTried, a, LR_HP);
  const theirs = lsRowAt(lsTried, b, LR_HP);
  if (mine != theirs) return mine > theirs;
  const rank = cell(a, T_RANK);
  const other = cell(b, T_RANK);
  return rank < other || (rank == other && a < b);
}

/** Whether row `a` strikes before row `b` in the try: more base damage, then the earlier death. */
@inline function lsStrikesFirst(a: i32, b: i32): bool {
  const mine = lsRowAt(lsTried, a, LR_BASE);
  const theirs = lsRowAt(lsTried, b, LR_BASE);
  return mine != theirs ? mine > theirs : i32At(lsAt, a) < i32At(lsAt, b);
}

/** Row `t` into the first `k` of `list`, by kill order or by strike order. */
@inline function lsInsert(list: usize, k: i32, t: i32, dies: bool): void {
  let j = k - 1;
  while (j >= 0) {
    const other = i32At(list, j);
    if (!(dies ? lsDiesFirst(t, other) : lsStrikesFirst(t, other))) break;
    store<i32>(list + ((<usize>(j + 1)) << 2), other);
    j -= 1;
  }
  store<i32>(list + ((<usize>(j + 1)) << 2), t);
}

/** The try's strike order: the one it moved from without its touched rows, then those it fields back in their places. */
@inline function lsStrikes(): void {
  let k = 0;
  for (let s = 0; s < lsFielded; s += 1) {
    const t = i32At(lsHits, s);
    store<i32>(lsHit + ((<usize>k) << 2), t);
    k += i32(i32At(lsStamp, t) != lsTry);
  }
  for (let m = 0; m < lsMoved; m += 1) {
    const t = i32At(lsTouched, m);
    if (f64At(lsNext, t) == 0) continue;
    lsInsert(lsHit, k, t, false);
    k += 1;
  }
}

/** Stand on the march in `lsNow`: every row, both orders and the housing, from nothing. */
function lsStand(): void {
  memory.copy(lsNext, lsNow, (<usize>types) << 3);
  memory.fill(lsUsed, 0, 32);
  lsFielded = 0;
  let live = 0;
  for (let t = 0; t < types; t += 1) {
    const count = f64At(lsNow, t);
    lsDerive(lsTried, t, count);
    lsPrice(lsTried, t, count);
    if (count == 0) continue;
    store<i32>(lsLive + ((<usize>live) << 2), t);
    lsInsert(lsKept, live, t, true);
    live += 1;
    const pool = <i32>cell(t, T_POOL);
    lsSet(lsUsed, pool, f64At(lsUsed, pool) + count * cell(t, T_COST));
    if (pool == 1) lsSet(lsUsed, 3, f64At(lsUsed, 3) + chunks(count));
  }
  for (let s = 0; s < live; s += 1) store<i32>(lsAt + ((<usize>i32At(lsKept, s)) << 2), s);
  for (let s = 0; s < live; s += 1) lsInsert(lsHits, s, i32At(lsKept, s), false);
  memory.copy(lsStood, lsTried, (<usize>(types * LR_SIZE)) << 3);
  lsFielded = live;
}

/** The derived figures of row `t`, `from` one march `to` the other. */
@inline function lsCopy(from: usize, to: usize, t: i32): void {
  const size = lsDerived == 2 ? LR_SIZE : LR_BILL;
  const row = (<usize>(t * LR_SIZE)) << 3;
  for (let slot = 0; slot < size; slot += 1) lsSet(to + row, slot, f64At(from + row, slot));
}

/** Stand on the try (`took`), or put its touched rows back. */
@inline function lsSettle(took: bool): void {
  let turned = false;
  for (let m = 0; m < lsMoved; m += 1) {
    const t = i32At(lsTouched, m);
    if (took) {
      const count = f64At(lsNext, t);
      if ((count == 0) != (f64At(lsNow, t) == 0)) turned = true;
      lsSet(lsNow, t, count);
      lsCopy(lsTried, lsStood, t);
    } else {
      lsSet(lsNext, t, f64At(lsNow, t));
      if (lsDerived != 0) lsCopy(lsStood, lsTried, t);
    }
  }
  if (!took) return;
  let swap = lsKept;
  lsKept = lsRow;
  lsRow = swap;
  swap = lsHits;
  lsHits = lsHit;
  lsHit = swap;
  swap = lsUsed;
  lsUsed = lsUse;
  lsUse = swap;
  if (!turned) return;
  lsFielded = 0;
  for (let t = 0; t < types; t += 1)
    if (f64At(lsNow, t) > 0) {
      store<i32>(lsLive + ((<usize>lsFielded) << 2), t);
      lsFielded += 1;
    }
}

/**
 * Points of the try: damage gained in percent (worst opening), less three times `lsOver`; −∞ outside the housing, or as
 * soon as it cannot reach `atLeast`. The figures are `battle`'s own, without its army-first opening.
 *
 * The first stack killed in a round never strikes in it, whatever the strike order, so the kill order alone bounds
 * the damage: most losing tries stop there, before the bill, the strike order and the rounds.
 */
function lsJudge(atLeast: f64): f64 {
  lsDerived = 0;
  for (let p = 0; p < 4; p += 1) lsSet(lsUse, p, f64At(lsUsed, p));
  for (let m = 0; m < lsMoved; m += 1) {
    const t = i32At(lsTouched, m);
    const count = f64At(lsNext, t);
    const before = f64At(lsNow, t);
    const pool = <i32>cell(t, T_POOL);
    lsSet(lsUse, pool, f64At(lsUse, pool) + (count - before) * cell(t, T_COST));
    if (pool == 1) lsSet(lsUse, 3, f64At(lsUse, 3) + chunks(count) - chunks(before));
  }
  if (
    f64At(lsUse, 0) > header(H_HOUSING_LEADERSHIP) ||
    f64At(lsUse, 1) > header(H_HOUSING_AUTHORITY) ||
    f64At(lsUse, 2) > header(H_HOUSING_DOMINANCE)
  )
    return -Infinity;
  for (let m = 0; m < lsMoved; m += 1) {
    const t = i32At(lsTouched, m);
    lsDerive(lsTried, t, f64At(lsNext, t));
  }
  lsDerived = 1;

  // The touched rows the try fields, in kill order, then one merge with the untouched ones that weighs as it goes:
  // a stack counts once for every round it outlives, and once more unless it is the first to die in its round.
  let news = 0;
  for (let m = 0; m < lsMoved; m += 1) {
    const t = i32At(lsTouched, m);
    if (f64At(lsNext, t) == 0) continue;
    lsInsert(lsNew, news, t, true);
    news += 1;
  }
  const was = f64At(lsWas, R_MIN_DAMAGE);
  let k = 0;
  let sum: f64 = 0.0;
  let at = 0;
  for (let m = 0; m < news; m += 1) {
    const t = i32At(lsNew, m);
    while (at < lsFielded) {
      const other = i32At(lsKept, at);
      if (i32At(lsStamp, other) != lsTry) {
        if (lsDiesFirst(t, other)) break;
        store<i32>(lsRow + ((<usize>k) << 2), other);
        sum += lsRowAt(lsTried, other, LR_DAMAGE) * f64At(lsWeight, k);
        k += 1;
      }
      at += 1;
    }
    store<i32>(lsRow + ((<usize>k) << 2), t);
    sum += lsRowAt(lsTried, t, LR_DAMAGE) * f64At(lsWeight, k);
    k += 1;
  }
  for (; at < lsFielded; at += 1) {
    const other = i32At(lsKept, at);
    if (i32At(lsStamp, other) == lsTry) continue;
    store<i32>(lsRow + ((<usize>k) << 2), other);
    sum += lsRowAt(lsTried, other, LR_DAMAGE) * f64At(lsWeight, k);
    k += 1;
  }
  const most = (sum / was - 1.0) * 100.0;
  if (most < atLeast) return -Infinity;

  if (!lsFree) {
    for (let m = 0; m < lsMoved; m += 1) {
      const t = i32At(lsTouched, m);
      lsPrice(lsTried, t, f64At(lsNext, t));
    }
    lsDerived = 2;
    lsBill(k);
    if (most - 3.0 * lsOver < atLeast) return -Infinity;
  }

  let survived: f64 = 0.0;
  for (let s = 0; s < k; s += 1) {
    const t = i32At(lsRow, s);
    const damage = lsRowAt(lsTried, t, LR_DAMAGE);
    lsSet(stackDamage, s, damage);
    store<i32>(lsAt + ((<usize>t) << 2), s);
    survived += damage * f64At(lsRound, s);
  }
  lsStrikes();
  for (let r = 0; r < k; r += 1) store<i32>(attackers + ((<usize>r) << 2), i32At(lsAt, i32At(lsHit, r)));
  let last: f64;
  if (k <= 64) last = survived + lsDying(k);
  else {
    for (let s = 0; s < k; s += 1) {
      const t = i32At(lsRow, s);
      store<i32>(stackType + ((<usize>s) << 2), t);
      lsSet(stackCount, s, f64At(lsNext, t));
      lsSet(stackBase, s, lsRowAt(lsTried, t, LR_BASE));
    }
    last = journalDamage(k, false);
  }
  return (last / was - 1.0) * 100.0 - 3.0 * lsOver;
}

/** `recoveryOf` over the try's rows, in kill order as it sums them, into `lsOver`. */
function lsBill(k: i32): void {
  if (mode == 2) {
    for (let f = 0; f < FAMILIES; f += 1) lsSet(topTier, f, -Infinity);
    for (let s = 0; s < k; s += 1) {
      const t = i32At(lsRow, s);
      if (cell(t, T_FAMILY_REVIVED) == 0) continue;
      const family = <i32>cell(t, T_FAMILY);
      const tier = cell(t, T_TIER);
      if (tier > f64At(topTier, family)) lsSet(topTier, family, tier);
    }
  }
  let silver: f64 = 0.0;
  let gold: f64 = 0.0;
  let coins: f64 = 0.0;
  let seconds: f64 = 0.0;
  for (let s = 0; s < k; s += 1) {
    const t = i32At(lsRow, s);
    let revive = mode == 1;
    if (mode == 2) {
      const how = cell(t, T_FAMILY_REVIVED);
      revive = how == 2 || (how != 0 && f64At(topTier, <i32>cell(t, T_FAMILY)) == cell(t, T_TIER));
    }
    const at = LR_BILL + (revive ? 4 : 0);
    silver += lsRowAt(lsTried, t, at);
    gold += lsRowAt(lsTried, t, at + 1);
    coins += lsRowAt(lsTried, t, at + 2);
    seconds += lsRowAt(lsTried, t, at + 3);
  }
  lsOver =
    lsAbove(R_SILVER, jsRound(silver)) +
    lsAbove(R_GOLD, jsRound(gold)) +
    lsAbove(R_HIRED, f64At(lsUse, 3)) +
    lsAbove(R_DRAGON_COINS, jsRound(coins)) +
    lsAbove(R_SECONDS, jsRound(seconds));
}

/** Percent of cost `slot` above the march the search started from. */
@inline function lsAbove(slot: i32, now: f64): f64 {
  const was = f64At(lsWas, slot);
  return now > was ? (was > 0 ? (now / was - 1.0) * 100.0 : 100.0) : 0.0;
}

/** What the stacks deal in the round they die, enemy first: one bit a strike rank, the strongest the lowest. */
function lsDying(k: i32): f64 {
  let alive: u64 = 0;
  for (let r = 0; r < k; r += 1) {
    store<i32>(lsRank + ((<usize>i32At(attackers, r)) << 2), r);
    alive |= (<u64>1) << r;
  }
  let total: f64 = 0.0;
  for (let killed = 0; killed < k; killed += enemySquads) {
    const end = min(killed + enemySquads, k);
    let struck: u64 = 0;
    for (let s = killed; s < end - 1; s += 1) {
      alive &= ~((<u64>1) << i32At(lsRank, s));
      const open = alive & ~struck;
      if (open == 0) break;
      const r = <i32>ctz(open);
      struck |= (<u64>1) << r;
      const place = i32At(attackers, r);
      if (place < end) total += f64At(stackDamage, place);
    }
    for (let s = killed; s < end; s += 1) alive &= ~((<u64>1) << i32At(lsRank, s));
  }
  return total;
}

/** The count of `a` that puts its stack about level with `b`'s, in HP (`slot` T_HP) or in base damage (T_STR). */
@inline function lsLevel(slot: i32, a: i32, b: i32): f64 {
  return Math.floor((f64At(lsNext, b) * cell(b, slot)) / cell(a, slot)) + <f64>lsBelow(3);
}

let lsValue: f64 = 0.0; // the points of the march the anneal stands on
let lsTop: f64 = 0.0; // the gain of the best march so far

/**
 * `steps` tries at one temperature. Exported so that it stays a call of its own: a browser runs fresh wasm on quick,
 * slow code and swaps in the optimised one at the next call, so one long call would stay slow to its end.
 */
export function lsBurst(basePtr: usize, capsPtr: usize, outPtr: usize, steps: i32, temp: f64): void {
  const bytes = (<usize>types) << 3;
  for (let step = 0; step < steps; step += 1) {
    const live = lsFielded;
    if (live == 0) return;
    lsTry += 1;
    lsMoved = 0;
    for (let turn = lsRand() < 0.35 ? 2 : 1; turn > 0; turn -= 1) {
      const i = i32At(lsLive, lsBelow(live));
      const j = i32At(lsLive, lsBelow(live));
      const k = lsBelow(types);
      const absent = f64At(lsNext, k) == 0;
      const r = lsRand();
      if (r < 0.47) lsPut(i, lsLevel(T_HP, i, j));
      else if (r < 0.67) lsPut(i, lsLevel(T_STR, i, j));
      else if (r < 0.74) {
        const wide = lsRand() < 0.5 ? 0.1 : 0.8;
        lsPut(i, Math.floor(f64At(lsNext, i) * Math.exp((lsRand() - 0.5) * wide) + 0.5));
      } else if (r < 0.86) {
        const a = lsLevel(T_HP, i, j);
        const b = lsLevel(T_HP, j, i);
        lsPut(i, a);
        lsPut(j, b);
      } else if (r < 0.89 && absent) {
        lsPut(k, lsLevel(T_HP, k, i));
        lsPut(i, 0.0);
      } else if (r < 0.98 && absent) {
        const share = lsRand() < 0.5 ? 1.0 : lsRand();
        lsPut(k, Math.floor((f64At(lsNext, j) * cell(j, T_HP) * share) / cell(k, T_HP)));
      } else lsPut(i, 0.0);
      // One other stack of the pool gives or takes the difference, so the rest keep their places in both orders.
      const other = i32At(lsLive, lsBelow(live));
      if (lsRand() < 0.8 && other != i && cell(other, T_POOL) == cell(i, T_POOL))
        lsPut(
          other,
          f64At(lsNext, other) +
            Math.floor(((f64At(lsNow, i) - f64At(lsNext, i)) * cell(i, T_COST)) / cell(other, T_COST)),
        );
    }
    for (let m = 0; m < lsMoved; m += 1) {
      const t = i32At(lsTouched, m);
      // A mercenary or monster type the march fields stays in it: the plan drops no hired type (S-58 B).
      const least = cell(t, T_POOL) != 0 && f64At(basePtr, t) > 0 ? 1.0 : 0.0;
      lsSet(lsNext, t, max(least, min(f64At(capsPtr, t), f64At(lsNext, t))));
    }
    const atLeast = lsValue + temp * Math.log(1.0 - lsRand());
    const got = lsJudge(atLeast);
    const took = got >= atLeast;
    lsSettle(took);
    if (took) {
      lsValue = got;
      if (lsOver == 0.0 && got > lsTop + 1e-9) {
        battle(lsNow, lsIs);
        if (f64At(lsIs, R_AVG_DAMAGE) >= f64At(lsWas, R_AVG_DAMAGE)) {
          lsTop = got;
          memory.copy(outPtr, lsNow, bytes);
        }
      }
    }
  }
}

/**
 * Re-arrange the march at `basePtr` (f64 × types) under `capsPtr` (f64 × types, never below the march) with `tries`
 * tries. The answer at `outPtr` deals at least the march's damage in both openings' mean and in the worst one, for no
 * more of any cost, or whatever it costs when `free`; returns the worst opening's gain in percent, 0 when the march
 * itself comes back.
 */
export function lastStrike(
  basePtr: usize,
  capsPtr: usize,
  outPtr: usize,
  tries: i32,
  seed: u32,
  free: bool,
): f64 {
  const bytes = (<usize>types) << 3;
  if (lsTypes != types) {
    lsTypes = types;
    lsNow = heap.alloc(bytes);
    lsNext = heap.alloc(bytes);
    lsLive = heap.alloc((<usize>types) << 2);
    lsKept = heap.alloc((<usize>types) << 2);
    lsRow = heap.alloc((<usize>types) << 2);
    lsRank = heap.alloc((<usize>types) << 2);
    lsHits = heap.alloc((<usize>types) << 2);
    lsHit = heap.alloc((<usize>types) << 2);
    lsAt = heap.alloc((<usize>types) << 2);
    lsTouched = heap.alloc((<usize>types) << 2);
    lsStamp = heap.alloc((<usize>types) << 2);
    lsStood = heap.alloc(bytes * LR_SIZE);
    lsTried = heap.alloc(bytes * LR_SIZE);
    lsUsed = heap.alloc(32);
    lsUse = heap.alloc(32);
    lsNew = heap.alloc((<usize>types) << 2);
    lsRound = heap.alloc(bytes);
    lsWeight = heap.alloc(bytes);
    lsWas = heap.alloc((<usize>RECORD_SIZE) << 3);
    lsIs = heap.alloc((<usize>RECORD_SIZE) << 3);
  }
  lsFree = free;
  lsOver = 0.0;
  memory.copy(outPtr, basePtr, bytes);
  battle(basePtr, lsWas);
  if (!(f64At(lsWas, R_MIN_DAMAGE) > 0)) return 0.0;
  for (let t = 0; t < types; t += 1) {
    const round = t / enemySquads;
    lsSet(lsRound, t, <f64>round);
    lsSet(lsWeight, t, <f64>(t % enemySquads == 0 ? round : round + 1));
  }
  memory.fill(lsStamp, 0, (<usize>types) << 2);
  lsTry = 0;
  lsState = seed;
  // The first round roams, the later ones refine the best march so far (experiment 398 swept these and the moves).
  const HOT = 3.0;
  const WARM = 1.2;
  const COLD = 0.01;
  const ROUNDS = 6;
  lsTop = 0.0;
  const span = tries / ROUNDS;
  for (let round = 0; round < ROUNDS; round += 1) {
    memory.copy(lsNow, outPtr, bytes);
    lsStand();
    const hot = round == 0 ? HOT : WARM;
    lsValue = lsTop;
    for (let step = 0; step < span; step += 64) {
      if (lsFielded == 0) return lsTop;
      const temp = hot * Math.pow(COLD / hot, <f64>step / <f64>span);
      lsBurst(basePtr, capsPtr, outPtr, min(64, span - step), temp);
    }
  }
  return lsTop;
}
