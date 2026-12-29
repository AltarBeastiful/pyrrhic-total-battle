/**
 * The citadel page's view state (B-99): the last plan and the army picked from it. Nothing here is saved: the
 * citadel chosen lives on the profile, and the army, bonuses and capacities are the march's own.
 *
 * Planning runs on a calculation worker of the page's own, so it never sits in front of the calculator's jobs; where
 * the platform has no worker the client runs the same job on the main thread (tests, old browsers).
 */
import { create } from 'zustand';

import type { CitadelPlan, CitadelRequest } from '@/engine/citadelPlan';
import { createCalcClient, isAbortError, type CalcClient } from '@/worker/client';

export interface CitadelState {
  running: boolean;
  plan: CitadelPlan | null;
  /** The request `plan` answers: the page reads stacks, costs and the fight off it. */
  asked: CitadelRequest | null;
  error: string | null;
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

let client: CalcClient | null = null;
let job: AbortController | null = null;

const IDLE = { running: false, plan: null, asked: null, error: null, chosen: 0 } as const;

export const useCitadelStore = create<CitadelState>()((set, get) => ({
  ...IDLE,
  generate: (request) => {
    if (get().running) {
      job?.abort();
      // The worker cannot be interrupted mid-search: it is ended, and the next plan starts a fresh one.
      client?.dispose();
      client = null;
      set({ running: false });
      return;
    }
    client ??= createCalcClient();
    job = new AbortController();
    set({ running: true, error: null });
    client.citadel(request, job.signal).then(
      (plan) => {
        set({ running: false, plan, asked: request, chosen: 0 });
      },
      (error: unknown) => {
        if (isAbortError(error)) return;
        set({ running: false, error: error instanceof Error ? error.message : 'Planning failed.' });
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
