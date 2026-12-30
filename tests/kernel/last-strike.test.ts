/**
 * **The last strike** (investigation 0028; `engine/lastStrike.ts`, the kernel's `lastStrike`), on every stop the
 * plan offers on the benchmark armies, as the app runs it (`runStrike`, then `strikeBar`). The figures are read
 * off `marchResult`'s own battle and bill, never off the search's.
 */
import { describe, expect, it } from 'vitest';

import { CAMPAIGN } from '@/config';
import { planCampaign, planMarch, planRepeats, withMethod } from '@/engine';
import { strikeBar, withBar, withMaxDamage, type StruckRow } from '@/engine/lastStrike';
import type { CampaignPlan, PlanRow } from '@/engine/plan';
import type { StackRequest } from '@/engine/types';
import { runPositions, runStrike } from '@/worker/jobs';

import { ACCOUNTS } from '../../tools/theorycraft/384-swan-song.data';
import { requestOf } from '../../tools/theorycraft/swan-climb';
import { commonScenarios, HORIZON } from '../engine/plan-scenarios';

const TRIES = 60_000;
type Counts = Record<string, number>;

interface Case {
  label: string;
  request: StackRequest;
  plan: CampaignPlan;
  found: StruckRow[];
}

function cases(): Case[] {
  const out: Case[] = [];
  // Our benchmark armies, and the fifteen accounts of TotalStack's own benchmark.
  const swan = ACCOUNTS.map((account) => ({ label: account.name, request: requestOf(account) }));
  for (const { label, request: asked } of [...commonScenarios(), ...swan]) {
    let plan: CampaignPlan;
    try {
      plan = planCampaign({
        request: asked,
        marchTarget: HORIZON,
        ...CAMPAIGN.planFixes,
        putBack: CAMPAIGN.putBack,
      });
    } catch {
      continue; // an army the plan refuses has no stop to re-arrange
    }
    const request = withMethod(asked, 'elite');
    out.push({
      label,
      request,
      plan,
      found: plan.alternatives.map((row) => runStrike({ request, row, tries: TRIES })),
    });
  }
  return out;
}

const all = cases();
const struck = all.flatMap(({ label, request, found }) =>
  found.filter((f) => f.struck.struck).map((f) => ({ name: `${label} · ${f.struck.pick}`, request, ...f })),
);

const chunks = (count: number): number => Math.ceil(count / 10);
const barOf = ({ plan, found }: Case): PlanRow[] =>
  strikeBar(
    plan.alternatives,
    found.map((f) => f.shown),
    found.map((f) => f.struck),
  );

/** The march's own summary, and what it loses for good. */
function read(request: StackRequest, counts: Counts) {
  const { summary } = planMarch(request, counts);
  const lost = request.units
    .filter((unit) => unit.pool === 'authority')
    .reduce((sum, unit) => sum + chunks(counts[unit.id] ?? 0), 0);
  return { ...summary, lost };
}

describe('the last strike', () => {
  it('finds something on the benchmark armies', () => {
    expect(struck.length).toBeGreaterThan(0);
  });

  it('never deals less than the march shown before, nor costs more of anything', () => {
    for (const { name, request, struck: after, shown } of struck) {
      const was = read(request, shown.counts);
      const now = read(request, after.counts);
      expect(now.minDamage, name).toBeGreaterThanOrEqual(was.minDamage);
      expect(now.avgDamage, name).toBeGreaterThanOrEqual(was.avgDamage * (1 - 1e-12));
      expect(now.lost, name).toBeLessThanOrEqual(was.lost);
      for (const cost of ['silver', 'gold', 'dragonCoins', 'seconds'] as const)
        expect(now.recovery[cost], `${name} ${cost}`).toBeLessThanOrEqual(was.recovery[cost] + 1e-6);
    }
  });

  it('prices a stop at the figures its march really has', () => {
    for (const { name, request, struck: after } of struck) {
      const now = read(request, after.counts);
      expect(after.repeat.damage, name).toBe(Math.round(now.minDamage));
      expect(after.repeat.silver, name).toBe(Math.round(now.recovery.silver));
      expect(after.repeat.gold, name).toBe(Math.round(now.recovery.gold));
      expect(after.repeat.mercLost, name).toBe(now.lost);
    }
  });

  it('adds up to the campaign, march by march', () => {
    for (const { name, request, struck: after } of struck) {
      const marches: Counts[] = after.sequence ?? [
        ...Array.from({ length: planRepeats(after) }, () => after.counts),
        ...(after.finaleCounts ? [after.finaleCounts] : []),
        ...Array.from({ length: after.tail?.marches ?? 0 }, () => after.tail?.counts ?? {}),
      ];
      const sum = marches.reduce((total, counts) => total + Math.round(read(request, counts).minDamage), 0);
      expect(Math.abs(after.totalDamage - sum), name).toBeLessThanOrEqual(marches.length);
    }
  });

  it('fields a legal march of whole units, with every hired type it had', () => {
    for (const { name, request, struck: after, shown } of struck) {
      for (const pool of ['leadership', 'authority', 'dominance'] as const) {
        const used = request.units
          .filter((unit) => unit.pool === pool)
          .reduce((sum, unit) => sum + (after.counts[unit.id] ?? 0) * unit.cost, 0);
        expect(used, `${name} ${pool}`).toBeLessThanOrEqual(request.housing[pool] + 1e-9);
      }
      for (const count of Object.values(after.counts)) expect(Number.isInteger(count), name).toBe(true);
      for (const unit of request.units)
        if (unit.pool !== 'leadership' && (shown.counts[unit.id] ?? 0) > 0)
          expect(after.counts[unit.id] ?? 0, `${name} ${unit.id}`).toBeGreaterThan(0);
    }
  });

  it('leaves the stock its later marches need', () => {
    for (const { name, request, struck: after } of struck) {
      const marches: Counts[] = after.sequence ?? [
        ...Array.from({ length: planRepeats(after) }, () => after.counts),
        ...(after.finaleCounts ? [after.finaleCounts] : []),
      ];
      for (const unit of request.units) {
        const stock = request.caps[unit.id];
        if (unit.pool !== 'authority' || stock === undefined) continue;
        let left = stock;
        marches.forEach((counts, at) => {
          const count = counts[unit.id] ?? 0;
          expect(count, `${name} ${unit.id} march ${at + 1}`).toBeLessThanOrEqual(left);
          left -= chunks(count);
        });
      }
    }
  });

  it('answers the same march every time', () => {
    const { request, plan, found } = all.find((c) => c.found.some((f) => f.struck.struck)) as Case;
    const again = plan.alternatives.map((row) => runStrike({ request, row, tries: TRIES }));
    expect(again).toEqual(found);
  });
});

describe('the bar over it', () => {
  it('keeps its order, its sweet spot and its silver saver', () => {
    for (const one of all) {
      const bar = barOf(one);
      const stair = bar.filter((row) => row.pick !== 'all-in' && row.pick !== 'thrifty');
      const was = one.plan.alternatives.filter((row) => row.pick !== 'all-in' && row.pick !== 'thrifty');
      const climbs = (rows: PlanRow[]): boolean =>
        rows.every((row, at) => at === 0 || row.repeat.damage > (rows[at - 1] as PlanRow).repeat.damage);
      if (climbs(was)) expect(climbs(stair), one.label).toBe(true);
      for (const pick of ['sweet-spot', 'silver-saver'] as const)
        if (one.plan.alternatives.some((row) => row.pick === pick))
          expect(
            bar.some((row) => row.pick === pick),
            `${one.label} ${pick}`,
          ).toBe(true);
      expect(
        bar.filter((row) => row.bestFor.silver),
        one.label,
      ).toHaveLength(1);
    }
  });

  it('still recommends a stop it carries', () => {
    for (const one of all) {
      const next = withBar(one.plan, barOf(one));
      if (one.plan.recommend === undefined) continue;
      expect(
        next.alternatives.some(
          (row) => row.silver === next.recommend?.silver && row.totalDamage === next.recommend.totalDamage,
        ),
        one.label,
      ).toBe(true);
    }
  });

  it('is shown as it is: Tight does not move a re-arranged march', () => {
    const { request, struck: after } = struck[0] as (typeof struck)[number];
    const tables = runPositions({ request, counts: after.counts, settled: true });
    for (const row of tables.rows)
      for (const unit of request.units) expect(row.counts[unit.id] ?? 0).toBe(after.counts[unit.id] ?? 0);
  });
});

describe('the "Max damage" stop', () => {
  const found = all.map((one) => {
    const plan = withBar(one.plan, barOf(one));
    const row = one.plan.alternatives.reduce((a, b) => (b.totalDamage > a.totalDamage ? b : a));
    const free = [1, 2].map((seed) => runStrike({ ...one, row, tries: 100_000, free: { seed } }).struck);
    return { ...one, plan, next: withMaxDamage(plan, free) };
  });
  const added = found.flatMap(({ label, request, plan, next }) =>
    next.alternatives
      .filter((row) => row.pick === 'max-damage')
      .map((row) => ({ label, request, plan, next, row })),
  );

  it('is added last, over every other stop by 1 % or more, and moves none of them', () => {
    expect(added.length).toBeGreaterThan(10);
    for (const { label, plan, next, row } of added) {
      expect(next.alternatives.at(-1), label).toBe(row);
      const others = next.alternatives.slice(0, -1);
      for (const other of others)
        expect(row.totalDamage / other.totalDamage, label).toBeGreaterThanOrEqual(1.01);
      const figures = (rows: PlanRow[]) => rows.map(({ bestFor: _bestFor, ...rest }) => rest);
      expect(figures(others), label).toEqual(figures(plan.alternatives));
      expect(next.recommend, label).toEqual(plan.recommend);
      expect(next.totalDamage, label).toBe(plan.totalDamage);
      expect(
        next.alternatives.filter((one) => one.bestFor.silver),
        label,
      ).toHaveLength(1);
    }
  });

  it('is not added where it says nothing new', () => {
    for (const { label, plan, next } of found)
      if (next.alternatives.every((row) => row.pick !== 'max-damage')) expect(next, label).toBe(plan);
    const { plan } = found[0] as (typeof found)[number];
    expect(withMaxDamage(plan, [])).toBe(plan);
    expect(withMaxDamage(plan, plan.alternatives)).toBe(plan);
  });

  it('can be marched: whole units in the housing, on the stock each march has left, at the figures it says', () => {
    for (const { label, request, row } of added) {
      const marches: Counts[] = row.sequence ?? [
        ...Array.from({ length: planRepeats(row) }, () => row.counts),
        ...(row.finaleCounts ? [row.finaleCounts] : []),
        ...Array.from({ length: row.tail?.marches ?? 0 }, () => row.tail?.counts ?? {}),
      ];
      const left: Counts = { ...request.caps } as Counts;
      let total = 0;
      for (const [at, counts] of marches.entries()) {
        const name = `${label} march ${at + 1}`;
        for (const pool of ['leadership', 'authority', 'dominance'] as const)
          expect(
            request.units
              .filter((unit) => unit.pool === pool)
              .reduce((sum, unit) => sum + (counts[unit.id] ?? 0) * unit.cost, 0),
            `${name} ${pool}`,
          ).toBeLessThanOrEqual(request.housing[pool] + 1e-9);
        for (const unit of request.units) {
          const count = counts[unit.id] ?? 0;
          expect(Number.isInteger(count), name).toBe(true);
          if (unit.pool !== 'authority' || left[unit.id] === undefined) continue;
          expect(count, `${name} ${unit.id}`).toBeLessThanOrEqual(left[unit.id] as number);
          left[unit.id] = (left[unit.id] as number) - chunks(count);
        }
        total += Math.round(read(request, counts).minDamage);
      }
      expect(Math.abs(row.totalDamage - total), label).toBeLessThanOrEqual(marches.length);
      expect(row.repeat.damage, label).toBe(Math.round(read(request, row.counts).minDamage));
    }
  });
});

/** B-109: the Tight raise of a march with many monsters and thousands of free dominance took minutes. */
it('raises a big monster roster within its budget, and never below the plan', () => {
  const account = ACCOUNTS.find((one) => one.name === 'Max account') as (typeof ACCOUNTS)[number];
  const request = withMethod(requestOf(account), 'elite');
  const { alternatives } = planCampaign({
    request,
    marchTarget: 1,
    ...CAMPAIGN.planFixes,
    putBack: CAMPAIGN.putBack,
  });
  const saver = alternatives.find((row) => row.pick === 'burn-saver') as PlanRow;
  const { own, rows } = runPositions({ request, counts: saver.counts });
  for (const row of rows) {
    expect(row.scored, row.mode).toBeGreaterThan(0);
    // The budget, and the descent under way when it ran out.
    expect(row.scored, row.mode).toBeLessThan(1_000_000);
    expect(row.damage, row.mode).toBeGreaterThanOrEqual(own.damage);
  }
});
