/**
 * The citadel page's view state (B-99): the last plan and the army picked from it. Nothing here is saved: the
 * citadel chosen lives on the profile, and the army, bonuses and capacities are the march's own.
 *
 * Planning is a portfolio of searches (`engine/citadelPortfolio.ts`) on a pool of the page's own workers, so it never
 * sits in front of the calculator's jobs. Where the platform has no worker (tests, old browsers) the main thread runs
 * one search: a portfolio there would freeze the page for half a minute.
 */
import { create } from 'zustand';

import type { CitadelArmy, CitadelPlan, CitadelRequest } from '@/engine/citadelPlan';
import { selectActiveProfile, useStore } from '@/state/store';
import { planCitadelPortfolio } from '@/engine/citadelPortfolio';
import { createCalcClient, isAbortError } from '@/worker/client';
import { createCalcPool, type CalcPool } from '@/worker/pool';

export interface CitadelState {
  running: boolean;
  /** Searches finished and searches in all, while a round is running. */
  progress: { done: number; total: number } | null;
  plan: CitadelPlan | null;
  /** The request `plan` answers: the page reads stacks, costs and the fight off it. */
  asked: CitadelRequest | null;
  error: string | null;
  /** The army read before this plan, for the same citadel: the figures say how far they moved. */
  previous: CitadelArmy | null;
  /** Which of the offered armies is read. */
  chosen: number;
  /** Plans a request; asked while one is running, it cancels that one instead. */
  generate: (request: CitadelRequest) => void;
  choose: (index: number) => void;
  reset: () => void;
}

/** What makes two requests the same question. */
export const fingerprintOf = (request: CitadelRequest): string =>
  JSON.stringify({
    ...request,
    units: request.units.map((unit) => unit.id),
    nextTiers: undefined,
  });

/** The last plan, only while it is for the citadel now picked: an army for another one is not an answer. */
export function usePlanFor(): { plan: CitadelPlan | null; asked: CitadelRequest | null } {
  const citadelId = useStore((state) => selectActiveProfile(state)?.citadel.citadelId);
  const plan = useCitadelStore((state) => state.plan);
  const asked = useCitadelStore((state) => state.asked);
  return asked !== null && asked.citadelId === citadelId ? { plan, asked } : { plan: null, asked: null };
}

let pool: CalcPool | null = null;
let job: AbortController | null = null;

async function search(
  request: CitadelRequest,
  signal: AbortSignal,
  onProgress: (done: number, total: number) => void,
): Promise<CitadelPlan> {
  if (typeof Worker === 'undefined') return createCalcClient().citadel(request, signal);
  const workers = (pool ??= createCalcPool());
  return planCitadelPortfolio(request, async (requests) => {
    const outcomes = await workers.map(
      requests.map((asked) => (client, stop) => client.citadel(asked, stop)),
      {
        signal,
        onSettled: (_index, _outcome, done, total) => {
          onProgress(done, total);
        },
      },
    );
    return outcomes.map((outcome) => {
      if (outcome.kind === 'done') return outcome.value;
      throw new Error(outcome.kind === 'error' ? outcome.message : 'Planning was cut short.');
    });
  });
}

const IDLE = {
  running: false,
  progress: null,
  plan: null,
  asked: null,
  previous: null,
  error: null,
  chosen: 0,
} as const;

export const useCitadelStore = create<CitadelState>()((set, get) => ({
  ...IDLE,
  generate: (request) => {
    if (get().running) {
      job?.abort();
      // A worker cannot be interrupted mid-search: they are ended, and the next plan starts fresh ones.
      pool?.dispose();
      pool = null;
      set({ running: false, progress: null });
      return;
    }
    job = new AbortController();
    set({ running: true, progress: null, error: null });
    search(request, job.signal, (done, total) => {
      set({ progress: { done, total } });
    }).then(
      (plan) => {
        const before = get();
        const previous =
          before.plan?.kind === 'armies' && before.asked?.citadelId === request.citadelId
            ? (before.plan.armies[before.chosen] ?? null)
            : null;
        set({ running: false, progress: null, plan, asked: request, previous, chosen: 0 });
      },
      (error: unknown) => {
        if (isAbortError(error)) return;
        set({
          running: false,
          progress: null,
          error: error instanceof Error ? error.message : 'Planning failed.',
        });
      },
    );
  },
  choose: (chosen) => {
    set({ chosen });
  },
  reset: () => {
    job?.abort();
    set({ ...IDLE });
  },
}));
