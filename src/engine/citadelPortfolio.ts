/**
 * The citadel search as a portfolio (B-99). The good armies sit in narrow places of the space: one long search
 * misses armies that another, seeded differently, walks straight into. So several searches run, each its own way,
 * and a second round starts from everything the first one found. The seeds are fixed, so the answer is the same
 * whatever runs them, and on however many workers.
 */
import { mergeCitadelPlans, type CitadelPlan, type CitadelRequest } from './citadelPlan';

/** Runs `planCitadel` on each request, side by side where it can, answering in the order asked. */
export type CitadelRunner = (requests: CitadelRequest[]) => Promise<CitadelPlan[]>;

export interface PortfolioOptions {
  /** Searches in the first round; the second has half as many. */
  seeds?: number;
}

const SEEDS = 12;

export async function planCitadelPortfolio(
  request: CitadelRequest,
  run: CitadelRunner,
  { seeds = SEEDS }: PortfolioOptions = {},
): Promise<CitadelPlan> {
  const first = await run(Array.from({ length: seeds }, (_, seed) => ({ ...request, search: { seed } })));
  const found = mergeCitadelPlans(first, request.rates);
  if (found.kind !== 'armies') return found;
  const starts = first.flatMap((plan) =>
    plan.kind === 'armies'
      ? plan.armies.map((army) => Object.fromEntries(army.stacks.map((stack) => [stack.unitId, stack.count])))
      : [],
  );
  // The best of the first round leads; each second-round search shakes them its own way.
  const second = await run(
    Array.from({ length: Math.ceil(seeds / 2) }, (_, i) => ({
      ...request,
      search: { seed: seeds + i, starts },
    })),
  );
  return mergeCitadelPlans([found, ...second], request.rates);
}
