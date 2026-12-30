/**
 * **The place of the "Max damage" stop before there is one** (owner, 2026-12-30: *"instead of magically appearing,
 * already draw the line and the dot on the selector but in another color greyed out with a tool tip for both or a
 * faint animation"*). The bar and the trade draw it from this one reading, so the two say the same thing.
 */
import type { CampaignPlan } from '@/engine/plan';
import { useResultStore } from '@/ui/resultStore';

import { useMaxDamageStore } from './maxDamage';
import { planWords } from './picks';
import { planId } from './positionsSearch';

export interface ComingStop {
  name: string;
  /** What the row says in place of its figures. */
  words: string;
  /** The same, in full: the tooltip over the dot and over the row. */
  hint: string;
  searching: boolean;
  /** Cancel while it computes, Compute once stopped; absent when there is nothing to ask for. */
  action?: { label: 'Cancel' | 'Compute'; run: () => void };
}

/** The stop on its way to `plan`'s bar, or `null`: it is there already, or none was asked for. */
export function useComingStop(plan: CampaignPlan | null): ComingStop | null {
  const request = useResultStore((state) => state.last?.request ?? null);
  const id = useMaxDamageStore((state) => state.id);
  const status = useMaxDamageStore((state) => state.status);
  if (plan === null || id !== planId(plan) || status === 'added') return null;
  if (plan.alternatives.some((row) => row.pick === 'max-damage')) return null;
  const name = planWords({ pick: 'max-damage' });
  if (status === 'adds-nothing') {
    return {
      name,
      words: 'under 1 % more',
      hint: `${name} adds under 1 % to your hardest stop`,
      searching: false,
    };
  }
  if (status === 'searching') {
    return {
      name,
      words: 'computing',
      hint: `${name}: searching the most your army can deal, whatever it costs`,
      searching: true,
      action: { label: 'Cancel', run: () => useMaxDamageStore.getState().cancel() },
    };
  }
  return {
    name,
    words: 'not computed',
    hint: `${name}: the most your army can deal, whatever it costs. Not computed`,
    searching: false,
    ...(request === null
      ? {}
      : {
          action: {
            label: 'Compute' as const,
            run: () => void useMaxDamageStore.getState().start(plan, request),
          },
        }),
  };
}
