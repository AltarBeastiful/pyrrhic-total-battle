/**
 * **"Max damage", on demand** (owner, 2026-12-30: *"build the Max damage button … make it subtle and possibly create
 * a quick estimate so we know what we'll get"*). Generate no longer searches it: under the plan a short search says
 * about how much more the march would hit for, and a press searches in full and adds the stop.
 *
 * Both start from the hardest stop on the bar as it stands (experiment 405: as good as starting from the plan's).
 * The short search's march stays a candidate of the full one, so a press gives at least what was announced.
 */
import { create } from 'zustand';

import { CAMPAIGN } from '@/config';
import { withMaxDamage } from '@/engine/lastStrike';
import type { CampaignPlan, PlanRow } from '@/engine/plan';
import type { StackRequest } from '@/engine/types';
import { createCalcClient, isAbortError, type CalcClient } from '@/worker/client';

import { advisorPoolUnlessBusy } from './advisorSearch';
import { extendPlan, planId } from './positionsSearch';
import { useRunStore } from './runStore';

export interface MaxDamageState {
  /** The plan the rest is about (`planId`), or `null`. */
  id: number | null;
  /** The short search's march: `null` while it runs, or when it found nothing. */
  preview: PlanRow | null;
  /** `adds-nothing`: the full search came out under 1 % above the hardest stop, so no stop was added. */
  status: 'ready' | 'searching' | 'adds-nothing';
  /** Stop whatever is running and forget: a Generate is starting and wants the workers. */
  cancel: () => void;
  /** Start the short search of `plan`, once; another plan's searches are stopped. */
  ask: (plan: CampaignPlan, request: StackRequest) => void;
  /** Search in full; the plan with the stop, now on the run store, or `null` when nothing was added. */
  search: (plan: CampaignPlan, request: StackRequest) => Promise<CampaignPlan | null>;
}

/** A worker of its own, as the bar's tables have (`positionsSearch.ts`); disposed to stop a search. */
let client: CalcClient | null = null;
let controller = new AbortController();
let previewed: Promise<PlanRow | null> = Promise.resolve(null);

const calc = (): CalcClient => (client ??= createCalcClient());

function stop(): void {
  controller.abort();
  controller = new AbortController();
  client?.dispose();
  client = null;
}

const hardest = (rows: readonly PlanRow[]): PlanRow =>
  rows.reduce((most, row) => (row.totalDamage > most.totalDamage ? row : most));

export const useMaxDamageStore = create<MaxDamageState>()((set, get) => ({
  id: null,
  preview: null,
  status: 'ready',
  cancel: () => {
    stop();
    set({ id: null, preview: null, status: 'ready' });
  },
  ask: (plan, request) => {
    const id = planId(plan);
    if (get().id === id) return;
    stop();
    set({ id, preview: null, status: 'ready' });
    const tries = CAMPAIGN.lastStrike.maxDamage.previewTries;
    previewed = calc()
      .strike({ request, row: hardest(plan.alternatives), tries, free: { seed: 1 } }, controller.signal)
      .then(
        ({ struck }) => {
          if (get().id === id) set({ preview: struck });
          return struck;
        },
        () => null,
      );
  },
  search: async (plan, request) => {
    const id = planId(plan);
    if (get().id !== id || get().status !== 'ready') return null;
    set({ status: 'searching' });
    const { signal } = controller;
    const { tries, seeds } = CAMPAIGN.lastStrike.maxDamage;
    const row = hardest(plan.alternatives);
    const job = (worker: CalcClient, seed: number, jobSignal: AbortSignal) =>
      worker.strike({ request, row, tries, free: { seed } }, jobSignal);
    const numbers = Array.from({ length: seeds }, (_, at) => at + 1);
    try {
      const short = await previewed;
      const pool = advisorPoolUnlessBusy();
      const found = pool
        ? (
            await pool.map(
              numbers.map(
                (seed) => (worker: CalcClient, jobSignal: AbortSignal) => job(worker, seed, jobSignal),
              ),
              { signal },
            )
          ).flatMap((outcome) => (outcome.kind === 'done' ? [outcome.value.struck] : []))
        : await Promise.all(numbers.map(async (seed) => (await job(calc(), seed, signal)).struck));
      const next = withMaxDamage(plan, short ? [short, ...found] : found);
      if (next === plan) {
        if (get().id === id) set({ status: 'adds-nothing' });
        return null;
      }
      const added = next.alternatives[next.alternatives.length - 1] as PlanRow;
      const table = await calc()
        .positions({ request, counts: added.counts, settled: true }, signal)
        .catch(() => null);
      // A Generate or another account may have replaced the plan while the search ran.
      if (signal.aborted || useRunStore.getState().plan !== plan) return null;
      extendPlan(plan, next, request, table);
      useRunStore.setState({ plan: next });
      set({ status: 'ready' });
      return next;
    } catch (error) {
      if (!isAbortError(error) && get().id === id) set({ status: 'ready' });
      return null;
    }
  },
}));
