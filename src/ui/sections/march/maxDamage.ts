/**
 * **"Max damage", after the march** (owner, 2026-12-30: *"we could add it as a lazy loaded compute after generate
 * finishes. showing the line with an indicator that its computing and a cancel button"*). Generate does not wait
 * for it: the bar is drawn, then this searches from its hardest stop (experiment 405: as good as starting from the
 * plan's) and adds the stop at the end. The stop on screen does not move.
 */
import { create } from 'zustand';

import { CAMPAIGN } from '@/config';
import { withMaxDamage } from '@/engine/lastStrike';
import type { CampaignPlan, PlanRow } from '@/engine/plan';
import type { StackRequest } from '@/engine/types';
import { createCalcClient, type CalcClient } from '@/worker/client';

import { advisorPoolUnlessBusy } from './advisorSearch';
import { extendPlan, planId } from './positionsSearch';
import { useRunStore } from './runStore';

export interface MaxDamageState {
  /** The plan the rest is about (`planId`), or `null`. */
  id: number | null;
  /**
   * `adds-nothing`: under 1 % above the hardest stop, so no stop was added. `stopped`: cancelled by the player, or
   * the search failed; either way it can be asked for again.
   */
  status: 'searching' | 'added' | 'adds-nothing' | 'stopped';
  /** Search `plan`'s Max damage and put the stop on the bar; whatever ran before is stopped. */
  start: (plan: CampaignPlan, request: StackRequest) => Promise<void>;
  /** The player's Cancel. */
  cancel: () => void;
  /** Stop and forget: a Generate is starting and wants the workers. */
  reset: () => void;
}

/** A worker of its own, as the bar's tables have (`positionsSearch.ts`); disposed to stop a search. */
let client: CalcClient | null = null;
let controller = new AbortController();

const calc = (): CalcClient => (client ??= createCalcClient());

/** Aborting ends the pool's workers and disposing ends ours: the processor is free at once. */
function stop(): void {
  controller.abort();
  controller = new AbortController();
  client?.dispose();
  client = null;
}

export const useMaxDamageStore = create<MaxDamageState>()((set) => ({
  id: null,
  status: 'stopped',
  cancel: () => {
    stop();
    set({ status: 'stopped' });
  },
  reset: () => {
    stop();
    set({ id: null, status: 'stopped' });
  },
  start: async (plan, request) => {
    stop();
    set({ id: planId(plan), status: 'searching' });
    const { signal } = controller;
    const { tries, seeds } = CAMPAIGN.lastStrike.maxDamage;
    const row = plan.alternatives.reduce((most, r) => (r.totalDamage > most.totalDamage ? r : most));
    const job = (worker: CalcClient, seed: number, jobSignal: AbortSignal) =>
      worker.strike({ request, row, tries, free: { seed } }, jobSignal);
    const numbers = Array.from({ length: seeds }, (_, at) => at + 1);
    try {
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
      if (signal.aborted) return;
      const next = withMaxDamage(plan, found);
      if (next === plan) {
        set({ status: found.length > 0 ? 'adds-nothing' : 'stopped' });
        return;
      }
      const added = next.alternatives[next.alternatives.length - 1] as PlanRow;
      const table = await calc()
        .positions({ request, counts: added.counts, settled: true }, signal)
        .catch(() => null);
      // A Generate or another account may have replaced the plan while the search ran.
      if (signal.aborted || useRunStore.getState().plan !== plan) return;
      extendPlan(plan, next, request, table);
      useRunStore.setState({ plan: next });
      set({ status: 'added' });
    } catch {
      if (!signal.aborted) set({ status: 'stopped' });
    }
  },
}));
