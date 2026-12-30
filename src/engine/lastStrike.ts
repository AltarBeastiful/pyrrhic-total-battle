/**
 * **The last strike** (investigation 0028): a stop's marches re-arranged so that more stacks strike in the round they
 * die. The enemy kills the biggest stacks first and the army strikes between the kills, so the first stack killed in
 * a round never strikes in it and the others do only when their base damage puts them next. Where each stack stands
 * in both orders is worth more than any ladder's evenness, and no ladder chooses it stack by stack.
 *
 * The search is the kernel's (`kernel/assembly/index.ts`, `lastStrike`): counts only, a fixed number of tries, scored
 * by the plan's own battle and bill. Its answer never deals less than the march it starts from, in the worst opening
 * or on average, and never costs more of anything.
 */
import { requiredPlanKernel } from './fast';
import { marchResult, planRepeats, priceCounts } from './plan';
import type { CampaignPlan, PlanMarch, PlanRow, PlanTotals } from './plan';
import type { StackRequest } from './types';

type Counts = Record<string, number>;

/** Mercenaries lost for good out of `count` fielded. */
const lost = (count: number): number => Math.ceil(count / 10);

/**
 * `shown` re-arranged within `caps`: the march it starts from when nothing better was found, or `null` when `shown`
 * itself is over the caps (Tight may field stock the later marches have not got) and nothing within them is as good.
 * `free`: the most damage within the caps, whatever it costs.
 */
function rearrange(
  request: StackRequest,
  shown: Counts,
  caps: Counts,
  tries: number,
  free?: { seed: number },
): Counts | null {
  const start: Counts = {};
  let clipped = false;
  for (const [id, count] of Object.entries(shown)) {
    start[id] = Math.min(count, caps[id] ?? count);
    if (start[id] < count) clipped = true;
  }
  const next = requiredPlanKernel().lastStrike(request, start, caps, tries, free);
  const troops = (c: Counts): boolean =>
    request.units.some((unit) => unit.pool === 'leadership' && (c[unit.id] ?? 0) > 0);
  const march = next === null || (troops(shown) && !troops(next)) ? start : next;
  return clipped && !free && !asGood(request, march, shown) ? null : march;
}

/** `now` deals at least what `was` deals, worst and average, keeps its hired types, and costs no more of anything. */
function asGood(request: StackRequest, now: Counts, was: Counts): boolean {
  const [a, b] = [marchResult(request, now).summary, marchResult(request, was).summary];
  const lostOf = (counts: Counts): number => priceCounts(request, counts).mercLost;
  return (
    a.minDamage >= b.minDamage &&
    a.avgDamage >= b.avgDamage &&
    (['silver', 'gold', 'dragonCoins', 'seconds'] as const).every(
      (cost) => a.recovery[cost] <= b.recovery[cost],
    ) &&
    lostOf(now) <= lostOf(was) &&
    request.units.every((u) => u.pool === 'leadership' || !((was[u.id] ?? 0) > 0) || (now[u.id] ?? 0) > 0)
  );
}

const sameCounts = (a: Counts, b: Counts): boolean =>
  Object.keys({ ...a, ...b }).every((id) => (a[id] ?? 0) === (b[id] ?? 0));

/** How many of each stocked type the repeated march may field and still leave the campaign its last march. */
function repeatCaps(request: StackRequest, row: PlanRow): Counts {
  const repeats = planRepeats(row);
  const caps: Counts = {};
  for (const [id, stock] of Object.entries(request.caps)) {
    if (stock === undefined || stock === null) continue;
    const later = row.finaleCounts?.[id] ?? 0;
    let most = stock;
    while (most > 0 && (most + (repeats - 1) * lost(most) > stock || repeats * lost(most) + later > stock))
      most -= 1;
    caps[id] = most;
  }
  return caps;
}

/** A stop re-arranged, and the stop at the figures of its march as it was shown. */
export interface StruckRow {
  struck: PlanRow;
  shown: PlanRow;
}

/** `row` with some of its marches replaced: its totals move by the difference, each march priced as the plan does. */
function reprice(
  request: StackRequest,
  row: PlanRow,
  next: PlanRow,
  moved: readonly { times: number; from: Counts; to: Counts }[],
): PlanRow {
  const priced = moved.map(({ times, from, to }) => ({
    times,
    was: priceCounts(request, from),
    now: priceCounts(request, to),
  }));
  const sum = (of: (march: PlanMarch) => number): number =>
    priced.reduce((total, march) => total + march.times * (of(march.now) - of(march.was)), 0);
  const totalDamage = row.totalDamage + sum((m) => m.damage);
  const hiredDamage = row.hiredDamage + sum((m) => m.hiredDamage);
  const silver = row.silver + sum((m) => m.silver);
  const dragonCoins = row.dragonCoins + sum((m) => m.dragonCoins);
  const mercLost = row.mercLost + sum((m) => m.mercLost);
  const { damage, silver: bill, gold, seconds, ...rest } = priceCounts(request, next.counts);
  return {
    ...next,
    totalDamage,
    hiredDamage,
    silver,
    gold: row.gold + sum((m) => m.gold),
    dragonCoins,
    seconds: row.seconds + sum((m) => m.seconds),
    mercLost,
    damagePerSilver: silver > 0 ? totalDamage / silver : Infinity,
    damagePerMercenary: mercLost > 0 ? hiredDamage / mercLost : Infinity,
    damagePerDragonCoin: dragonCoins > 0 ? totalDamage / dragonCoins : Infinity,
    repeat: {
      damage,
      hiredDamage: rest.hiredDamage,
      silver: bill,
      gold,
      dragonCoins: rest.dragonCoins,
      seconds,
      mercLost: rest.mercLost,
    },
  };
}

/**
 * One stop with its marches re-arranged and re-priced, or the same row when none moved. `shown` is the stop's march
 * as the March draws it (raised by Tight): the search starts there, so it is compared with what the player would see.
 * `free` searches for the most damage the housing and the stock allow, whatever it costs (the `max-damage` stop).
 */
export function strikeRow(
  request: StackRequest,
  row: PlanRow,
  shown: Counts,
  tries: number,
  free?: { seed: number },
): StruckRow {
  const repeats = planRepeats(row);
  const was = reprice(request, row, { ...row, counts: shown }, [
    { times: repeats, from: row.counts, to: shown },
  ]);
  const same: StruckRow = { struck: row, shown: was };
  const moved: { times: number; from: Counts; to: Counts }[] = [];
  let found = false;
  /** One march: `from` as the plan has it, `start` as it is shown. */
  const move = (from: Counts, start: Counts, caps: Counts, times: number): Counts | null => {
    // The march on screen gets the whole search; behind it, a march of a sequence half, the last march a quarter.
    const share = start === shown ? 1 : row.sequence ? 2 : 4;
    const next = rearrange(request, start, caps, Math.round(tries / share), free);
    if (next === null) return null;
    if (!sameCounts(next, start)) found = true;
    if (!sameCounts(next, from)) moved.push({ times, from, to: next });
    return next;
  };

  let next: PlanRow;
  if (row.sequence) {
    // Marches that differ, each on the stock the ones before it left: no type loses more than the plan had it lose,
    // or, when costs do not count, no type fields more than is left.
    const left = { ...request.caps } as Counts;
    const sequence: Counts[] = [];
    for (const [at, counts] of row.sequence.entries()) {
      const caps: Counts = {};
      for (const id of Object.keys(left))
        caps[id] = free ? (left[id] as number) : Math.min(left[id] as number, 10 * lost(counts[id] ?? 0));
      const march = move(counts, at === 0 ? shown : counts, caps, 1);
      if (march === null) return same;
      for (const unit of request.units)
        if (unit.pool === 'authority' && left[unit.id] !== undefined)
          left[unit.id] = (left[unit.id] as number) - lost(march[unit.id] ?? 0);
      sequence.push(march);
    }
    next = { ...row, sequence, counts: sequence[0] ?? row.counts };
  } else {
    const counts = move(row.counts, shown, repeatCaps(request, row), repeats);
    if (counts === null) return same;
    next = { ...row, counts };
    if (row.finaleCounts) {
      const left: Counts = {};
      for (const [id, stock] of Object.entries(request.caps))
        left[id] = Math.max(0, (stock as number) - repeats * lost(counts[id] ?? 0));
      const finale = move(row.finaleCounts, row.finaleCounts, left, 1);
      if (finale === null) return same;
      next.finaleCounts = finale;
    }
  }
  return found ? { struck: { ...reprice(request, row, next, moved), struck: true }, shown: was } : same;
}

/** What a bar promises about its stops, as the names of the promises `rows` breaks. */
function broken(rows: readonly PlanRow[]): Set<string> {
  const out = new Set<string>();
  const stair = rows.filter((row) => row.pick !== 'all-in' && row.pick !== 'thrifty');
  stair.forEach((row, at) => {
    // Along the bar every stop burns more mercenaries and hits harder than those to its left (S-61).
    for (const left of stair.slice(0, at))
      if (row.repeat.mercLost <= left.repeat.mercLost || row.repeat.damage <= left.repeat.damage)
        out.add(`order ${left.pick} ${row.pick}`);
  });
  for (const row of rows) {
    const others = rows.filter((other) => other !== row);
    if (row.pick === 'silver-saver' && others.some((other) => other.silver < row.silver))
      out.add('silver-saver');
    if (row.pick === 'burn-saver' && others.some((other) => other.mercLost < row.mercLost))
      out.add('burn-saver');
    if (row.pick === 'steady-max' && stair.some((other) => other.totalDamage > row.totalDamage))
      out.add('steady-max');
    for (const other of others) if (beats(other, row)) out.add(`beaten ${row.pick} by ${other.pick}`);
  }
  return out;
}

/** `a` is behind `b` on none of damage, silver, mercenaries lost and gold. */
const beats = (a: PlanRow, b: PlanRow): boolean =>
  a.totalDamage >= b.totalDamage && a.silver <= b.silver && a.mercLost <= b.mercLost && a.gold <= b.gold;

/** What leaving a stop out of the bar weighs, in damage gained on the others: 5 %. */
const DROPPED = Math.log(1.05);

/**
 * The bar with its re-arranged stops, under the promises the bar **as shown** held before (`shown`: each stop at the
 * figures of its Tight march): order, names, no stop beaten by another. Where a gain breaks one, each stop is kept
 * re-arranged, put back as it was, or, when another stop now hits harder for no more mercenaries, left out; the
 * choice that gains the most damage over the bar wins. The sweet spot and the silver saver are never left out.
 */
export function strikeBar(
  rows: readonly PlanRow[],
  shown: readonly PlanRow[],
  struck: readonly PlanRow[],
): PlanRow[] {
  const held = new Set([...broken(rows), ...broken(shown)]);
  const choices = rows.map((row, at): { row: PlanRow | null; worth: number }[] => {
    const next = struck[at] as PlanRow;
    const list: { row: PlanRow | null; worth: number }[] = [
      {
        row: next,
        worth: next === row ? 0 : Math.log(next.totalDamage / (shown[at] as PlanRow).totalDamage),
      },
    ];
    if (next !== row) list.push({ row, worth: 0 });
    const overtaken = struck.some(
      (other) =>
        other !== next &&
        other.repeat.mercLost <= next.repeat.mercLost &&
        other.totalDamage >= next.totalDamage,
    );
    if (overtaken && row.pick !== 'sweet-spot' && row.pick !== 'silver-saver')
      list.push({ row: null, worth: -DROPPED });
    return list;
  });
  let best: { bar: PlanRow[]; worth: number } = { bar: [...rows], worth: -Infinity };
  const walk = (at: number, bar: PlanRow[], worth: number): void => {
    const here = choices[at];
    if (here) {
      for (const choice of here) walk(at + 1, choice.row ? [...bar, choice.row] : bar, worth + choice.worth);
      return;
    }
    if (worth > best.worth && [...broken(bar)].every((rule) => held.has(rule))) best = { bar, worth };
  };
  walk(0, [], 0);

  return named(best.bar);
}

/** `bar` with its two efficiencies said on the stops that have them (`PlanRow.bestFor`). */
function named(bar: readonly PlanRow[]): PlanRow[] {
  const top = (of: (row: PlanRow) => number): PlanRow | undefined =>
    bar.reduce<PlanRow | undefined>((most, row) => (most && of(most) >= of(row) ? most : row), undefined);
  const silver = top(({ repeat }) => (repeat.silver > 0 ? repeat.damage / repeat.silver : 0));
  const hired = top(({ repeat }) => (repeat.mercLost > 0 ? repeat.hiredDamage / repeat.mercLost : 0));
  return bar.map((row) => ({ ...row, bestFor: { silver: row === silver, hired: row === hired } }));
}

/**
 * The plan with its bar replaced. The recommendation follows its stop; so do the plan's own totals (the sentence under
 * the bar), and where the plan is on the bar under no stop they become the recommended stop's.
 */
export function withBar(plan: CampaignPlan, bar: readonly PlanRow[]): CampaignPlan {
  if (bar.every((row) => !row.struck)) return plan;
  const nextOf = (was: PlanTotals | undefined): PlanRow | undefined => {
    const row = plan.alternatives.find((r) => r.silver === was?.silver && r.totalDamage === was.totalDamage);
    return row && bar.find((r) => r.pick === row.pick);
  };
  const recommend = nextOf(plan.recommend);
  const own = nextOf(plan) ?? recommend;
  const { totalDamage, hiredDamage, silver, gold, dragonCoins, seconds, mercLost, marches } = own ?? plan;
  return {
    ...plan,
    totalDamage,
    hiredDamage,
    silver,
    gold,
    dragonCoins,
    seconds,
    mercLost,
    marches,
    alternatives: [...bar],
    ...(recommend ? { recommend } : {}),
  };
}

/** Under this much more than the hardest stop already there, "Max damage" would be the same answer twice: 1 %. */
const MAX_DAMAGE_ADDS = 1.01;

/**
 * The plan with its **"Max damage"** stop at the end of the bar (owner, 2026-12-30): the hardest campaign of `found`,
 * whatever it costs, within the housing and the stock. Left out when it adds less than 1 % to the hardest stop there.
 * The other stops, the recommendation and the plan's own totals stay as they are.
 */
export function withMaxDamage(plan: CampaignPlan, found: readonly PlanRow[]): CampaignPlan {
  const best = found.reduce<PlanRow | undefined>(
    (most, row) => (most && most.totalDamage >= row.totalDamage ? most : row),
    undefined,
  );
  const bar = plan.alternatives;
  if (!best || best.totalDamage < MAX_DAMAGE_ADDS * Math.max(...bar.map((row) => row.totalDamage)))
    return plan;
  // What the passes did to the stop it started from says nothing about this march.
  const { putBack: _putBack, retyped: _retyped, ...march } = best;
  return { ...plan, alternatives: named([...bar, { ...march, pick: 'max-damage', struck: true }]) };
}
