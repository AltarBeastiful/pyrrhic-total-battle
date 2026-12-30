/**
 * **The plan's hot path on the kernel** (AssemblyScript roadmap, step 2): the `PlanKernel` the engine asks for
 * through `src/engine/fast.ts`, over one compiled `kernel/build/kernel.wasm`.
 *
 * Three doors, the three the profile of `planCampaign` found hottest after the sizer's bookkeeping:
 *
 *  - `march` — `marchOf`'s figures (the enemy-first battle, its hired share, the search bill), called by the
 *    scorer on every ladder, by the finale and by the rung-order climb;
 *  - `bill` — `priceMarch`'s `recoveryCosts(...).plan`, called by `ratioOf` on every candidate recorded;
 *  - `sizePool` — the sizer's binary search and exact fill, 200 passes over a pool per call;
 *  - `sizeStacks` (step 3) — the whole sizer as the plan reads it (`sizedCounts` in `plan.ts`): the slots
 *    ranked, every pool sized, the ceilings, the tens and relaxed preservation's battles, answering the
 *    stacks' units and counts in `buildStacks`' order. It sizes on a bound table (the Elite rank is a column
 *    of it, `T.eliteRank`), found by the request or by any bound request with the same units, totals, enemy
 *    and events, and packs the request itself when none is bound.
 *
 * A custom kill order (`sizeStacks` ranks by `buildKillOrder` then) and a search recovery with training cost
 * reductions (`march` and `ladders` bill with them; a training speed reaches no figure they report) are the
 * kernel's too since W16 E3 port (`tests/kernel/ported-declines.test.ts`).
 *
 * `march` and `bill` read a packed request (`packRequest`), one wasm instance per request, bound when
 * `effectiveTable` builds the entries the plan then passes around: an entry is known by identity, so a march
 * of entries from two tables, or from a table nothing bound, is answered `null` and the engine runs its own
 * TypeScript. `sizePool` needs no table and runs on an instance of its own. Nothing allocates per call.
 */
import type { UnitDef } from '../data/types';
import type { LadderKernel, MarchFigures, PlanKernel, PoolSlot } from '../engine/fast';
import { LADDER_ENGINE } from '../engine/fast';
import { buildKillOrder } from '../engine/killOrder';
import type { Effective } from '../engine/plan';
import { effectiveTable } from '../engine/plan';
import type { Bill, MarkerRates } from '../engine/rating';
import { templeDivisor } from '../engine/recovery';
import { RANK_SPREAD } from '../engine/stacker';
import type { RecoveryCost, RecoverySettings, StackRequest, StackingOptions } from '../engine/types';

import { H, HEADER_SIZE, R, RECORD_SIZE, T, TYPE_STRIDE } from './layout';
import { packRequest } from './pack';

interface PlanExports {
  memory: WebAssembly.Memory;
  alloc(bytes: number): number;
  setTable(ptr: number): void;
  battle(countsPtr: number, outPtr: number): void;
  lastStrike(
    basePtr: number,
    capsPtr: number,
    outPtr: number,
    tries: number,
    seed: number,
    free: number,
  ): number;
  march(
    n: number,
    rowsPtr: number,
    countsPtr: number,
    enemy: number,
    searchTemple: number,
    outPtr: number,
  ): void;
  bill(n: number, rowsPtr: number, countsPtr: number, outPtr: number): void;
  sizeStacks(
    n: number,
    rowsPtr: number,
    capsPtr: number,
    housingLeadership: number,
    housingAuthority: number,
    housingDominance: number,
    flags: number,
    spread: number,
    outRowsPtr: number,
    outCountsPtr: number,
    ranksPtr: number,
  ): number;
  setSearchReduction(ptr: number): void;
  enumerate(
    nSlots: number,
    slotsPtr: number,
    nCand: number,
    candPtr: number,
    requiredPtr: number,
    fixedPtr: number,
    capsPtr: number,
    pools: number,
    basePtr: number,
    maxBattles: number,
    outPtr: number,
    assignPtr: number,
    guardPtr: number,
  ): void;
  retypeClimb(
    k: number,
    slotsPtr: number,
    m: number,
    candPtr: number,
    fixedPtr: number,
    basePtr: number,
    guardPtr: number,
    startsPtr: number,
    nStarts: number,
    startScoresPtr: number,
    seedsPtr: number,
    knownPtr: number,
    knownScore: number,
    useSeen: number,
    steps: number,
    bestIn: number,
    outPtr: number,
    assignPtr: number,
  ): void;
  sizerShapeScratch(slot: number): number;
  sizerShape(
    prefixAll: number,
    housingLeadership: number,
    housingAuthority: number,
    housingDominance: number,
    flags: number,
    spread: number,
  ): number;
  sizePool(
    n: number,
    hpPtr: number,
    costPtr: number,
    capPtr: number,
    capacity: number,
    ceiling: number,
    spread: number,
    countsPtr: number,
  ): number;
  ladderScratch(slot: number): number;
  ladderShape(
    m: number,
    len: number,
    learned: number,
    marches: number,
    scale: number,
    gap: number,
    leadership: number,
    housed: number,
    housingLeadership: number,
    housingAuthority: number,
    housingDominance: number,
    budgeted: number,
    budgetPerMarch: number,
    enemy: number,
    searchTemple: number,
    billed: number,
  ): number;
  ladderGrid(
    m: number,
    nDepths: number,
    nGrowths: number,
    marches: number,
    gap: number,
    leadership: number,
    housed: number,
    housingLeadership: number,
    housingAuthority: number,
    housingDominance: number,
    budgeted: number,
    budgetPerMarch: number,
    enemy: number,
    searchTemple: number,
  ): void;
  ladderFinale(
    m: number,
    nDepths: number,
    nGrowths: number,
    gap: number,
    leadership: number,
    housed: number,
    housingLeadership: number,
    housingAuthority: number,
    housingDominance: number,
    budget: number,
    enemy: number,
    searchTemple: number,
  ): number;
}

/** The ladders' scratch slots, mirrored from `G_*` in `kernel/assembly/index.ts`. */
const G = {
  mercs: 1,
  powers: 2,
  order: 3,
  vector: 4,
  held: 5,
  rungs: 6,
  sheltered: 7,
  out: 8,
  depths: 9,
  growths: 10,
  learned: 11,
  orderLen: 12,
  orders: 13,
  status: 14,
  gridRungs: 15,
  gridSheltered: 16,
  gridOut: 17,
} as const;
/** `G_POWER_COUNT` and `G_GRID` of the kernel. */
const POWER_COUNT = 64;
const GRID = 32;

/** One instance's ladder scratch (step 4), reserved on the first `ladders` over it. */
interface LadderScratch {
  ptr: Record<keyof typeof G, number>;
  buffer: ArrayBuffer | null;
  view: {
    mercs: Int32Array;
    powers: Float64Array;
    order: Int32Array;
    vector: Float64Array;
    held: Float64Array;
    rungs: Float64Array;
    sheltered: Float64Array;
    out: Float64Array;
    depths: Int32Array;
    growths: Float64Array;
    learned: Int32Array;
    orderLen: Int32Array;
    orders: Int32Array;
    grid: {
      status: Int32Array;
      rungs: Float64Array;
      sheltered: Float64Array;
      out: Float64Array;
      stride: number;
      serial: number;
    };
  };
  /** How many grids ran over this instance: the last one's answers are the scratch's. */
  serial: number;
  /** The ladder kernel whose hired types, powers and grid the scratch holds now. */
  owner: object | null;
}

function ladderViews(raw: PlanExports, scratch: LadderScratch, types: number): void {
  // A view over a buffer the memory grew out of is detached, and a detached view has no length: that test
  // saves reading `memory.buffer` (a getter that costs) on every call.
  if (scratch.buffer !== null && scratch.view.out.length !== 0) return;
  const buffer = raw.memory.buffer;
  if (scratch.buffer === buffer) return;
  scratch.buffer = buffer;
  const n = Math.max(1, types);
  const p = scratch.ptr;
  scratch.view = {
    mercs: new Int32Array(buffer, p.mercs, n),
    powers: new Float64Array(buffer, p.powers, POWER_COUNT),
    order: new Int32Array(buffer, p.order, n),
    vector: new Float64Array(buffer, p.vector, n),
    held: new Float64Array(buffer, p.held, n),
    rungs: new Float64Array(buffer, p.rungs, n),
    sheltered: new Float64Array(buffer, p.sheltered, n),
    out: new Float64Array(buffer, p.out, 8),
    depths: new Int32Array(buffer, p.depths, GRID),
    growths: new Float64Array(buffer, p.growths, GRID),
    learned: new Int32Array(buffer, p.learned, GRID),
    orderLen: new Int32Array(buffer, p.orderLen, GRID),
    orders: new Int32Array(buffer, p.orders, GRID * n),
    grid: {
      status: new Int32Array(buffer, p.status, GRID * GRID),
      rungs: new Float64Array(buffer, p.gridRungs, GRID * GRID * n),
      sheltered: new Float64Array(buffer, p.gridSheltered, GRID * GRID * n),
      out: new Float64Array(buffer, p.gridOut, GRID * GRID * 8),
      stride: n,
      serial: scratch.serial,
    },
  };
}

/** The sizer shape's scratch slots, mirrored from `S_*` in `kernel/assembly/index.ts`. */
const S = {
  mark: 0,
  merc: 1,
  cap: 2,
  prefix: 3,
  rungRows: 8,
  rungCounts: 9,
  hiredRows: 10,
  hiredCounts: 11,
  hiredLen: 12,
} as const;

/** One instance's sizer-shape scratch (W18 P3.4), reserved on the first `sizerShape` over it. */
interface ShapeScratch {
  ptr: Record<keyof typeof S, number>;
  mark: Int32Array;
  merc: Float64Array;
  cap: Float64Array;
  prefix: Int32Array;
  rungRows: Int32Array;
  rungCounts: Float64Array;
  hiredRows: Int32Array;
  hiredCounts: Float64Array;
  hiredLen: Int32Array;
  /** Row of each unit id. */
  rowOfId: Map<string, number>;
  /** `request.caps[id] ?? MAX_SAFE_INTEGER` by row, per request (a request's caps are read once). */
  capsOf: WeakMap<StackRequest, Float64Array>;
  /** `byId`'s entry of each row, per map, or `null` when one row has none (or not this table's). */
  entriesOf: WeakMap<ReadonlyMap<string, Effective>, readonly Effective[] | null>;
  /** 1 for each row a troop-id set names, per set. */
  prefixOf: WeakMap<ReadonlySet<string>, Int32Array>;
}

function shapeViews(raw: PlanExports, shape: ShapeScratch, types: number): void {
  // A view over a buffer the memory grew out of is detached, and a detached view has no length.
  if (shape.mark.length !== 0) return;
  const buffer = raw.memory.buffer;
  const n = Math.max(1, types);
  const p = shape.ptr;
  shape.mark = new Int32Array(buffer, p.mark, n);
  shape.merc = new Float64Array(buffer, p.merc, n);
  shape.cap = new Float64Array(buffer, p.cap, n);
  shape.prefix = new Int32Array(buffer, p.prefix, n);
  shape.rungRows = new Int32Array(buffer, p.rungRows, n);
  shape.rungCounts = new Float64Array(buffer, p.rungCounts, n);
  shape.hiredRows = new Int32Array(buffer, p.hiredRows, n);
  shape.hiredCounts = new Float64Array(buffer, p.hiredCounts, n);
  shape.hiredLen = new Int32Array(buffer, p.hiredLen, 1);
}

/** `sizeStacks`' option bits, mirrored from `F_*` in `kernel/assembly/index.ts`. */
const SIZER_FLAGS = { ms: 1, relaxed: 2, roundTo10: 4, monstersLast: 8, strict: 16 } as const;

/** `march` and `bill` never read the rates (only `rate` does); the header wants numbers all the same. */
const NO_RATES: MarkerRates = { silver: 1, gold: 1, hired: 1, dragonCoins: 1, seconds: 1 };

/** One request packed into its own instance, with a scratch march of `types` stacks. */
interface Bound {
  request: StackRequest;
  table: Float64Array;
  raw: PlanExports;
  /** Where the table sits in the instance's memory (the header's rates are laid there per `retypeWalk`). */
  tablePtr: number;
  types: number;
  ids: readonly string[];
  rowsPtr: number;
  countsPtr: number;
  outPtr: number;
  buffer: ArrayBuffer | null;
  rows: Int32Array;
  counts: Float64Array;
  out: Float64Array;
  /** The sizer's scratch (`sizeStacks`): rows and caps in, rows and counts out, `types` each. */
  sizerPtrs: { rows: number; caps: number; outRows: number; outCounts: number; ranks: number };
  sizerRows: Int32Array;
  sizerCaps: Float64Array;
  sizerOutRows: Int32Array;
  sizerOutCounts: Float64Array;
  /** The sizer's ranks under a custom kill order, one per slot (`sizeStacks`). */
  sizerRanks: Float64Array;
  /**
   * The search recovery's reduction, one per row (`setSearchReduction`), and the `trainingCostReduction` map
   * it was laid from — `null` while the instance bills with none (the pointer is 0).
   */
  reductionPtr: number;
  reduction: Float64Array;
  reductionOf: object | null;
  /** Row of each unit of `request.units`, by identity. */
  rowOfUnit: Map<UnitDef, number>;
  /** The ladders' scratch (step 4), reserved on the first `ladders` over this instance. */
  ladder: LadderScratch | null;
  /** The sizer shape's scratch (W18 P3.4), reserved on the first `sizerShape` over this instance. */
  shape: ShapeScratch | null;
  /** `lastStrike`'s three count vectors, reserved on the first one over this instance. */
  strikePtrs?: { base: number; caps: number; out: number };
}

/** The last-strike search is seeded: an unseeded search is not a result. */
const STRIKE_SEED = 20_261_229;

function views(bound: Bound): void {
  const buffer = bound.raw.memory.buffer;
  if (bound.buffer === buffer) return;
  bound.buffer = buffer;
  const n = Math.max(1, bound.types);
  bound.rows = new Int32Array(buffer, bound.rowsPtr, n);
  bound.counts = new Float64Array(buffer, bound.countsPtr, n);
  bound.out = new Float64Array(buffer, bound.outPtr, RECORD_SIZE);
  const p = bound.sizerPtrs;
  bound.sizerRows = new Int32Array(buffer, p.rows, n);
  bound.sizerCaps = new Float64Array(buffer, p.caps, n);
  bound.sizerOutRows = new Int32Array(buffer, p.outRows, n);
  bound.sizerOutCounts = new Float64Array(buffer, p.outCounts, n);
  bound.sizerRanks = new Float64Array(buffer, p.ranks, n);
  bound.reduction = new Float64Array(buffer, bound.reductionPtr, n);
}

/**
 * Bill `bound`'s marches with `recovery`'s training cost reductions: each row's `1 − percent / 100`, exactly as
 * `retrainOne` computes it, or none (the kernel's own `1`) when the map is empty. A training speed reaches no
 * figure the march reports, and the temple divisor is passed with each call.
 */
function searchReduction(bound: Bound, recovery: RecoverySettings): void {
  const map = recovery.trainingCostReduction;
  if (bound.reductionOf === map) return;
  if (isEmpty(map)) {
    if (bound.reductionOf === null) return;
    bound.reductionOf = null;
    bound.raw.setSearchReduction(0);
    return;
  }
  views(bound);
  const into = bound.reduction;
  bound.request.units.forEach((unit, row) => {
    const group = unit.group;
    into[row] = 1 - (group === undefined ? 0 : (map[group] ?? 0)) / 100;
  });
  bound.reductionOf = map;
  bound.raw.setSearchReduction(bound.reductionPtr);
}

/** The bounds `sizeStacks` may find by units alone; older ones live only while their request does. */
const UNIT_SIBLINGS = 8;

function sameTable(a: Float64Array, b: Float64Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (!Object.is(a[i], b[i])) return false;
  return true;
}

/**
 * `enemySquadCount(request.enemy)` is a sum of whole squads: anything else is a caller's bug, not a request the
 * TypeScript could answer instead.
 */
function checkEnemy(enemyStacks: number): void {
  if (!Number.isInteger(enemyStacks) || enemyStacks < 0 || enemyStacks > 0x7fffffff)
    throw new Error(`plan kernel: the enemy's squads must be a whole number, got ${String(enemyStacks)}`);
}

function isEmpty(map: object): boolean {
  for (const key in map) if (Object.prototype.hasOwnProperty.call(map, key)) return false;
  return true;
}

export function createPlanKernel(module: WebAssembly.Module): PlanKernel {
  const byRequest = new WeakMap<StackRequest, Bound>();
  /**
   * The bounds by `request.units`, for the sizer: its rows depend on the units, the totals, the enemy and the
   * events alone (`effectiveUnit`, `eliteOrder`, `enemySquadCount`), so a request spread from a bound one with
   * other caps, housing or options sizes on the bound table. The most recent `UNIT_SIBLINGS` only: every
   * bound holds a wasm memory of its own, and a captain screen binds one per lineup (1 140 for 20 captains) on
   * the same units — kept all, they ran the browser out of wasm memory.
   */
  const byUnits = new WeakMap<readonly UnitDef[], Bound[]>();
  const rowOf = new WeakMap<Effective, { bound: Bound; row: number }>();
  /** Each instance's `retypeWalk` scratch. */
  const walkScratch = new WeakMap<Bound, { ptr: number; bytes: number }>();

  const bind = (request: StackRequest, table: readonly Effective[]): Bound | null => {
    let packed;
    try {
      packed = packRequest(request, NO_RATES, table);
    } catch {
      return null;
    }
    const held = byRequest.get(request);
    if (held && sameTable(held.table, packed.table)) return held;
    const raw = new WebAssembly.Instance(module, {}).exports as unknown as PlanExports;
    const types = packed.ids.length;
    const tablePtr = raw.alloc(packed.table.byteLength);
    new Float64Array(raw.memory.buffer, tablePtr, packed.table.length).set(packed.table);
    raw.setTable(tablePtr);
    const n = Math.max(1, types);
    const bound: Bound = {
      request,
      table: packed.table,
      raw,
      tablePtr,
      types,
      ids: packed.ids,
      rowsPtr: raw.alloc(4 * n),
      countsPtr: raw.alloc(8 * n),
      outPtr: raw.alloc(8 * RECORD_SIZE),
      buffer: null,
      rows: new Int32Array(0),
      counts: new Float64Array(0),
      out: new Float64Array(0),
      sizerPtrs: {
        rows: raw.alloc(4 * n),
        caps: raw.alloc(8 * n),
        outRows: raw.alloc(4 * n),
        outCounts: raw.alloc(8 * n),
        ranks: raw.alloc(8 * n),
      },
      sizerRows: new Int32Array(0),
      sizerCaps: new Float64Array(0),
      sizerOutRows: new Int32Array(0),
      sizerOutCounts: new Float64Array(0),
      sizerRanks: new Float64Array(0),
      reductionPtr: raw.alloc(8 * n),
      reduction: new Float64Array(0),
      reductionOf: null,
      rowOfUnit: new Map(request.units.map((unit, row) => [unit, row])),
      ladder: null,
      shape: null,
    };
    views(bound);
    byRequest.set(request, bound);
    const siblings = byUnits.get(request.units);
    if (siblings) {
      siblings.push(bound);
      if (siblings.length > UNIT_SIBLINGS) siblings.shift();
    } else byUnits.set(request.units, [bound]);
    return bound;
  };

  /** Lay `stacks` into their instance's scratch; the instance, or `null` when they are not all its own. */
  const lay = (stacks: readonly { entry: Effective; count: number }[]): Bound | null => {
    const n = stacks.length;
    if (n === 0) return null;
    const first = rowOf.get((stacks[0] as { entry: Effective }).entry);
    if (!first) return null;
    const bound = first.bound;
    if (n > bound.types) return null;
    views(bound);
    const { rows, counts } = bound;
    for (let i = 0; i < n; i += 1) {
      const stack = stacks[i] as { entry: Effective; count: number };
      const at = rowOf.get(stack.entry);
      if (!at || at.bound !== bound) return null;
      rows[i] = at.row;
      counts[i] = stack.count;
    }
    return bound;
  };

  /**
   * The bound the sizer sizes `request` on: its own, or a bound request's with the same units, totals, enemy
   * and events (its rows depend on nothing else), or the request packed here, once (a host sizing before
   * planning, or a test).
   */
  const sizerBound = (request: StackRequest): Bound | null => {
    const sameArmy = (held: Bound): boolean =>
      held.request.totals === request.totals &&
      held.request.enemy === request.enemy &&
      held.request.activeEvents === request.activeEvents;
    let bound = byRequest.get(request);
    if (!bound || !sameArmy(bound)) bound = byUnits.get(request.units)?.find(sameArmy);
    bound ??= bind(request, effectiveTable(request)) ?? undefined;
    return bound ?? null;
  };

  /** `bound`'s sizer-shape scratch, reserved on first use, with views fresh at the call. */
  const shapeScratch = (bound: Bound): ShapeScratch => {
    let shape = bound.shape;
    if (shape === null) {
      const raw = bound.raw;
      const ptr = {} as Record<keyof typeof S, number>;
      for (const key of Object.keys(S) as (keyof typeof S)[]) ptr[key] = raw.sizerShapeScratch(S[key]);
      const none = new Int32Array(0);
      const noneF = new Float64Array(0);
      shape = {
        ptr,
        mark: none,
        merc: noneF,
        cap: noneF,
        prefix: none,
        rungRows: none,
        rungCounts: noneF,
        hiredRows: none,
        hiredCounts: noneF,
        hiredLen: none,
        rowOfId: new Map(bound.ids.map((id, row) => [id, row])),
        capsOf: new WeakMap(),
        entriesOf: new WeakMap(),
        prefixOf: new WeakMap(),
      };
      bound.shape = shape;
    }
    shapeViews(bound.raw, shape, bound.types);
    return shape;
  };

  // `SEARCH_RECOVERY` is one object; its temple divisor is read once.
  let searchRecovery: RecoverySettings | null = null;
  let searchTemple = 1;

  // The sizer's own instance and scratch, grown on demand.
  let sizer: PlanExports | null = null;
  let room = 0;
  let hpPtr = 0;
  let costPtr = 0;
  let capPtr = 0;
  let poolPtr = 0;
  let sizerBuffer: ArrayBuffer | null = null;
  let hpView = new Float64Array(0);
  let costView = new Float64Array(0);
  let capView = new Float64Array(0);
  let poolView = new Float64Array(0);

  type RetypeGuard = Parameters<PlanKernel['retypeWalk']>[6];
  /**
   * What `retypeWalk` and `retypeClimb` lay alike: the rates in the header, the slots, the hired counts as the
   * fixed counts (no caps), the march's record, the guards and the troop rows, in the instance's scratch.
   */
  const layRetype = (
    request: StackRequest,
    rates: MarkerRates,
    troops: readonly Effective[],
    slots: readonly number[],
    hired: Record<string, number>,
    base: Bill,
    guard: RetypeGuard,
  ) => {
    let bound = byRequest.get(request);
    if (!bound) {
      effectiveTable(request);
      bound = byRequest.get(request);
      if (!bound) return null;
    }
    const { raw, ids } = bound;
    const k = slots.length;
    const m = troops.length;
    const rows = troops.map((entry) => ids.indexOf(entry.id));
    if (k === 0 || m === 0 || rows.some((row) => row < 0)) return null;
    // The rates the walk rates with: the header's, laid for this call (no other door reads them).
    const header = new Float64Array(raw.memory.buffer, bound.tablePtr, HEADER_SIZE);
    header[H.rateSilver] = rates.silver;
    header[H.rateGold] = rates.gold;
    header[H.rateHired] = rates.hired;
    header[H.rateDragonCoins] = rates.dragonCoins;
    header[H.rateSeconds] = rates.seconds;
    const n = Math.max(1, bound.types);
    const bytes = 8 * (k + n + n + RECORD_SIZE + 8 + 3 + 3) + 4 * (m + 3 * k + 3 * k + 3 + k) + m + 16;
    // Scratch reserved once per instance and grown only when a call needs more (the bump allocator never frees).
    let scratch = walkScratch.get(bound);
    if (!scratch || scratch.bytes < bytes) {
      scratch = { ptr: raw.alloc(bytes), bytes };
      walkScratch.set(bound, scratch);
    }
    let cursor = scratch.ptr;
    const take = (size: number): number => {
      const ptr = cursor;
      cursor += size;
      return ptr;
    };
    const slotsPtr = take(8 * k);
    const fixedPtr = take(8 * n);
    const capsPtr = take(8 * n);
    const basePtr = take(8 * RECORD_SIZE);
    const outPtr = take(8 * 8);
    const guardPtr = take(8 * 3);
    const startScoresPtr = take(8 * 3);
    const candPtr = take(4 * m);
    const assignPtr = take(4 * 3 * k);
    const startsPtr = take(4 * 3 * k);
    const seedsPtr = take(4 * 3);
    const knownPtr = take(4 * k);
    const requiredPtr = take(m);
    const buffer = raw.memory.buffer;
    new Float64Array(buffer, slotsPtr, k).set(slots);
    const fixed = new Float64Array(buffer, fixedPtr, n);
    const caps = new Float64Array(buffer, capsPtr, n);
    for (let t = 0; t < bound.types; t += 1) {
      fixed[t] = hired[ids[t] as string] ?? 0;
      caps[t] = Infinity;
    }
    const record = new Float64Array(buffer, basePtr, RECORD_SIZE);
    record[R.minDamage] = base.damage;
    record[R.silver] = base.silver ?? 0;
    record[R.gold] = base.gold ?? 0;
    record[R.hired] = base.hired ?? 0;
    record[R.dragonCoins] = base.dragonCoins ?? 0;
    record[R.seconds] = base.seconds ?? 0;
    const guarded = new Float64Array(buffer, guardPtr, 3);
    guarded[0] = guard.silverCeiling ?? Infinity;
    guarded[1] = guard.holdDamagePerSilver === true ? 1 : 0;
    guarded[2] = guard.secondsCeiling ?? Infinity;
    return {
      raw,
      k,
      m,
      rows,
      slotsPtr,
      fixedPtr,
      capsPtr,
      basePtr,
      outPtr,
      guardPtr,
      candPtr,
      assignPtr,
      requiredPtr,
      startScoresPtr,
      startsPtr,
      seedsPtr,
      knownPtr,
    };
  };

  return {
    retypeWalk(request, rates, troops, slots, hired, base, guard) {
      const laid = layRetype(request, rates, troops, slots, hired, base, guard);
      if (!laid) return null;
      const {
        raw,
        k,
        m,
        rows,
        slotsPtr,
        fixedPtr,
        capsPtr,
        basePtr,
        outPtr,
        guardPtr,
        candPtr,
        assignPtr,
        requiredPtr,
      } = laid;
      const buffer = raw.memory.buffer;
      new Int32Array(buffer, candPtr, m).set(rows);
      new Uint8Array(buffer, requiredPtr, m).fill(0);
      raw.enumerate(
        k,
        slotsPtr,
        m,
        candPtr,
        requiredPtr,
        fixedPtr,
        capsPtr,
        1,
        basePtr,
        Infinity,
        outPtr,
        assignPtr,
        guardPtr,
      );
      const out = new Float64Array(raw.memory.buffer, outPtr, 8);
      const tried = out[0] as number;
      const rating = out[2] as number;
      const assignment = new Int32Array(raw.memory.buffer, assignPtr, k);
      let counts: Record<string, number> | null = null;
      if (Number.isFinite(rating) && assignment[0]! >= 0) {
        counts = { ...hired };
        for (let slot = 0; slot < k; slot += 1) {
          const t = troops[assignment[slot] as number] as Effective;
          counts[t.id] = Math.ceil((slots[slot] as number) / t.hp);
        }
      }
      return { tried, rating, counts };
    },

    retypeClimb(
      request,
      rates,
      troops,
      slots,
      hired,
      base,
      guard,
      starts,
      known,
      useSeen,
      steps,
      bestRating,
    ) {
      const k = slots.length;
      if (k > 16 || troops.length > 255 || starts.length > 3) return null;
      const laid = layRetype(request, rates, troops, slots, hired, base, guard);
      if (!laid) return null;
      const { raw, m, rows, slotsPtr, fixedPtr, basePtr, outPtr, guardPtr, candPtr, assignPtr } = laid;
      const buffer = raw.memory.buffer;
      new Int32Array(buffer, candPtr, m).set(rows);
      const startsView = new Int32Array(buffer, laid.startsPtr, starts.length * k);
      const scores = new Float64Array(buffer, laid.startScoresPtr, starts.length);
      const seeds = new Int32Array(buffer, laid.seedsPtr, starts.length);
      starts.forEach((start, i) => {
        startsView.set(start.types, i * k);
        scores[i] = start.score === null ? NaN : start.score;
        seeds[i] = start.seed;
      });
      if (known) new Int32Array(buffer, laid.knownPtr, k).set(known.types);
      raw.retypeClimb(
        k,
        slotsPtr,
        m,
        candPtr,
        fixedPtr,
        basePtr,
        guardPtr,
        laid.startsPtr,
        starts.length,
        laid.startScoresPtr,
        laid.seedsPtr,
        known ? laid.knownPtr : 0,
        known ? known.score : 0,
        useSeen ? 1 : 0,
        steps,
        bestRating,
        outPtr,
        assignPtr,
      );
      const out = new Float64Array(raw.memory.buffer, outPtr, 8);
      if (out[4] !== 0) return null;
      return {
        tried: out[0] as number,
        improved: out[1] === 1,
        rating: out[2] as number,
        seed: out[3] as number,
        types: Array.from(new Int32Array(raw.memory.buffer, assignPtr, k)),
      };
    },

    bindTable(request, table) {
      const bound = bind(request, table);
      if (!bound) return;
      table.forEach((entry, row) => rowOf.set(entry, { bound, row }));
    },

    march(stacks, enemyStacks, recovery): MarchFigures | null {
      if (recovery !== searchRecovery) {
        searchRecovery = recovery;
        searchTemple = templeDivisor(recovery.templeLevel);
      }
      checkEnemy(enemyStacks);
      const bound = lay(stacks);
      if (!bound) return null;
      searchReduction(bound, recovery);
      bound.raw.march(stacks.length, bound.rowsPtr, bound.countsPtr, enemyStacks, searchTemple, bound.outPtr);
      const out = bound.out;
      return {
        damage: out[0] as number,
        hiredDamage: out[1] as number,
        silver: out[2] as number,
        gold: out[3] as number,
        mercLost: out[4] as number,
        strikes: out[5] as number,
      };
    },

    bill(stacks, recovery): RecoveryCost | null {
      const bound = lay(stacks);
      if (!bound || recovery !== bound.request.recovery) return null;
      bound.raw.bill(stacks.length, bound.rowsPtr, bound.countsPtr, bound.outPtr);
      const out = bound.out;
      return {
        silver: out[0] as number,
        gold: out[1] as number,
        dragonCoins: out[2] as number,
        seconds: out[3] as number,
      };
    },

    marchBill(request: StackRequest, counts: Record<string, number>): Bill | null {
      // Packed by `effectiveTable` (which binds through this kernel) the first time, known by identity after.
      let bound = byRequest.get(request);
      if (!bound) {
        effectiveTable(request);
        bound = byRequest.get(request);
        if (!bound) return null;
      }
      views(bound);
      const into = bound.counts;
      const ids = bound.ids;
      for (let t = 0; t < ids.length; t += 1) into[t] = counts[ids[t] as string] ?? 0;
      bound.raw.battle(bound.countsPtr, bound.outPtr);
      const out = bound.out;
      return {
        damage: out[R.minDamage] as number,
        silver: out[R.silver] as number,
        gold: out[R.gold] as number,
        hired: out[R.hired] as number,
        dragonCoins: out[R.dragonCoins] as number,
        seconds: out[R.seconds] as number,
      };
    },

    lastStrike(request, counts, caps, tries, free) {
      let bound = byRequest.get(request);
      if (!bound) {
        effectiveTable(request);
        bound = byRequest.get(request);
        if (!bound) return null;
      }
      const { raw, ids, types } = bound;
      if (types === 0) return null;
      bound.strikePtrs ??= {
        base: raw.alloc(types * 8),
        caps: raw.alloc(types * 8),
        out: raw.alloc(types * 8),
      };
      const at = bound.strikePtrs;
      const base = new Float64Array(raw.memory.buffer, at.base, types);
      const most = new Float64Array(raw.memory.buffer, at.caps, types);
      ids.forEach((id, row) => {
        base[row] = counts[id] ?? 0;
        most[row] = Math.max(base[row] as number, caps[id] ?? Number.MAX_SAFE_INTEGER);
      });
      if (
        !(raw.lastStrike(at.base, at.caps, at.out, tries, STRIKE_SEED + (free?.seed ?? 0), free ? 1 : 0) > 0)
      )
        return null;
      const found = new Float64Array(raw.memory.buffer, at.out, types);
      const next: Record<string, number> = {};
      ids.forEach((id, row) => {
        if ((found[row] as number) > 0) next[id] = found[row] as number;
      });
      return next;
    },

    sizeStacks(request, units, caps, options: StackingOptions) {
      const bound = sizerBound(request);
      if (!bound) return null;
      views(bound);
      const { rowOfUnit, sizerRows, sizerCaps } = bound;
      const n = units.length;
      if (n > bound.types) return null;
      let last = -1;
      for (let i = 0; i < n; i += 1) {
        const unit = units[i] as UnitDef;
        const row = rowOfUnit.get(unit);
        // `units` must be `request.units` filtered in its own order: the Elite rank of the subset is then the
        // table's.
        if (row === undefined || row <= last) return null;
        last = row;
        sizerRows[i] = row;
        sizerCaps[i] = caps[unit.id] ?? Number.MAX_SAFE_INTEGER;
      }
      const flags =
        (options.method === 'ms' ? SIZER_FLAGS.ms : 0) |
        (options.relaxedPreservation === true ? SIZER_FLAGS.relaxed : 0) |
        (options.roundTo10 ? SIZER_FLAGS.roundTo10 : 0) |
        (options.monstersLast ? SIZER_FLAGS.monstersLast : 0) |
        (options.strictMercsAboveMonsters ? SIZER_FLAGS.strict : 0);
      const p = bound.sizerPtrs;
      // A custom kill order ranks the slots by `buildKillOrder(units, options)` (`stacker.ts`'s `buildOrderIndex`
      // over the sized units): the kernel takes each slot's place in it.
      let ranksPtr = 0;
      if (options.method === 'custom' && (options.customOrder?.length ?? 0) > 0) {
        const place = new Map(buildKillOrder(units as UnitDef[], options).map((id, index) => [id, index]));
        for (let i = 0; i < n; i += 1)
          bound.sizerRanks[i] = place.get((units[i] as UnitDef).id) ?? Number.MAX_SAFE_INTEGER;
        ranksPtr = p.ranks;
      }
      const housing = request.housing;
      const k = bound.raw.sizeStacks(
        n,
        p.rows,
        p.caps,
        housing.leadership,
        housing.authority,
        housing.dominance,
        flags,
        RANK_SPREAD,
        p.outRows,
        p.outCounts,
        ranksPtr,
      );
      if (k < 0) return null;
      // Its first call reserves the sizer's scratch, which may have grown the memory: read through fresh views.
      views(bound);
      const ids = bound.ids;
      const out: { unitId: string; count: number }[] = new Array(k);
      for (let s = 0; s < k; s += 1) {
        out[s] = {
          unitId: ids[bound.sizerOutRows[s] as number] as string,
          count: bound.sizerOutCounts[s] as number,
        };
      }
      return out;
    },

    sizerShape(request, byId, mercs, method, troopIds) {
      const bound = sizerBound(request);
      if (!bound) return null;
      const shape = shapeScratch(bound);
      const { ids, types } = bound;
      let entries = shape.entriesOf.get(byId);
      if (entries === undefined) {
        // Each row's entry, and only where it is this table's own unit at this table's HP: the split reads
        // the entry's pool and the shelter its HP, where the kernel reads the row's.
        const units = bound.request.units;
        const list: Effective[] = [];
        for (let row = 0; row < types; row += 1) {
          const entry = byId.get(ids[row] as string);
          const unit = units[row] as UnitDef;
          if (
            entry === undefined ||
            entry.unit !== unit ||
            entry.pool !== unit.pool ||
            !Object.is(entry.hp, bound.table[HEADER_SIZE + row * TYPE_STRIDE + T.hp])
          ) {
            entries = null;
            break;
          }
          list.push(entry);
        }
        if (entries === undefined) entries = list;
        shape.entriesOf.set(byId, entries);
      }
      if (entries === null) return null;
      let caps = shape.capsOf.get(request);
      if (caps === undefined) {
        caps = new Float64Array(types);
        for (let row = 0; row < types; row += 1)
          caps[row] = request.caps[ids[row] as string] ?? Number.MAX_SAFE_INTEGER;
        shape.capsOf.set(request, caps);
      }
      shape.cap.set(caps);
      const { mark, merc } = shape;
      mark.fill(0);
      for (let i = 0; i < mercs.length; i += 1) {
        const stack = mercs[i] as { entry: Effective; count: number };
        const row = shape.rowOfId.get(stack.entry.id);
        if (row === undefined) continue;
        // `caps[id] = count` (the last one written wins) and the fielded ids those above 0.
        mark[row] = (mark[row] as number) | (stack.count > 0 ? 3 : 1);
        merc[row] = stack.count;
      }
      if (troopIds !== undefined) {
        let mask = shape.prefixOf.get(troopIds);
        if (mask === undefined) {
          mask = new Int32Array(types);
          for (let row = 0; row < types; row += 1) mask[row] = troopIds.has(ids[row] as string) ? 1 : 0;
          shape.prefixOf.set(troopIds, mask);
        }
        shape.prefix.set(mask);
      }
      const options = request.options;
      const flags =
        (method === 'elite' ? 0 : SIZER_FLAGS.ms) |
        (method === 'msRelaxed' ? SIZER_FLAGS.relaxed : 0) |
        (options.roundTo10 ? SIZER_FLAGS.roundTo10 : 0) |
        (options.monstersLast ? SIZER_FLAGS.monstersLast : 0) |
        (options.strictMercsAboveMonsters ? SIZER_FLAGS.strict : 0);
      const housing = request.housing;
      const r = bound.raw.sizerShape(
        troopIds === undefined ? 1 : 0,
        housing.leadership,
        housing.authority,
        housing.dominance,
        flags,
        RANK_SPREAD,
      );
      if (r < 0) return null;
      const rungs: { entry: Effective; count: number }[] = new Array(r);
      for (let i = 0; i < r; i += 1)
        rungs[i] = {
          entry: entries[shape.rungRows[i] as number] as Effective,
          count: shape.rungCounts[i] as number,
        };
      const h = shape.hiredLen[0] as number;
      const hired: { entry: Effective; count: number }[] = new Array(h);
      for (let i = 0; i < h; i += 1)
        hired[i] = {
          entry: entries[shape.hiredRows[i] as number] as Effective,
          count: shape.hiredCounts[i] as number,
        };
      return { rungs, mercs: hired };
    },

    ladders(troops, mercTypes, enemyStacks, recovery, powers, depths, growths): LadderKernel | null {
      checkEnemy(enemyStacks);
      const firstEntry = troops[0] ?? mercTypes[0];
      const first = firstEntry && rowOf.get(firstEntry);
      if (!first) return null;
      const bound = first.bound;
      const m = mercTypes.length;
      if (troops.length + m > bound.types || troops.length > POWER_COUNT || powers.length < POWER_COUNT)
        return null;
      // The finale's grid is the engine's `DEPTHS` × `LADDER_GROWTHS`, constants that fit the kernel's scratch.
      if (depths.length > GRID || growths.length > GRID)
        throw new Error(
          `plan kernel: a finale grid of ${String(depths.length)} × ${String(growths.length)} exceeds ${String(GRID)} × ${String(GRID)}`,
        );
      if (!depths.every((depth) => Number.isInteger(depth) && depth >= 1))
        throw new Error(`plan kernel: finale depths must be integers of 1 or more, got ${depths.join(', ')}`);
      // Every entry one row of this instance, no row twice: a march then never fields more stacks than the
      // table has types, the bound the kernel's scratch is sized by.
      const mercRows = new Int32Array(m);
      const troopRows = new Int32Array(troops.length);
      const mercSet = new Set<number>();
      const troopSet = new Set<number>();
      for (let i = 0; i < m; i += 1) {
        const at = rowOf.get(mercTypes[i] as Effective);
        if (!at || at.bound !== bound || mercSet.has(at.row)) return null;
        mercSet.add(at.row);
        mercRows[i] = at.row;
      }
      for (let i = 0; i < troops.length; i += 1) {
        const at = rowOf.get(troops[i] as Effective);
        if (!at || at.bound !== bound || troopSet.has(at.row) || mercSet.has(at.row)) return null;
        troopSet.add(at.row);
        troopRows[i] = at.row;
      }
      const raw = bound.raw;
      if (!bound.ladder) {
        const ptr = {} as Record<keyof typeof G, number>;
        for (const key of Object.keys(G) as (keyof typeof G)[]) ptr[key] = raw.ladderScratch(G[key]);
        bound.ladder = {
          ptr,
          buffer: null,
          view: null as unknown as LadderScratch['view'],
          owner: null,
          serial: 0,
        };
      }
      const scratch = bound.ladder;
      const temple = templeDivisor(recovery.templeLevel);
      const stride = Math.max(1, bound.types);
      /** An order's rows — a learned order is a permutation of some troop types — or `null` if not one. */
      const ordersRows = new WeakMap<readonly Effective[], Int32Array | null>();
      const rowsOfOrder = (order: readonly Effective[]): Int32Array | null => {
        let rows = ordersRows.get(order);
        if (rows !== undefined) return rows;
        rows = new Int32Array(order.length);
        const seen = new Set<number>();
        for (let i = 0; i < order.length; i += 1) {
          const at = rowOf.get(order[i] as Effective);
          if (!at || at.bound !== bound || !troopSet.has(at.row) || seen.has(at.row)) {
            rows = null;
            break;
          }
          seen.add(at.row);
          rows[i] = at.row;
        }
        ordersRows.set(order, rows);
        return rows;
      };
      // `troops.slice(-depth)` for an integer depth of 1 or more.
      const ranking = (depth: number): Int32Array => troopRows.subarray(Math.max(0, troops.length - depth));
      const vector = new Float64Array(m);
      const held = new Float64Array(m);
      const kernel: LadderKernel = {
        vector,
        held,
        rungs: new Float64Array(0),
        sheltered: new Float64Array(0),
        out: new Float64Array(0),
        recovery: bound.request.recovery,
        shape(marches, depth, scale, order, gap, leadership, housing, budgetPerMarch) {
          // The scorer asks the kernel for a depth of 1 or more only (a lower depth is the sizer's march).
          if (!Number.isInteger(depth) || depth < 1)
            throw new Error(
              `plan kernel: a ladder shape needs an integer depth of 1 or more, got ${String(depth)}`,
            );
          const rows = order === undefined ? ranking(depth) : rowsOfOrder(order);
          if (rows === null) return LADDER_ENGINE;
          activate();
          const view = scratch.view;
          view.order.set(rows);
          view.vector.set(vector);
          view.held.set(held);
          return raw.ladderShape(
            m,
            rows.length,
            order === undefined ? 0 : 1,
            marches,
            scale,
            gap,
            leadership,
            housing ? 1 : 0,
            housing ? housing.leadership : 0,
            housing ? housing.authority : 0,
            housing ? housing.dominance : 0,
            budgetPerMarch === undefined ? 0 : 1,
            budgetPerMarch ?? 0,
            enemyStacks,
            temple,
            1,
          );
        },
        finale(orders, gap, leadership, housing, budget) {
          activate();
          const view = scratch.view;
          if (!layOrders(orders)) return null;
          view.vector.set(vector);
          const best = raw.ladderFinale(
            m,
            depths.length,
            growths.length,
            gap,
            leadership,
            housing ? 1 : 0,
            housing ? housing.leadership : 0,
            housing ? housing.authority : 0,
            housing ? housing.dominance : 0,
            budget,
            enemyStacks,
            temple,
          );
          return best === -2 ? null : best;
        },
        grid(marches, orders, gap, leadership, housing, budgetPerMarch) {
          activate();
          const view = scratch.view;
          if (!layOrders(orders)) return -1;
          view.vector.set(vector);
          view.held.set(held);
          raw.ladderGrid(
            m,
            depths.length,
            growths.length,
            marches,
            gap,
            leadership,
            housing ? 1 : 0,
            housing ? housing.leadership : 0,
            housing ? housing.authority : 0,
            housing ? housing.dominance : 0,
            budgetPerMarch === undefined ? 0 : 1,
            budgetPerMarch ?? 0,
            enemyStacks,
            temple,
          );
          scratch.serial += 1;
          return scratch.serial;
        },
        gridView() {
          ladderViews(raw, scratch, bound.types);
          const grid = scratch.view.grid;
          grid.serial = scratch.serial;
          return grid;
        },
      };
      /** Each depth's order into the scratch (the ranking's where none is learned); false if one is unreadable. */
      const layOrders = (orders: readonly (readonly Effective[] | undefined)[]): boolean => {
        const view = scratch.view;
        for (let j = 0; j < depths.length; j += 1) {
          const order = orders[j];
          const rows = order === undefined ? ranking(depths[j] as number) : rowsOfOrder(order);
          if (rows === null) return false;
          view.learned[j] = order === undefined ? 0 : 1;
          view.orderLen[j] = rows.length;
          view.orders.set(rows, j * stride);
        }
        return true;
      };
      /**
       * Fresh views, this kernel's hired types, powers and grid in the instance's scratch, and its recovery's
       * reductions on the instance's march (`march` may have billed another one there since).
       */
      const activate = (): void => {
        searchReduction(bound, recovery);
        ladderViews(raw, scratch, bound.types);
        if (scratch.owner !== kernel) {
          scratch.owner = kernel;
          const view = scratch.view;
          view.mercs.set(mercRows);
          for (let k = 0; k < POWER_COUNT; k += 1) view.powers[k] = powers[k] as number;
          for (let j = 0; j < depths.length; j += 1) view.depths[j] = depths[j] as number;
          for (let g = 0; g < growths.length; g += 1) view.growths[g] = growths[g] as number;
        }
        const view = scratch.view;
        kernel.rungs = view.rungs;
        kernel.sheltered = view.sheltered;
        kernel.out = view.out;
      };
      return kernel;
    },

    sizePool(slots: readonly PoolSlot[], capacity: number, ceiling: number | undefined, spread: number) {
      if (ceiling !== undefined && Number.isNaN(ceiling)) return null;
      const n = slots.length;
      if (!sizer) sizer = new WebAssembly.Instance(module, {}).exports as unknown as PlanExports;
      if (n > room) {
        room = Math.max(n, 2 * room, 16);
        hpPtr = sizer.alloc(8 * room);
        costPtr = sizer.alloc(8 * room);
        capPtr = sizer.alloc(8 * room);
        poolPtr = sizer.alloc(8 * room);
        sizerBuffer = null;
      }
      if (sizerBuffer !== sizer.memory.buffer) {
        sizerBuffer = sizer.memory.buffer;
        hpView = new Float64Array(sizerBuffer, hpPtr, room);
        costView = new Float64Array(sizerBuffer, costPtr, room);
        capView = new Float64Array(sizerBuffer, capPtr, room);
        poolView = new Float64Array(sizerBuffer, poolPtr, room);
      }
      for (let i = 0; i < n; i += 1) {
        const slot = slots[i] as PoolSlot;
        hpView[i] = slot.hp;
        costView[i] = slot.cost;
        capView[i] = slot.cap;
      }
      const used = sizer.sizePool(n, hpPtr, costPtr, capPtr, capacity, ceiling ?? NaN, spread, poolPtr);
      for (let i = 0; i < n; i += 1) (slots[i] as PoolSlot).count = poolView[i] as number;
      return used;
    },
  };
}
